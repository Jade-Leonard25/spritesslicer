import type { APIRoute } from 'astro';

import {
  dashboardCors,
  jsonResponse,
  verifyDashboardToken,
} from '../../lib/dashboard-auth';

export const prerender = false;

export const OPTIONS: APIRoute = ({ request }) => {
  const cors = dashboardCors(request);
  return cors.allowed
    ? new Response(null, { status: 204, headers: cors.headers })
    : jsonResponse({ error: 'Origin is not allowed.' }, 403);
};

export const GET: APIRoute = ({ request }) => {
  const cors = dashboardCors(request);
  if (!cors.allowed) return jsonResponse({ error: 'Origin is not allowed.' }, 403);

  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const user = token ? verifyDashboardToken(token) : null;
  if (!user) return jsonResponse({ error: 'The dashboard session is invalid or expired.' }, 401, cors.headers);

  return jsonResponse({ user }, 200, cors.headers);
};
