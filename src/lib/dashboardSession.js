export function getDashboardApiUrl() {
  return (
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:8080" : "https://spritesslicer.onrender.com")
  ).replace(/\/+$/, "");
}

const apiUrl = getDashboardApiUrl();
const tokenKey = "frameslice.dashboard-token";
const stateKey = "frameslice.dashboard-auth-state";
const returnToKey = "frameslice.dashboard-return-to";
const cacheDuration = 30_000;
const sessionLifetimeSeconds = 8 * 60 * 60;

let cachedUser = null;
let cachedAt = 0;
let sessionRequest;

function getSessionToken() {
  const prefix = `${tokenKey}=`;
  const cookie = document.cookie.split("; ").find((entry) => entry.startsWith(prefix));
  return cookie?.slice(prefix.length) || null;
}

export function getDashboardAccessToken() {
  return getSessionToken();
}

function setSessionToken(token) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${tokenKey}=${token}; Path=/; Max-Age=${sessionLifetimeSeconds}; SameSite=Strict${secure}`;
}

export function clearDashboardSession() {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${tokenKey}=; Path=/; Max-Age=0; SameSite=Strict${secure}`;
  sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem(stateKey);
  sessionStorage.removeItem(returnToKey);
  localStorage.removeItem("frameslice.dashboard.email");
  cachedUser = null;
  cachedAt = 0;
  sessionRequest = null;
}

export async function getDashboardSession(force = false) {
  if (!force && cachedAt && Date.now() - cachedAt < cacheDuration) return cachedUser;
  if (sessionRequest) return sessionRequest;

  sessionStorage.removeItem(tokenKey);
  const token = getSessionToken();
  if (!token) {
    cachedUser = null;
    cachedAt = Date.now();
    return null;
  }

  sessionRequest = (async () => {
    const response = await fetch(`${apiUrl}/api/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (response.status === 401) {
      clearDashboardSession();
      cachedAt = Date.now();
      return null;
    }
    if (!response.ok) throw new Error(`Session verification failed (${response.status}).`);

    const result = await response.json();
    if (
      typeof result.user?.id !== "string" ||
      typeof result.user?.email !== "string" ||
      typeof result.user?.name !== "string"
    ) {
      throw new Error("Session verification returned an invalid user.");
    }
    cachedUser = result.user;
    cachedAt = Date.now();
    localStorage.setItem("frameslice.dashboard.email", result.user.email);
    return cachedUser;
  })();

  try {
    return await sessionRequest;
  } finally {
    sessionRequest = null;
  }
}

export async function exchangeDashboardTicket(ticket, state) {
  if (typeof ticket !== "string" || !ticket || typeof state !== "string") {
    throw new Error("The sign-in return is missing its ticket or state.");
  }

  const expectedState = sessionStorage.getItem(stateKey);
  if (!expectedState || expectedState !== state) {
    clearDashboardSession();
    throw new Error("The sign-in state did not match. Please sign in again.");
  }

  const response = await fetch(`${apiUrl}/api/auth/ticket/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket, state }),
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result?.error || `Sign-in exchange failed (${response.status}).`);
  }

  const result = await response.json();
  if (typeof result?.token !== "string" || !result.token) {
    throw new Error("The sign-in exchange returned an invalid session.");
  }

  setSessionToken(result.token);
  sessionStorage.removeItem(stateKey);
  cachedUser = null;
  cachedAt = 0;
  const user = await getDashboardSession(true);
  if (!user) throw new Error("The new dashboard session could not be verified.");
  return user;
}

export function beginDashboardSignIn(route = "login", returnTo = "/studio/slicer") {
  sessionStorage.setItem(returnToKey, returnTo);
  window.location.assign(route === "signup" ? "/register" : "/login");
}

export async function submitDashboardCredentials(mode, credentials) {
  const state = crypto.randomUUID();
  sessionStorage.setItem(stateKey, state);
  const endpoint = mode === "register" ? "signup" : "signin";
  const response = await fetch(`${apiUrl}/api/auth/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...credentials, state }),
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof result?.error === "string"
        ? result.error
        : `Sign-in failed (${response.status}).`,
    );
  }
  if (typeof result?.ticket !== "string" || result.state !== state) {
    throw new Error("The sign-in response was invalid.");
  }
  return { ticket: result.ticket, state };
}

export async function beginOAuthSignIn(provider) {
  const response = await fetch(`${apiUrl}/api/auth/providers`, { cache: "no-store" });
  const providers = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Could not check sign-in providers (${response.status}).`);
  }
  if (providers?.[provider] !== true) {
    throw new Error(`${provider === "github" ? "GitHub" : "Google"} sign-in is not configured.`);
  }

  const state = crypto.randomUUID();
  sessionStorage.setItem(stateKey, state);
  if (!sessionStorage.getItem(returnToKey)) {
    sessionStorage.setItem(returnToKey, "/studio/slicer");
  }
  window.location.assign(`${apiUrl}/api/auth/${provider}/start?state=${encodeURIComponent(state)}`);
}
