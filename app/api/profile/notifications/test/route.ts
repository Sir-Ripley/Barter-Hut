import { requireProfile } from '@/lib/auth';
import { notificationReadiness, sendTestNotification } from '@/lib/server/notify';
import { json, fail } from '@/lib/api';

/** Send a test alert to the signed-in trader's verified, enabled
 *  notification channels so email/text wiring can be proven end to end. */
export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const { channels } = await sendTestNotification(profile.id);
  if (!channels.length) return fail('Verify an email or phone and enable that channel first');
  return json({ ok: true, channels, readiness: notificationReadiness() });
}
