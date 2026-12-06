import { createHmac, timingSafeEqual } from 'node:crypto';

const sessionLifetimeMs = 8 * 60 * 60 * 1000;

export function dashboardCors(request: Request) {
  const allowedOrigin = new URL(
    process.env.PUBLIC_DASHBOARD_URL ?? 'https://dashboard-spriteslicer.netlify.app',
  ).origin;
  const origin = request.headers.get('origin');
  const allowed = origin === allowedOrigin;

  return {
    allowed,
    headers: {
      ...(allowed ? { 'Access-Control-Allow-Origin': allowedOrigin } : {}),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    },
  };
}

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: HeadersInit = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

export function createDashboardToken(user: { id: string; email: string; name: string }) {
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('DASHBOARD_SESSION_SECRET must be set to at least 32 characters.');
  }

  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      exp: Date.now() + sessionLifetimeMs,
    }),
  ).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyDashboardToken(token: string) {
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('DASHBOARD_SESSION_SECRET must be set to at least 32 characters.');
  }

  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = createHmac('sha256', secret).update(payload).digest();
  const supplied = Buffer.from(signature, 'base64url');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof data.sub !== 'string' ||
      typeof data.email !== 'string' ||
      typeof data.name !== 'string' ||
      typeof data.exp !== 'number' ||
      data.exp <= Date.now()
    ) {
      return null;
    }

    return { id: data.sub, email: data.email, name: data.name };
  } catch {
    return null;
  }
}
