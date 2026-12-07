import { and, eq, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDatabase } from "../db/client";
import { account as authAccount, user as authUser } from "../db/auth-schema";
import { communityPosts, communityReplies } from "../db/schema";
import { requireSession } from "../lib/auth";
import { readJsonObject } from "../lib/request";

const account = new Hono<ApiEnv>();
const maxNameLength = 100;
const usernamePattern = /^[a-z0-9_]{3,24}$/;

account.get("/api/account/profile", requireSession, async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const db = getDatabase(c.env.DB);
  const [profile] = await db
    .select({ username: authUser.username })
    .from(authUser)
    .where(eq(authUser.id, user.id))
    .limit(1);
  if (!profile) return c.json({ error: "account not found" }, 404);

  const accounts = await db
    .select({ providerId: authAccount.providerId })
    .from(authAccount)
    .where(eq(authAccount.userId, user.id));

  return c.json({
    username: profile.username,
    hasPassword: accounts.some((item) => item.providerId === "credential"),
  });
});

account.post("/api/account/profile", requireSession, async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "authentication required" }, 401);

  const body = await readJsonObject(c);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!name || Array.from(name).length > maxNameLength) {
    return c.json({ error: `display names must contain 1 to ${maxNameLength} characters` }, 400);
  }
  if (!usernamePattern.test(username)) {
    return c.json({ error: "usernames must be 3 to 24 characters using letters, numbers, and underscores" }, 400);
  }

  const db = getDatabase(c.env.DB);
  const [duplicate] = await db
    .select({ id: authUser.id })
    .from(authUser)
    .where(and(sql`lower(${authUser.username}) = ${username}`, ne(authUser.id, user.id)))
    .limit(1);
  if (duplicate) return c.json({ error: "that username is already taken" }, 409);

  await db.batch([
    db.update(authUser).set({ name, username, updatedAt: new Date() }).where(eq(authUser.id, user.id)),
    db.update(communityPosts).set({ username }).where(eq(communityPosts.userId, user.id)),
    db.update(communityReplies).set({ username }).where(eq(communityReplies.userId, user.id)),
  ]);
  return c.json({ message: "profile updated", name, username });
});

export default account;
