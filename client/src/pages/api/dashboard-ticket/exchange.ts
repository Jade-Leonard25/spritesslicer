import { createHash } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { APIRoute } from 'astro';

import { db } from '../../../db/db';
import { dashboardTicket, user } from '../../../schema';
import {
  createDashboardToken,
  dashboardCors,
  jsonResponse,
} from '../../../lib/dashboard-auth';

export const prerender = false;

export const OPTIONS: APIRoute = ({ request }) => {
  const cors = dashboardCors(request);
  return cors.allowed
    ? new Response(null, { status: 204, headers: cors.headers })
    : jsonResponse({ error: 'Origin is not allowed.' }, 403);
};

export const POST: APIRoute = async ({ request }) => {
  const cors = dashboardCors(request);
  if (!cors.allowed) return jsonResponse({ error: 'Origin is not allowed.' }, 403);

  let ticket: unknown;
  let state: unknown;
  try {
    ({ ticket, state } = await request.json());
  } catch {
    return jsonResponse({ error: 'A valid ticket and state are required.' }, 400, cors.headers);
  }
  if (
    typeof ticket !== 'string' ||
    !/^[A-Za-z0-9_-]{40,64}$/.test(ticket) ||
    typeof state !== 'string' ||
    state.length < 16 ||
    state.length > 128
  ) {
    return jsonResponse({ error: 'A valid ticket and state are required.' }, 400, cors.headers);
  }

  const tokenHash = createHash('sha256').update(ticket).digest('hex');
  const [consumed] = await db
    .delete(dashboardTicket)
    .where(
      and(
        eq(dashboardTicket.tokenHash, tokenHash),
        eq(dashboardTicket.state, state),
        gt(dashboardTicket.expiresAt, new Date()),
      ),
    )
    .returning({ userId: dashboardTicket.userId });

  if (!consumed) return jsonResponse({ error: 'This sign-in ticket is invalid or expired.' }, 401, cors.headers);

  const [account] = await db
    .select({ id: user.id, email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, consumed.userId))
    .limit(1);
  if (!account) return jsonResponse({ error: 'The signed-in account no longer exists.' }, 401, cors.headers);

  return jsonResponse({ token: createDashboardToken(account) }, 200, cors.headers);
};
