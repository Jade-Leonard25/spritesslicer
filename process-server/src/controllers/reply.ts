import { and, eq, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { getDatabase } from "../db/client";
import {
  communityNotifications,
  communityPosts,
  communityReplies,
  communityReplyLikes,
} from "../db/schema";
import { requireSession } from "../lib/auth";
import { isValidUUID, makeNotification, readJsonObject } from "../lib/request";

const reply = new Hono<ApiEnv>();
const maxMessageLength = 2000;

reply.post("/api/community/replies/:id/replies", requireSession, async (c) => createReply(c));
reply.post("/api/community/replies/:id/likes", requireSession, async (c) => toggleReplyLike(c));

async function createReply(c: Context<ApiEnv>) {
  const parentReplyId = c.req.param("id");
  if (!isValidUUID(parentReplyId)) {
    return c.json({ error: "invalid parent reply ID" }, 400);
  }

  const db = getDatabase(c.env.DB);
  const [parentReply] = await db
    .select({
      id: communityReplies.id,
      postId: communityReplies.postId,
    })
    .from(communityReplies)
    .where(eq(communityReplies.id, parentReplyId))
    .limit(1);
  if (!parentReply) return c.json({ error: "parent reply not found" }, 404);

  const [communityPost] = await db
    .select({
      id: communityPosts.id,
      userId: communityPosts.userId,
    })
    .from(communityPosts)
    .where(eq(communityPosts.id, parentReply.postId))
    .limit(1);
  if (!communityPost) return c.json({ error: "community post not found" }, 404);

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const body = await readJsonObject(c);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const length = Array.from(message).length;
  if (length < 1 || length > maxMessageLength) {
    return c.json({ error: "reply must contain 1 to 2000 characters" }, 400);
  }

  const createdAt = new Date().toISOString();
  const nestedReply = {
    id: crypto.randomUUID(),
    postId: communityPost.id,
    parentReplyId,
    userId: user.id,
    username: user.username || user.name,
    message,
    createdAt,
  };
  const notification = makeNotification(
    communityPost.userId,
    user.id,
    user.name,
    communityPost.id,
    "reply",
    createdAt,
  );
  const createReplyQuery = db.insert(communityReplies).values(nestedReply);
  if (notification) {
    await db.batch([createReplyQuery, db.insert(communityNotifications).values(notification)]);
  } else {
    await createReplyQuery;
  }

  return c.json(
    {
      reply: {
        id: nestedReply.id,
        parent_reply_id: nestedReply.parentReplyId,
        username: nestedReply.username,
        message: nestedReply.message,
        created_at: nestedReply.createdAt,
        likes: 0,
        liked_by_me: false,
      },
    },
    201,
  );
}

async function toggleReplyLike(c: Context<ApiEnv>) {
  const replyId = c.req.param("id");
  if (!isValidUUID(replyId)) return c.json({ error: "invalid community reply ID" }, 400);

  const db = getDatabase(c.env.DB);
  const [communityReply] = await db
    .select({ id: communityReplies.id })
    .from(communityReplies)
    .where(eq(communityReplies.id, replyId))
    .limit(1);
  if (!communityReply) return c.json({ error: "community reply not found" }, 404);

  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const existing = await db
    .select({ id: communityReplyLikes.id })
    .from(communityReplyLikes)
    .where(and(eq(communityReplyLikes.replyId, replyId), eq(communityReplyLikes.userId, user.id)))
    .limit(1);

  let liked = false;
  if (existing.length) {
    await db
      .delete(communityReplyLikes)
      .where(and(eq(communityReplyLikes.replyId, replyId), eq(communityReplyLikes.userId, user.id)));
  } else {
    const inserted = await db
      .insert(communityReplyLikes)
      .values({
        id: crypto.randomUUID(),
        replyId,
        userId: user.id,
        createdAt: new Date().toISOString(),
      })
      .onConflictDoNothing()
      .returning({ id: communityReplyLikes.id });
    liked = inserted.length > 0;
    if (!inserted.length) {
      const currentLike = await db
        .select({ id: communityReplyLikes.id })
        .from(communityReplyLikes)
        .where(
          and(eq(communityReplyLikes.replyId, replyId), eq(communityReplyLikes.userId, user.id)),
        )
        .limit(1);
      liked = currentLike.length > 0;
    }
  }

  const [likeCount] = await db
    .select({ value: sql<number>`COUNT(*)` })
    .from(communityReplyLikes)
    .where(eq(communityReplyLikes.replyId, replyId));
  return c.json({ liked, likes: likeCount?.value ?? 0 });
}

export default reply;
