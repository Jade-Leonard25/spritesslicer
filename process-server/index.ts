import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDatabase } from "./src/db/client";
import comment from "./src/controllers/comment";
import notification from "./src/controllers/notification";
import post from "./src/controllers/post";
import reply from "./src/controllers/reply";

const app = new Hono<ApiEnv>();

app.use("*", async (c, next) => {
  const origin = c.req.header("Origin");
  const allowedOrigins = c.env.CORS_ALLOWED_ORIGINS.split(",").map((value) => value.trim());

  if (origin && allowedOrigins.includes(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Credentials", "true");
    c.header("Vary", "Origin");
  }

  if (c.req.method === "OPTIONS") {
    c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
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

export default app;
