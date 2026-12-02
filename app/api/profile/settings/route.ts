import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { dispatchQueuedNotifications, notificationReadiness } from '@/lib/server/notify';
import { json, fail, readJson, str } from '@/lib/api';

const PREF_KEYS = ['notify_email', 'notify_sms', 'notify_proposals', 'notify_messages', 'notify_trade_updates'] as const;

function settingsOf(p: any) {
  return {
    contact_email: p.contact_email ?? null,
    contact_email_verified: Boolean(p.contact_email_verified),
    contact_phone: p.contact_phone ?? null,
    contact_phone_verified: Boolean(p.contact_phone_verified),
    notify_email: p.notify_email !== false,
    notify_sms: Boolean(p.notify_sms),
    notify_proposals: p.notify_proposals !== false,
    notify_messages: p.notify_messages !== false,
    notify_trade_updates: p.notify_trade_updates !== false,
    readiness: notificationReadiness(),
  };
}

export async function GET(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  // Opportunistically flush this trader's queued alerts now that a
  // provider may be connected; immediate sends cover new events.
  const readiness = notificationReadiness();
  if (readiness.emailProvider || readiness.smsProvider) {
    await dispatchQueuedNotifications({ profileId: profile.id, limit: 10 }).catch(() => undefined);
  }
  return json({ settings: settingsOf(profile) });
}

export async function PATCH(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  const body = await readJson(req);
  const patch: Record<string, unknown> = {};
  for (const k of PREF_KEYS) {
    if (body[k] !== undefined) patch[k] = Boolean(body[k]);
  }
  if (body.contact_email !== undefined) {
    const email = str(body.contact_email, 200).toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('That email does not look valid');
    patch.contact_email = email || null;
    if (email !== (profile.contact_email ?? '')) patch.contact_email_verified = false;
  }
  if (body.contact_phone !== undefined) {
    const phone = str(body.contact_phone, 40).replace(/[\s()-]/g, '');
    if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) return fail('That phone number does not look valid');
    patch.contact_phone = phone || null;
    if (phone !== (profile.contact_phone ?? '')) patch.contact_phone_verified = false;
  }
  const db = supabaseServer();
  const { data, error } = await db.from('barter_profiles').update(patch).eq('id', profile.id).select('*').single();
  if (error) return fail(error.message, 500);
  return json({ settings: settingsOf(data) });
}
