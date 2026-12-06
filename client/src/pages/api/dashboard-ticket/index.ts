import { createHash, randomBytes } from 'node:crypto';
import { lt } from 'drizzle-orm';
import type { APIRoute } from 'astro';

import { auth } from '../../../lib/auth';
import { db } from '../../../db/db';
import { dashboardTicket } from '../../../schema';
import { jsonResponse } from '../../../lib/dashboard-auth';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return jsonResponse({ error: 'Sign in before requesting a dashboard ticket.' }, 401);

  let state: unknown;
  try {
    ({ state } = await request.json());
  } catch {
    return jsonResponse({ error: 'A valid sign-in state is required.' }, 400);
  }
  if (typeof state !== 'string' || state.length < 16 || state.length > 128) {
    return jsonResponse({ error: 'A valid sign-in state is required.' }, 400);
  }

  const ticket = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(ticket).digest('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60_000);

  await db.delete(dashboardTicket).where(lt(dashboardTicket.expiresAt, now));
  await db.insert(dashboardTicket).values({
    tokenHash,
    state,
    expiresAt,
    userId: session.user.id,
  });

  return jsonResponse({ ticket, state });
};
