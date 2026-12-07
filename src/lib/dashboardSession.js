import {
  authRequest,
  bearerTokenKey,
  getStoredBearerToken,
  readAuthResponse,
} from "./authClient.js";
import { getProcessApiUrl } from "./api.js";

export { getProcessApiUrl } from "./api.js";

const returnToKey = "frameslice.dashboard-return-to";
const cacheDuration = 30_000;

let cachedUser = null;
let cachedAt = 0;
let sessionRequest;

export function getDashboardAccessToken() {
  return getStoredBearerToken();
}

export function clearDashboardSession() {
  sessionStorage.removeItem(bearerTokenKey);
  sessionStorage.removeItem(returnToKey);
  localStorage.removeItem("frameslice.dashboard.email");
  cachedUser = null;
  cachedAt = 0;
  sessionRequest = null;
}

export async function signOutDashboard() {
  try {
    const response = await authRequest("sign-out", { method: "POST" });
    const result = await readAuthResponse(response);
    if (!response.ok) {
      throw new Error(result?.message || result?.error || `Sign-out failed (${response.status}).`);
    }
  } finally {
    clearDashboardSession();
  }
}

export async function updateDashboardUserName(name) {
  const response = await authRequest("update-user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const result = await readAuthResponse(response);
  if (!response.ok) {
    throw new Error(result?.message || result?.error || `Profile update failed (${response.status}).`);
  }

  const user = await getDashboardSession(true);
  if (!user) throw new Error("Profile was updated, but the account session could not be refreshed.");
  return user;
}

export async function saveDashboardProfile(name, username) {
  const token = getDashboardAccessToken();
  const response = await fetch(`${getProcessApiUrl()}/api/account/profile`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ name, username }),
    cache: "no-store",
  });
  const result = await readAuthResponse(response);
  if (!response.ok) {
    throw new Error(result?.error || `Profile update failed (${response.status}).`);
  }

  const user = await getDashboardSession(true);
  if (!user) throw new Error("Profile was updated, but the account session could not be refreshed.");
  return user;
}

export async function getDashboardSession(force = false) {
  if (!force && cachedAt && Date.now() - cachedAt < cacheDuration) return cachedUser;
  if (sessionRequest) return sessionRequest;

  sessionRequest = (async () => {
    const response = await authRequest("get-session", { cache: "no-store" });
    if (response.status === 401) {
      clearDashboardSession();
      cachedAt = Date.now();
      return null;
    }
    if (!response.ok) throw new Error(`Session verification failed (${response.status}).`);

    const result = await readAuthResponse(response);
    const user = result?.user;
    if (
      !user ||
      typeof user.id !== "string" ||
      typeof user.email !== "string" ||
      typeof user.name !== "string"
    ) {
      cachedUser = null;
      cachedAt = Date.now();
      return null;
    }
    cachedUser = user;
    cachedAt = Date.now();
    localStorage.setItem("frameslice.dashboard.email", user.email);
    return cachedUser;
  })();

  try {
    return await sessionRequest;
  } finally {
    sessionRequest = null;
  }
}

export function consumeDashboardReturnTo() {
  const returnTo = sessionStorage.getItem(returnToKey);
  sessionStorage.removeItem(returnToKey);
  return returnTo;
}

export function beginDashboardSignIn(route = "login", returnTo = "/dashboard") {
  sessionStorage.setItem(returnToKey, returnTo);
  window.location.assign(route === "signup" ? "/register" : "/login");
}

export async function submitDashboardCredentials(mode, credentials) {
  const endpoint = mode === "register" ? "sign-up/email" : "sign-in/email";
  const response = await authRequest(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  const result = await readAuthResponse(response);
  if (!response.ok) {
    throw new Error(result?.message || result?.error || `Sign-in failed (${response.status}).`);
  }

  const user = await getDashboardSession(true);
  if (!user) throw new Error("Authentication succeeded but the session could not be verified.");
  return user;
}

export async function beginOAuthSignIn(provider) {
  const response = await authRequest("sign-in/social", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider,
      callbackURL: `${getProcessApiUrl()}/api/auth/social-handoff`,
    }),
  });
  const result = await readAuthResponse(response);
  if (!response.ok) {
    throw new Error(result?.message || result?.error || `Could not start ${provider} sign-in.`);
  }
  if (typeof result?.url !== "string") {
    throw new Error("The authentication server did not return an OAuth URL.");
  }
  window.location.assign(result.url);
}

export async function completeSocialAuthHandoff(code) {
  const response = await authRequest("social-handoff/exchange", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const result = await readAuthResponse(response);
  if (!response.ok || typeof result?.token !== "string" || !result.user) {
    throw new Error(result?.error || "Could not complete social sign-in.");
  }

  sessionStorage.setItem(bearerTokenKey, result.token);
  cachedUser = result.user;
  cachedAt = Date.now();
  localStorage.setItem("frameslice.dashboard.email", result.user.email);
  return cachedUser;
}
