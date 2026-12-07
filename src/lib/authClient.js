import { getProcessApiUrl } from "./api.js";

export const bearerTokenKey = "frameslice.better-auth-token";

export function getStoredBearerToken() {
  return sessionStorage.getItem(bearerTokenKey);
}

export async function authRequest(path, init = {}) {
  const headers = new Headers(init.headers);
  const token = getStoredBearerToken();
  if (
    token &&
    ["get-session", "sign-out", "update-user", "change-password", "set-password"].includes(path)
  ) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${getProcessApiUrl()}/api/auth/${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const newToken = response.headers.get("set-auth-token");
  if (newToken) sessionStorage.setItem(bearerTokenKey, newToken);
  return response;
}

export async function readAuthResponse(response) {
  return response.json().catch(() => ({}));
}
