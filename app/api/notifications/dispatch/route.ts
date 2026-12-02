import { dispatchQueuedNotifications, notificationReadiness } from '@/lib/server/notify';
import { json, fail } from '@/lib/api';

/** Flush queued email/SMS notifications. Protected by CRON_SECRET or
 *  ADMIN_SECRET (Bearer token or x-admin-secret header) so a scheduler
 *  or the Hut keeper can sweep the outbox after connecting providers. */
function authorized(req: Request): boolean {
  const secrets = [process.env.CRON_SECRET, process.env.ADMIN_SECRET].filter(Boolean) as string[];
  if (!secrets.length) return false;
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const header = req.headers.get('x-admin-secret') || '';
  return secrets.includes(bearer) || secrets.includes(header);
}

async function run(req: Request) {
  if (!authorized(req)) return fail('Unauthorized', 401);
  const result = await dispatchQueuedNotifications({ limit: 50 });
  return json({ ok: true, ...result, readiness: notificationReadiness() });
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
