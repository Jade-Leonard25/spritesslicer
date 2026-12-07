import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { bearer } from "better-auth/plugins";
import type { Context, MiddlewareHandler } from "hono";
import * as authSchema from "../db/auth-schema";
import { getDatabase } from "../db/client";

export function createAuth(env: ApiEnv["Bindings"]) {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters");
  }
  if (!env.BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL is required");

  const socialProviders: NonNullable<BetterAuthOptions["socialProviders"]> = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    socialProviders.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    };
  }

  const secure = env.BETTER_AUTH_URL.startsWith("https://");
  return betterAuth({
    appName: "FrameSlice",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.CORS_ALLOWED_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    database: drizzleAdapter(getDatabase(env.DB), {
      provider: "sqlite",
      schema: authSchema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        username: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google", "github"],
        requireLocalEmailVerified: false,
      },
    },
    socialProviders,
    plugins: [bearer()],
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"],
      },
      useSecureCookies: secure,
      defaultCookieAttributes: {
        sameSite: secure ? "none" : "lax",
        secure,
        httpOnly: true,
      },
    },
  });
}

async function setSessionUser(c: Context<ApiEnv>) {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  });
  const user = session?.user;
  c.set(
    "user",
    user
      ? {
          id: user.id,
          email: user.email,
          name: user.name,
          username: typeof user.username === "string" ? user.username : null,
        }
      : null,
  );
  return user;
}

export const optionalSession: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const authorization = c.req.header("Authorization");
  const cookie = c.req.header("Cookie");
  if (authorization || cookie) {
    const user = await setSessionUser(c);
    if (!user) return c.json({ error: "invalid or expired session" }, 401);
  } else {
    c.set("user", null);
  }
  await next();
};

export const requireSession: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const user = await setSessionUser(c);
  if (!user) return c.json({ error: "authentication required" }, 401);
  await next();
};
