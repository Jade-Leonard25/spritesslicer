import { describe, expect, it } from "bun:test";
import { verifyDashboardSessionToken } from "./auth";

const encoder = new TextEncoder();
const signingKey = "test-session-signing-key-with-at-least-32-bytes";

function encodeBase64Url(value: Uint8Array): string {
  const binary = String.fromCharCode(...value);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signSession(expiresAt: number): Promise<string> {
  const payload = encodeBase64Url(
    encoder.encode(
      JSON.stringify({
        user: { id: "user-1", email: "person@example.com", name: "Person" },
        expires_at: expiresAt,
      }),
    ),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(signingKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(payload)),
  );
  return `${payload}.${encodeBase64Url(signature)}`;
}

describe("Go dashboard session token verification", () => {
  it("accepts a valid signed session", async () => {
    const token = await signSession(Math.floor(Date.now() / 1000) + 60);
    await expect(verifyDashboardSessionToken(token, signingKey)).resolves.toEqual({
      id: "user-1",
      email: "person@example.com",
      name: "Person",
    });
  });

  it("rejects expired or modified sessions", async () => {
    const expiredToken = await signSession(Math.floor(Date.now() / 1000) - 1);
    const validToken = await signSession(Math.floor(Date.now() / 1000) + 60);
    const [payload, signature] = validToken.split(".");

    await expect(verifyDashboardSessionToken(expiredToken, signingKey)).resolves.toBeNull();
    await expect(verifyDashboardSessionToken(`${payload}x.${signature}`, signingKey)).resolves.toBeNull();
    await expect(verifyDashboardSessionToken(validToken, "short")).resolves.toBeNull();
  });
});
