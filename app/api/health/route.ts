import { supabaseServer } from '@/lib/supabase';
import { notificationReadiness } from '@/lib/server/notify';
import { json } from '@/lib/api';

/** Public readiness probe: database + storage reachable, provider flags.
 *  No secrets, no user data. */
export async function GET() {
  const checks: Record<string, boolean> = { database: false, storage: false };
  try {
    const db = supabaseServer();
    const { error } = await db.from('barter_profiles').select('id', { head: true, count: 'exact' }).limit(1);
    checks.database = !error;
    const { data: buckets, error: bucketError } = await db.storage.listBuckets();
    checks.storage = !bucketError && Boolean(buckets?.some((b) => b.id === 'barter-images'));
  } catch {
    /* checks stay false */
  }
  const readiness = notificationReadiness();
  const ok = checks.database && checks.storage;
  return json(
    {
      ok,
      checks,
      providers: {
        email: readiness.emailProvider,
        sms: readiness.smsProvider,
        gemini: Boolean(process.env.GEMINI_API_KEY),
        escrow: Boolean(process.env.NEXT_PUBLIC_ESCROW_ADDRESS),
      },
      ts: new Date().toISOString(),
    },
    ok ? 200 : 503,
  );
}
