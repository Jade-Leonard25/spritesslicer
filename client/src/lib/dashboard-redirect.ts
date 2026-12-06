const dashboardUrl = (
  import.meta.env.PUBLIC_DASHBOARD_URL ?? 'https://dashboard-spriteslicer.netlify.app'
).replace(/\/+$/, '');

export async function completeDashboardSignIn(stateFromUrl: string | null) {
  const state = stateFromUrl || crypto.randomUUID();
  const response = await fetch('/api/dashboard-ticket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
    cache: 'no-store',
  });

  let result: Record<string, unknown> = {};
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      result = body as Record<string, unknown>;
    }
  } catch {
    if (response.ok) {
      throw new Error(`The server returned an empty or invalid response (${response.status}).`);
    }
  }

  if (!response.ok) {
    throw new Error(
      typeof result.error === 'string'
        ? result.error
        : `Could not start dashboard sign-in (${response.status}; empty or invalid response).`,
    );
  }
  if (typeof result.ticket !== 'string' || typeof result.state !== 'string') {
    throw new Error('The server returned an invalid dashboard ticket.');
  }

  const callback = new URL(dashboardUrl);
  callback.hash = `/auth/callback?ticket=${encodeURIComponent(result.ticket)}&state=${encodeURIComponent(result.state)}`;
  window.location.assign(callback.href);
}
