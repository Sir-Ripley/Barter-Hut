import { supabaseServer } from '@/lib/supabase';
import { readTwilioParams, twilioConfigured, twiml, validTwilioSignature } from '@/lib/server/twilio';

/**
 * Twilio inbound SMS webhook: the Hut takes text messages for opt-out
 * compliance and help. Point the Twilio number's messaging webhook at
 * POST /api/sms/inbound. Trade conversation itself stays in trade rooms.
 */
const STOP_WORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT']);
const START_WORDS = new Set(['START', 'UNSTOP', 'YES']);
const HELP_WORDS = new Set(['HELP', 'INFO']);

export async function POST(req: Request) {
  if (!twilioConfigured()) return new Response('SMS provider not configured', { status: 503 });
  const params = await readTwilioParams(req);
  if (!validTwilioSignature(req, params, '/api/sms/inbound')) return new Response('Invalid signature', { status: 403 });

  const from = params.From || '';
  const keyword = (params.Body || '').trim().toUpperCase();
  const db = supabaseServer();

  if (STOP_WORDS.has(keyword)) {
    if (from) await db.from('barter_profiles').update({ notify_sms: false }).eq('contact_phone', from);
    return twiml('Barter-Hut: you are opted out of text alerts. Reply START to opt back in.');
  }
  if (START_WORDS.has(keyword)) {
    if (from) {
      const { data: p } = await db.from('barter_profiles').select('id,contact_phone_verified').eq('contact_phone', from).maybeSingle();
      if (p?.contact_phone_verified) await db.from('barter_profiles').update({ notify_sms: true }).eq('id', p.id);
    }
    return twiml('Barter-Hut: text alerts are on for verified numbers. Reply STOP to opt out, HELP for help.');
  }
  if (HELP_WORDS.has(keyword)) {
    return twiml('Barter-Hut alerts: proposals, trade-room messages, and trade updates. Reply STOP to opt out, START to opt in. Manage channels in Hut Settings.');
  }
  return twiml('Barter-Hut: this number sends alerts only — replies to trades happen in your Hut trade room. Reply HELP for options, STOP to opt out.');
}
