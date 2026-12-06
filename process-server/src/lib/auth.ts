import type { MiddlewareHandler } from "hono";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  try {
    const binary = atob(padded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

export async function verifyDashboardSessionToken(
  token: string,
  signingKey: string,
): Promise<SessionUser | null> {
  if (!signingKey || encoder.encode(signingKey).length < 32 || token.length > 4096) return null;

  const separator = token.indexOf(".");
  if (separator <= 0 || separator === token.length - 1 || token.indexOf(".", separator + 1) !== -1) {
    return null;
  }

  const encodedPayload = token.slice(0, separator);
  const signature = decodeBase64Url(token.slice(separator + 1));
  const payload = decodeBase64Url(encodedPayload);
  if (!signature || !payload) return null;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(signingKey),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const signatureIsValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      encoder.encode(encodedPayload),
    );
    if (!signatureIsValid) return null;

    const session = JSON.parse(decoder.decode(payload)) as {
      user?: Partial<SessionUser>;
      expires_at?: number;
    };
    const user = session.user;
    if (
      typeof session.expires_at !== "number" ||
      session.expires_at <= Math.floor(Date.now() / 1000) ||
      typeof user?.id !== "string" ||
      user.id.length === 0 ||
      typeof user.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email) ||
      typeof user.name !== "string" ||
      !user.name.trim()
    ) {
      return null;
    }

    return { id: user.id, email: user.email, name: user.name };
  } catch {
    return null;
  }
}

export const optionalSession: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const authorization = c.req.header("Authorization");
  if (!authorization) {
    c.set("user", null);
    return next();
  }

  const parts = authorization.trim().split(/\s+/);
  const token = parts[1];
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== "bearer" || !token) {
    return c.json({ error: "invalid or expired bearer token" }, 401);
  }

  const user = await verifyDashboardSessionToken(token, c.env.SESSION_SIGNING_KEY);
  if (!user) return c.json({ error: "invalid or expired bearer token" }, 401);

  c.set("user", user);
  await next();
};

export const requireSession: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const authorization = c.req.header("Authorization");
  if (!authorization) return c.json({ error: "valid bearer token required" }, 401);

  const parts = authorization.trim().split(/\s+/);
  const token = parts[1];
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== "bearer" || !token) {
    return c.json({ error: "invalid or expired bearer token" }, 401);
  }

  const user = await verifyDashboardSessionToken(token, c.env.SESSION_SIGNING_KEY);
  if (!user) return c.json({ error: "invalid or expired bearer token" }, 401);

  c.set("user", user);
  await next();
};
