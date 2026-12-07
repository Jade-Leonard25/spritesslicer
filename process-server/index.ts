import { and, eq, gt, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDatabase } from "./src/db/client";
import { session as authSession, user as authUser } from "./src/db/auth-schema";
import { socialAuthHandoffs } from "./src/db/schema";
import account from "./src/controllers/account";
import comment from "./src/controllers/comment";
import notification from "./src/controllers/notification";
import post from "./src/controllers/post";
import reply from "./src/controllers/reply";
import { createAuth } from "./src/lib/auth";
import { readJsonObject } from "./src/lib/request";

const app = new Hono<ApiEnv>();

app.use("*", async (c, next) => {
  const origin = c.req.header("Origin");
  const allowedOrigins = c.env.CORS_ALLOWED_ORIGINS.split(",").map((value) => value.trim());

  if (origin && allowedOrigins.includes(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Credentials", "true");
    c.header("Access-Control-Expose-Headers", "set-auth-token");
    c.header("Vary", "Origin");
  }

  if (c.req.method === "OPTIONS") {
    c.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    c.header("Access-Control-Max-Age", "600");
    return c.body(null, 204);
  }

  await next();
});

app.route("/", post);
app.route("/", comment);
app.route("/", reply);
app.route("/", notification);
app.route("/", account);

app.get("/api/auth/social-handoff", async (c) => {
  const allowedOrigins = c.env.CORS_ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const frontendOrigin = allowedOrigins[0];
  if (!frontendOrigin) return c.json({ error: "frontend origin is not configured" }, 500);

  const callback = new URL("/auth/callback", frontendOrigin);
  const oauthError = c.req.query("error");
  if (oauthError) {
    callback.searchParams.set("error", oauthError);
  } else {
    const session = await createAuth(c.env).api.getSession({
      headers: c.req.raw.headers,
    });
    if (!session) {
      callback.searchParams.set("error", "missing_session");
    } else {
      const code = crypto.randomUUID();
      await getDatabase(c.env.DB).insert(socialAuthHandoffs).values({
        tokenHash: await hashHandoffCode(code),
        sessionId: session.session.id,
        expiresAt: Date.now() + 60_000,
      });
      callback.searchParams.set("handoff", code);
    }
  }

  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  return c.redirect(callback.toString());
});

app.post("/api/auth/social-handoff/exchange", async (c) => {
  const body = await readJsonObject(c);
  const code = typeof body?.code === "string" ? body.code : "";
  if (!/^[0-9a-f-]{36}$/i.test(code)) {
    return c.json({ error: "invalid or expired sign-in handoff" }, 401);
  }

  const db = getDatabase(c.env.DB);
  const [handoff] = await db
    .delete(socialAuthHandoffs)
    .where(
      and(
        eq(socialAuthHandoffs.tokenHash, await hashHandoffCode(code)),
        gt(socialAuthHandoffs.expiresAt, Date.now()),
      ),
    )
    .returning({ sessionId: socialAuthHandoffs.sessionId });
  if (!handoff) return c.json({ error: "invalid or expired sign-in handoff" }, 401);

  const [session] = await db
    .select({
      token: authSession.token,
      id: authUser.id,
      email: authUser.email,
      name: authUser.name,
      username: authUser.username,
    })
    .from(authSession)
    .innerJoin(authUser, eq(authSession.userId, authUser.id))
    .where(and(eq(authSession.id, handoff.sessionId), gt(authSession.expiresAt, new Date())))
    .limit(1);
  if (!session) return c.json({ error: "sign-in session expired" }, 401);

  c.header("Cache-Control", "no-store");
  return c.json({
    token: session.token,
    user: {
      id: session.id,
      email: session.email,
      name: session.name,
      username: session.username,
    },
  });
});

app.all("/api/auth/*", async (c) => {
  const response = await createAuth(c.env).handler(c.req.raw);
  const origin = c.req.header("Origin");
  const allowedOrigins = c.env.CORS_ALLOWED_ORIGINS.split(",").map((value) => value.trim());
  if (!origin || !allowedOrigins.includes(origin)) return response;

  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Expose-Headers", "set-auth-token");
  if (
    !headers
      .get("Vary")
      ?.split(",")
      .some((value) => value.trim().toLowerCase() === "origin")
  ) {
    headers.append("Vary", "Origin");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});

app.get("/", (c) =>
  c.json({
    name: "FrameSlice Process API",
    status: "ok",
  }),
);

app.get("/healthz", (c) => c.json({ status: "ok" }));

app.get("/api/health/db", async (c) => {
  try {
    await getDatabase(c.env.DB).run(sql`SELECT 1 AS ready`);
    return c.json({ status: "ok", database: "ok" });
  } catch (error) {
    console.error("D1 health check failed:", error);
    return c.json({ status: "error", message: "database unavailable" }, 503);
  }
});

app.notFound((c) => c.json({ error: "not found" }, 404));

app.onError((error, c) => {
  console.error("Unhandled API error:", error);
  return c.json({ error: "internal server error" }, 500);
});

async function hashHandoffCode(code: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default app;
