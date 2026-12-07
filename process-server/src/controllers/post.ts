import { and, desc, eq, getTableName, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { getDatabase } from "../db/client";
import {
  communityLikes,
  communityNotifications,
  communityPostDismissals,
  communityPostReports,
  communityPosts,
  communityReplies,
} from "../db/schema";
import { optionalSession, requireSession } from "../lib/auth";
import { isValidUUID, makeNotification, readJsonObject } from "../lib/request";

const post = new Hono<ApiEnv>();
const problemTypes = new Set(["bug", "crash", "account", "question", "idea", "other"]);
const maxMessageLength = 2000;
const maxPosts = 50;
const maxReportDetailsLength = 1000;
const reportReasons = new Set(["spam", "harassment", "inappropriate", "misinformation", "other"]);
const postIdReference = sql`${sql.identifier(getTableName(communityPosts))}.${sql.identifier(communityPosts.id.name)}`;

post.get("/api/community/posts", optionalSession, async (c) => {
  const db = getDatabase(c.env.DB);
  const user = c.get("user");
  const posts = await db
    .select({
      id: communityPosts.id,
      username: communityPosts.username,
      owned_by_me: user
        ? sql<number>`${communityPosts.userId} = ${user.id}`
        : sql<number>`0`,
      problem_type: communityPosts.problemType,
      complaint: communityPosts.complaint,
      created_at: communityPosts.createdAt,
      likes: sql<number>`(SELECT COUNT(*) FROM community_like WHERE post_id = ${postIdReference})`,
      replies: sql<number>`(SELECT COUNT(*) FROM community_reply WHERE post_id = ${postIdReference})`,
      liked_by_me: user
        ? sql<number>`EXISTS(SELECT 1 FROM community_like WHERE post_id = ${postIdReference} AND user_id = ${user.id})`
        : sql<number>`0`,
      not_interested_by_me: user
        ? sql<number>`EXISTS(SELECT 1 FROM community_post_dismissal WHERE post_id = ${postIdReference} AND user_id = ${user.id})`
        : sql<number>`0`,
    })
    .from(communityPosts)
    .orderBy(desc(communityPosts.createdAt))
    .limit(maxPosts);

  return c.json({
    posts: posts.map((item) => ({
      ...item,
      owned_by_me: Boolean(item.owned_by_me),
      liked_by_me: Boolean(item.liked_by_me),
      not_interested_by_me: Boolean(item.not_interested_by_me),
    })),
  });
});

post.get("/api/community/posts/:id", optionalSession, async (c) => {
  const postId = c.req.param("id");
  if (!isValidUUID(postId)) return c.json({ error: "invalid community post ID" }, 400);

  const db = getDatabase(c.env.DB);
  const user = c.get("user");
  const [item] = await db
    .select({
      id: communityPosts.id,
      username: communityPosts.username,
      owned_by_me: user
        ? sql<number>`${communityPosts.userId} = ${user.id}`
        : sql<number>`0`,
      problem_type: communityPosts.problemType,
      complaint: communityPosts.complaint,
      created_at: communityPosts.createdAt,
      likes: sql<number>`(SELECT COUNT(*) FROM community_like WHERE post_id = ${postIdReference})`,
      replies: sql<number>`(SELECT COUNT(*) FROM community_reply WHERE post_id = ${postIdReference})`,
      liked_by_me: user
        ? sql<number>`EXISTS(SELECT 1 FROM community_like WHERE post_id = ${postIdReference} AND user_id = ${user.id})`
        : sql<number>`0`,
      not_interested_by_me: user
        ? sql<number>`EXISTS(SELECT 1 FROM community_post_dismissal WHERE post_id = ${postIdReference} AND user_id = ${user.id})`
        : sql<number>`0`,
    })
    .from(communityPosts)
    .where(eq(communityPosts.id, postId))
    .limit(1);

  if (!item) return c.json({ error: "community post not found" }, 404);
  return c.json({
    post: {
      ...item,
      owned_by_me: Boolean(item.owned_by_me),
      liked_by_me: Boolean(item.liked_by_me),
      not_interested_by_me: Boolean(item.not_interested_by_me),
    },
  });
});

post.delete("/api/community/posts/:id", requireSession, async (c) => {
  const postId = c.req.param("id");
  if (!isValidUUID(postId)) return c.json({ error: "invalid community post ID" }, 400);

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const db = getDatabase(c.env.DB);
  const [communityPost] = await db
    .select({ userId: communityPosts.userId })
    .from(communityPosts)
    .where(eq(communityPosts.id, postId))
    .limit(1);
  if (!communityPost) return c.json({ error: "community post not found" }, 404);
  if (communityPost.userId !== user.id) {
    return c.json({ error: "you can only delete your own posts" }, 403);
  }

  const deleted = await db
    .delete(communityPosts)
    .where(and(eq(communityPosts.id, postId), eq(communityPosts.userId, user.id)))
    .returning({ id: communityPosts.id });
  if (!deleted.length) return c.json({ error: "community post not found" }, 404);

  return c.json({ message: "community post deleted" });
});

post.post("/feedback", requireSession, async (c) => createPost(c));
post.post("/api/feedback", requireSession, async (c) => createPost(c));

async function createPost(c: Context<ApiEnv>) {
  const body = await readJsonObject(c);
  const problemType = typeof body?.problem_type === "string" ? body.problem_type.trim().toLowerCase() : "";
  const complaint = typeof body?.complaint === "string" ? body.complaint.trim() : "";
  const length = Array.from(complaint).length;
  if (!problemTypes.has(problemType) || length < 1 || length > maxMessageLength) {
    return c.json(
      { error: "choose a problem type and enter a message of up to 2000 characters" },
      400,
    );
  }

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);
  const id = crypto.randomUUID();
  await getDatabase(c.env.DB).insert(communityPosts).values({
    id,
    userId: user.id,
    username: user.username || user.name,
    email: user.email,
    problemType,
    complaint,
    createdAt: new Date().toISOString(),
  });
  return c.json({ id, message: "feedback submitted" }, 201);
}

post.post("/api/community/posts/:id/report", requireSession, async (c) => {
  const postId = c.req.param("id");
  if (!isValidUUID(postId)) return c.json({ error: "invalid community post ID" }, 400);

  const db = getDatabase(c.env.DB);
  const [communityPost] = await db
    .select({ id: communityPosts.id })
    .from(communityPosts)
    .where(eq(communityPosts.id, postId))
    .limit(1);
  if (!communityPost) return c.json({ error: "community post not found" }, 404);

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const body = await readJsonObject(c);
  const reason = typeof body?.reason === "string" ? body.reason.trim().toLowerCase() : "";
  const details = typeof body?.details === "string" ? body.details.trim() : "";
  if (!reportReasons.has(reason) || Array.from(details).length > maxReportDetailsLength) {
    return c.json({ error: "choose a report reason and keep details under 1000 characters" }, 400);
  }

  const inserted = await db
    .insert(communityPostReports)
    .values({
      id: crypto.randomUUID(),
      postId,
      reporterUserId: user.id,
      reason,
      details,
      createdAt: new Date().toISOString(),
    })
    .onConflictDoNothing()
    .returning({ id: communityPostReports.id });
  if (!inserted.length) return c.json({ error: "you have already reported this post" }, 409);

  return c.json({ message: "post reported" }, 201);
});

post.post("/api/community/posts/:id/not-interested", requireSession, async (c) => {
  const postId = c.req.param("id");
  if (!isValidUUID(postId)) return c.json({ error: "invalid community post ID" }, 400);

  const db = getDatabase(c.env.DB);
  const [communityPost] = await db
    .select({ id: communityPosts.id })
    .from(communityPosts)
    .where(eq(communityPosts.id, postId))
    .limit(1);
  if (!communityPost) return c.json({ error: "community post not found" }, 404);

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  await db
    .insert(communityPostDismissals)
    .values({ id: crypto.randomUUID(), postId, userId: user.id, createdAt: new Date().toISOString() })
    .onConflictDoNothing();

  return c.json({ message: "post hidden from your community feed" }, 201);
});

post.post("/api/community/posts/:id/likes", requireSession, async (c) => {
  const postId = c.req.param("id");
  if (!isValidUUID(postId)) return c.json({ error: "invalid community post ID" }, 400);

  const db = getDatabase(c.env.DB);
  const [communityPost] = await db
    .select({
      id: communityPosts.id,
      userId: communityPosts.userId,
    })
    .from(communityPosts)
    .where(eq(communityPosts.id, postId))
    .limit(1);
  if (!communityPost) return c.json({ error: "community post not found" }, 404);

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);
  const existing = await db
    .select({ id: communityLikes.id })
    .from(communityLikes)
    .where(and(eq(communityLikes.postId, postId), eq(communityLikes.userId, user.id)))
    .limit(1);

  let liked = false;
  if (existing.length) {
    await db
      .delete(communityLikes)
      .where(and(eq(communityLikes.postId, postId), eq(communityLikes.userId, user.id)));
  } else {
    const createdAt = new Date().toISOString();
    const inserted = await db
      .insert(communityLikes)
      .values({ id: crypto.randomUUID(), postId, userId: user.id, createdAt })
      .onConflictDoNothing()
      .returning({ id: communityLikes.id });
    liked = inserted.length > 0;
    if (inserted.length) {
      const notification = makeNotification(
        communityPost.userId,
        user.id,
        user.name,
        postId,
        "like",
        createdAt,
      );
      if (notification) await db.insert(communityNotifications).values(notification);
    } else {
      const currentLike = await db
        .select({ id: communityLikes.id })
        .from(communityLikes)
        .where(and(eq(communityLikes.postId, postId), eq(communityLikes.userId, user.id)))
        .limit(1);
      liked = currentLike.length > 0;
    }
  }

  const [likeCount] = await db
    .select({ value: sql<number>`COUNT(*)` })
    .from(communityLikes)
    .where(eq(communityLikes.postId, postId));
  return c.json({ liked, likes: likeCount?.value ?? 0 });
});

export default post;
