import { supabaseServer } from '@/lib/supabase';
import { readTwilioParams, twilioConfigured, validTwilioSignature } from '@/lib/server/twilio';

/** Twilio delivery-status callback: reconciles provider message ids in
 *  the notification outbox (sent -> delivered / failed). */
export async function POST(req: Request) {
  if (!twilioConfigured()) return new Response('SMS provider not configured', { status: 503 });
  const params = await readTwilioParams(req);
  if (!validTwilioSignature(req, params, '/api/sms/status')) return new Response('Invalid signature', { status: 403 });

  const sid = params.MessageSid || params.SmsSid || '';
  const status = (params.MessageStatus || params.SmsStatus || '').toLowerCase();
  if (!sid || !status) return new Response('ok');

  const db = supabaseServer();
  const now = new Date().toISOString();
  if (status === 'delivered') {
    await db.from('barter_notifications').update({ status: 'delivered', delivered_at: now, error: null }).eq('provider_message_id', sid);
  } else if (status === 'failed' || status === 'undelivered') {
    await db.from('barter_notifications').update({ status: 'failed', error: `Twilio ${status}` }).eq('provider_message_id', sid);
  } else if (status === 'sent' || status === 'sending' || status === 'queued') {
    await db.from('barter_notifications').update({ status: 'sent' }).eq('provider_message_id', sid);
  }
  return new Response('ok');
}
