import { and, count, desc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { getDatabase } from "../db/client";
import { communityNotifications } from "../db/schema";
import { requireSession } from "../lib/auth";
import { isValidUUID } from "../lib/request";

const notification = new Hono<ApiEnv>();
const maxNotifications = 50;

notification.get("/api/notifications", requireSession, async (c) => {
  const db = getDatabase(c.env.DB);
  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const [notifications, unread] = await Promise.all([
    db
      .select({
        id: communityNotifications.id,
        type: communityNotifications.type,
        actor_name: communityNotifications.actorName,
        post_id: communityNotifications.postId,
        created_at: communityNotifications.createdAt,
        read_at: communityNotifications.readAt,
      })
      .from(communityNotifications)
      .where(eq(communityNotifications.recipientUserId, user.id))
      .orderBy(desc(communityNotifications.createdAt))
      .limit(maxNotifications),
    db
      .select({ value: count() })
      .from(communityNotifications)
      .where(
        and(
          eq(communityNotifications.recipientUserId, user.id),
          isNull(communityNotifications.readAt),
        ),
      ),
  ]);

  return c.json({
    notifications,
    unread_count: unread[0]?.value ?? 0,
  });
});

notification.post("/api/notifications/:id/read", requireSession, async (c) => {
  const notificationId = c.req.param("id");
  if (!isValidUUID(notificationId)) return c.json({ error: "invalid notification ID" }, 400);

  const db = getDatabase(c.env.DB);
  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const readAt = new Date().toISOString();
  const updated = await db
    .update(communityNotifications)
    .set({ readAt })
    .where(
      and(
        eq(communityNotifications.id, notificationId),
        eq(communityNotifications.recipientUserId, user.id),
        isNull(communityNotifications.readAt),
      ),
    )
    .returning({ id: communityNotifications.id });

  if (!updated.length) {
    const existing = await db
      .select({ id: communityNotifications.id })
      .from(communityNotifications)
      .where(
        and(
          eq(communityNotifications.id, notificationId),
          eq(communityNotifications.recipientUserId, user.id),
        ),
      )
      .limit(1);
    if (!existing.length) return c.json({ error: "notification not found" }, 404);
  }

  return c.body(null, 204);
});

export default notification;
