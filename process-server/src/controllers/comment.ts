import { and, asc, eq, getTableName, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { getDatabase } from "../db/client";
import { communityNotifications, communityPosts, communityReplies } from "../db/schema";
import { optionalSession, requireSession } from "../lib/auth";
import { isValidUUID, makeNotification, readJsonObject } from "../lib/request";

const comment = new Hono<ApiEnv>();
const maxMessageLength = 2000;
const maxComments = 50;
const replyIdReference = sql`${sql.identifier(getTableName(communityReplies))}.${sql.identifier(communityReplies.id.name)}`;

comment.get("/api/community/posts/:id/replies", optionalSession, async (c) => {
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
  const rows = await db
    .select({
      id: communityReplies.id,
      parent_reply_id: communityReplies.parentReplyId,
      username: communityReplies.username,
      message: communityReplies.message,
      created_at: communityReplies.createdAt,
      likes: sql<number>`(SELECT COUNT(*) FROM community_reply_like WHERE reply_id = ${replyIdReference})`,
      liked_by_me: user
        ? sql<number>`EXISTS(SELECT 1 FROM community_reply_like WHERE reply_id = ${replyIdReference} AND user_id = ${user.id})`
        : sql<number>`0`,
    })
    .from(communityReplies)
    .where(eq(communityReplies.postId, postId))
    .orderBy(asc(communityReplies.createdAt))
    .limit(maxComments);

  return c.json({
    replies: rows.map((row) => ({ ...row, liked_by_me: Boolean(row.liked_by_me) })),
  });
});

comment.post("/api/community/posts/:id/replies", requireSession, async (c) => createComment(c));

async function createComment(c: Context<ApiEnv>) {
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

  const body = await readJsonObject(c);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const length = Array.from(message).length;
  if (length < 1 || length > maxMessageLength) {
    return c.json({ error: "reply must contain 1 to 2000 characters" }, 400);
  }

  const createdAt = new Date().toISOString();
  const reply = {
    id: crypto.randomUUID(),
    postId,
    parentReplyId: null,
    userId: user.id,
    username: user.username || user.name,
    message,
    createdAt,
  };
  const notification = makeNotification(
    communityPost.userId,
    user.id,
    user.name,
    postId,
    "reply",
    createdAt,
  );
  const createReply = db.insert(communityReplies).values(reply);
  if (notification) {
    await db.batch([createReply, db.insert(communityNotifications).values(notification)]);
  } else {
    await createReply;
  }

  return c.json(
    {
      reply: {
        id: reply.id,
        parent_reply_id: null,
        username: reply.username,
        message: reply.message,
        created_at: reply.createdAt,
        likes: 0,
        liked_by_me: false,
      },
    },
    201,
  );
}

export default comment;
