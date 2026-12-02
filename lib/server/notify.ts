import { supabaseServer } from '../supabase';

/**
 * Barter notifications: respect each trader's channel + kind preferences,
 * write every notification to the outbox, and deliver through Resend
 * (email) / Twilio (SMS) when those providers are configured. Without a
 * provider the row stays honestly 'queued' — never faked as sent — and
 * dispatchQueuedNotifications flushes the backlog once keys land.
 */

export type NotifyKind = 'proposal' | 'message' | 'trade_update';

const MAX_ATTEMPTS = 5;

export function notificationReadiness(): { emailProvider: boolean; smsProvider: boolean } {
  return {
    emailProvider: Boolean(process.env.RESEND_API_KEY),
    smsProvider: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM),
  };
}

function publicUrl(): string {
  return (process.env.BARTER_HUT_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://barter-hut.quantumaffinitygravity.com').replace(/\/$/, '');
}

async function sendEmail(to: string, subject: string, body: string): Promise<string | null> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('Email provider not configured');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM || 'Barter-Hut <hut@quantumaffinitygravity.com>',
      to,
      subject,
      text: body,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Email provider HTTP ${res.status}`);
  const data = await res.json().catch(() => null);
  return typeof data?.id === 'string' ? data.id : null;
}

export async function sendSms(to: string, body: string): Promise<string | null> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) throw new Error('SMS provider not configured');
  const params = new URLSearchParams({ To: to, From: from, Body: body });
  const callback = process.env.TWILIO_STATUS_CALLBACK_URL || `${publicUrl()}/api/sms/status`;
  if (callback.startsWith('https://')) params.set('StatusCallback', callback);
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`SMS provider HTTP ${res.status}`);
  const data = await res.json().catch(() => null);
  return typeof data?.sid === 'string' ? data.sid : null;
}

const KIND_TOGGLE: Record<NotifyKind, string> = {
  proposal: 'notify_proposals',
  message: 'notify_messages',
  trade_update: 'notify_trade_updates',
};

type Channel = 'email' | 'sms';

function channelsForProfile(p: any): Array<{ channel: Channel; target: string }> {
  const channels: Array<{ channel: Channel; target: string }> = [];
  if (p.notify_email && p.contact_email_verified && p.contact_email) channels.push({ channel: 'email', target: p.contact_email });
  if (p.notify_sms && p.contact_phone_verified && p.contact_phone) channels.push({ channel: 'sms', target: p.contact_phone });
  return channels;
}

async function deliverNotification(row: any): Promise<'sent' | 'queued' | 'failed' | 'skipped'> {
  const db = supabaseServer();
  const readiness = notificationReadiness();
  const providerReady = row.channel === 'email' ? readiness.emailProvider : readiness.smsProvider;
  const now = new Date().toISOString();
  if (!providerReady) {
    await db
      .from('barter_notifications')
      .update({ status: 'queued', error: `${row.channel === 'email' ? 'Email' : 'SMS'} provider not configured`, last_attempt_at: now, next_attempt_at: null })
      .eq('id', row.id);
    return 'queued';
  }
  try {
    const providerId = row.channel === 'email'
      ? await sendEmail(row.target, row.subject, row.body)
      : await sendSms(row.target, `${row.subject}\n${row.body}`);
    await db
      .from('barter_notifications')
      .update({
        status: 'sent',
        sent_at: now,
        last_attempt_at: now,
        next_attempt_at: null,
        attempts: Number(row.attempts ?? 0) + 1,
        provider_message_id: providerId,
        error: null,
      })
      .eq('id', row.id);
    return 'sent';
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'send failed';
    const attempts = Number(row.attempts ?? 0) + 1;
    const exhausted = attempts >= MAX_ATTEMPTS;
    await db
      .from('barter_notifications')
      .update({
        status: exhausted ? 'failed' : 'queued',
        error: msg,
        attempts,
        last_attempt_at: now,
        next_attempt_at: exhausted ? null : new Date(Date.now() + attempts * 5 * 60 * 1000).toISOString(),
      })
      .eq('id', row.id);
    return exhausted ? 'failed' : 'queued';
  }
}

async function queueAndDeliver(profileId: string, kind: NotifyKind, subject: string, body: string, channels: Array<{ channel: Channel; target: string }>): Promise<number> {
  const db = supabaseServer();
  let queued = 0;
  for (const { channel, target } of channels) {
    const { data: row } = await db
      .from('barter_notifications')
      .insert({ profile_id: profileId, kind, channel, target, subject, body })
      .select('*')
      .single();
    if (!row) continue;
    queued += 1;
    await deliverNotification(row);
  }
  return queued;
}

export async function notifyProfile(profileId: string, kind: NotifyKind, subject: string, body: string): Promise<void> {
  try {
    const db = supabaseServer();
    const { data: p } = await db.from('barter_profiles').select('*').eq('id', profileId).maybeSingle();
    if (!p) return;
    if (p[KIND_TOGGLE[kind]] === false) return;
    await queueAndDeliver(profileId, kind, subject, body, channelsForProfile(p));
  } catch {
    /* notifications never break the trade action that triggered them */
  }
}

/** Send a test alert to the trader's verified, enabled channels. */
export async function sendTestNotification(profileId: string): Promise<{ channels: Channel[] }> {
  const db = supabaseServer();
  const { data: p } = await db.from('barter_profiles').select('*').eq('id', profileId).maybeSingle();
  if (!p) return { channels: [] };
  const channels = channelsForProfile(p);
  await queueAndDeliver(
    profileId,
    'trade_update',
    'Barter-Hut test alert 🌿',
    'Your Barter-Hut notifications are wired up. Trade proposals, messages, and updates will tap your shoulder here.',
    channels,
  );
  return { channels: channels.map((c) => c.channel) };
}

/** Flush queued/failed notifications whose provider is now configured. */
export async function dispatchQueuedNotifications(opts: { profileId?: string; limit?: number } = {}): Promise<{ scanned: number; sent: number; queued: number; failed: number }> {
  const db = supabaseServer();
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 100);
  let query = db
    .from('barter_notifications')
    .select('*')
    .in('status', ['queued', 'failed'])
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (opts.profileId) query = query.eq('profile_id', opts.profileId);
  const { data: rows } = await query;
  const now = Date.now();
  const due = (rows ?? []).filter((r: any) => !r.next_attempt_at || new Date(r.next_attempt_at).getTime() <= now);
  const result = { scanned: due.length, sent: 0, queued: 0, failed: 0 };
  for (const row of due) {
    const outcome = await deliverNotification(row);
    if (outcome === 'sent') result.sent += 1;
    else if (outcome === 'failed') result.failed += 1;
    else result.queued += 1;
  }
  return result;
}
