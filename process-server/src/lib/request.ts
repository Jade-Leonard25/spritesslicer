import type { Context } from "hono";

export async function readJsonObject(c: Context<ApiEnv>): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await c.req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

export function isValidUUID(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function makeNotification(
  recipientUserId: string,
  actorUserId: string,
  actorName: string,
  postId: string,
  type: "like" | "reply",
  createdAt: string,
) {
  if (recipientUserId === actorUserId) return null;
  return {
    id: crypto.randomUUID(),
    recipientUserId,
    actorUserId,
    actorName,
    postId,
    type,
    createdAt,
    readAt: null,
  };
}
