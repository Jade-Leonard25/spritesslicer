const authUrl = (import.meta.env.VITE_AUTH_URL || "https://spritesslicer.vercel.app").replace(/\/+$/, "");
const tokenKey = "frameslice.dashboard-token";
const stateKey = "frameslice.dashboard-auth-state";
const cacheDuration = 30_000;

let cachedUser = null;
let cachedAt = 0;
let sessionRequest;

export function clearDashboardSession() {
  sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem(stateKey);
  localStorage.removeItem("frameslice.dashboard.email");
  cachedUser = null;
  cachedAt = 0;
  sessionRequest = null;
}

export async function getDashboardSession(force = false) {
  if (!force && cachedAt && Date.now() - cachedAt < cacheDuration) return cachedUser;
  if (sessionRequest) return sessionRequest;

  const token = sessionStorage.getItem(tokenKey);
  if (!token) {
    cachedUser = null;
    cachedAt = Date.now();
    return null;
  }

  sessionRequest = (async () => {
    const response = await fetch(`${authUrl}/api/dashboard-session`, {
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
  if (expectedState && expectedState !== state) {
    clearDashboardSession();
    throw new Error("The sign-in state did not match. Please sign in again.");
  }

  const response = await fetch(`${authUrl}/api/dashboard-ticket/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket, state }),
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || `Sign-in exchange failed (${response.status}).`);
  }

  const result = await response.json();
  if (typeof result.token !== "string" || !result.token) {
    throw new Error("The sign-in exchange returned an invalid session.");
  }

  sessionStorage.setItem(tokenKey, result.token);
  sessionStorage.removeItem(stateKey);
  cachedUser = null;
  cachedAt = 0;
  const user = await getDashboardSession(true);
  if (!user) throw new Error("The new dashboard session could not be verified.");
  return user;
}

export function beginDashboardSignIn(route = "login") {
  const state = crypto.randomUUID();
  sessionStorage.setItem(stateKey, state);
  window.location.assign(`${authUrl}/${route}/?state=${encodeURIComponent(state)}`);
}
