import { createHash, randomInt } from 'crypto';
import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { notificationReadiness, sendSms } from '@/lib/server/notify';
import { json, fail, readJson, str } from '@/lib/api';

/**
 * Contact verification for notifications (never a login):
 *  - email: the browser proves the inbox via Supabase email OTP/link,
 *    then sends the resulting token here; we check it server-side and
 *    mark the wallet profile's email verified.
 *  - phone: 6-digit SMS code (Twilio when configured; honest 503 until).
 */

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (/^\d{10}$/.test(digits)) return `+1${digits}`;
  if (/^\d{11}$/.test(digits) && digits.startsWith('1')) return `+${digits}`;
  return digits.startsWith('+') ? digits : `+${digits}`;
}

function codeHash(profileId: string, code: string): string {
  return createHash('sha256').update(`${profileId}:${code}`).digest('hex');
}

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const action = str(body.action, 30);
  const db = supabaseServer();

  if (action === 'email_confirm') {
    const email = str(body.email, 200).toLowerCase();
    const token = str(body.supabase_token, 4000);
    if (!email || !token) return fail('email and supabase_token are required');
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return fail('Email verification token did not check out', 401);
    if ((data.user.email ?? '').toLowerCase() !== email) return fail('That verification was for a different email', 401);
    const { data: updated, error: upErr } = await db
      .from('barter_profiles')
      .update({ contact_email: email, contact_email_verified: true })
      .eq('id', profile.id)
      .select('*')
      .single();
    if (upErr) return fail(upErr.message, 500);
    return json({ ok: true, contact_email: updated.contact_email, contact_email_verified: true });
  }

  if (action === 'phone_start') {
    const phone = normalizePhone(str(body.phone, 40));
    if (!/^\+[0-9]{8,15}$/.test(phone)) return fail('Enter a valid phone number with country code');
    if (phone !== (profile.contact_phone ?? '')) {
      await db.from('barter_profiles').update({ contact_phone: phone, contact_phone_verified: false }).eq('id', profile.id);
    }
    if (!notificationReadiness().smsProvider) {
      return json(
        { error: 'Text verification is not switched on for this Hut yet — your number is saved, and texts light up when the Hut keeper connects an SMS provider.', configured: false },
        503,
      );
    }
    const { data: recent } = await db
      .from('barter_contact_verifications')
      .select('created_at')
      .eq('profile_id', profile.id)
      .eq('channel', 'phone')
      .eq('target', phone)
      .order('created_at', { ascending: false })
      .limit(1);
    if (recent?.[0] && Date.now() - new Date(recent[0].created_at).getTime() < 60 * 1000) {
      return fail('A code was just sent — wait a minute before requesting another', 429);
    }
    const code = String(randomInt(100000, 1000000));
    const { error } = await db.from('barter_contact_verifications').insert({
      profile_id: profile.id,
      channel: 'phone',
      target: phone,
      code_hash: codeHash(profile.id, code),
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (error) return fail(error.message, 500);
    await db.from('barter_profiles').update({ contact_phone: phone, contact_phone_verified: false }).eq('id', profile.id);
    try {
      await sendSms(phone, `Your Barter-Hut verification code is ${code}. It expires in 10 minutes.`);
    } catch {
      return fail('Could not send the text — try again in a moment', 502);
    }
    return json({ ok: true, sent: true });
  }

  if (action === 'phone_confirm') {
    const phone = normalizePhone(str(body.phone, 40));
    const code = str(body.code, 10).replace(/\D/g, '');
    if (!phone || code.length !== 6) return fail('phone and the 6-digit code are required');
    const { data: rows } = await db
      .from('barter_contact_verifications')
      .select('*')
      .eq('profile_id', profile.id)
      .eq('channel', 'phone')
      .eq('target', phone)
      .order('created_at', { ascending: false })
      .limit(1);
    const row = rows?.[0];
    if (!row) return fail('No verification in progress for that number — request a code first');
    if (new Date(row.expires_at).getTime() < Date.now()) return fail('That code expired — request a new one');
    if (row.attempts >= 5) return fail('Too many tries — request a new code');
    if (row.code_hash !== codeHash(profile.id, code)) {
      await db.from('barter_contact_verifications').update({ attempts: row.attempts + 1 }).eq('id', row.id);
      return fail('That code does not match');
    }
    await db.from('barter_contact_verifications').delete().eq('id', row.id);
    const { error } = await db
      .from('barter_profiles')
      .update({ contact_phone: phone, contact_phone_verified: true })
      .eq('id', profile.id);
    if (error) return fail(error.message, 500);
    return json({ ok: true, contact_phone: phone, contact_phone_verified: true });
  }

  return fail('Unknown action');
}
