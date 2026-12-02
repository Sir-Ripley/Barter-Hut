import { supabaseServer } from '../supabase';

/**
 * Barter notifications: respect each trader's channel + kind preferences,
 * write every notification to the outbox, and deliver through Resend
 * (email) / Twilio (SMS) when those providers are configured. Without a
 * provider the row stays honestly 'queued' — never faked as sent.
 */

export type NotifyKind = 'proposal' | 'message' | 'trade_update';

export function notificationReadiness(): { emailProvider: boolean; smsProvider: boolean } {
  return {
    emailProvider: Boolean(process.env.RESEND_API_KEY),
    smsProvider: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM),
  };
}

async function sendEmail(to: string, subject: string, body: string): Promise<void> {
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
}

export async function sendSms(to: string, body: string): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) throw new Error('SMS provider not configured');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`SMS provider HTTP ${res.status}`);
}

const KIND_TOGGLE: Record<NotifyKind, string> = {
  proposal: 'notify_proposals',
  message: 'notify_messages',
  trade_update: 'notify_trade_updates',
};

export async function notifyProfile(profileId: string, kind: NotifyKind, subject: string, body: string): Promise<void> {
  try {
    const db = supabaseServer();
    const { data: p } = await db.from('barter_profiles').select('*').eq('id', profileId).maybeSingle();
    if (!p) return;
    if (p[KIND_TOGGLE[kind]] === false) return;

    const channels: Array<{ channel: 'email' | 'sms'; target: string }> = [];
    if (p.notify_email && p.contact_email_verified && p.contact_email) channels.push({ channel: 'email', target: p.contact_email });
    if (p.notify_sms && p.contact_phone_verified && p.contact_phone) channels.push({ channel: 'sms', target: p.contact_phone });

    for (const { channel, target } of channels) {
      const { data: row } = await db
        .from('barter_notifications')
        .insert({ profile_id: profileId, kind, channel, target, subject, body })
        .select('id')
        .single();
      if (!row) continue;
      try {
        if (channel === 'email') await sendEmail(target, subject, body);
        else await sendSms(target, `${subject}\n${body}`);
        await db.from('barter_notifications').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', row.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'send failed';
        await db
          .from('barter_notifications')
          .update({ status: msg.includes('not configured') ? 'queued' : 'failed', error: msg })
          .eq('id', row.id);
      }
    }
  } catch {
    /* notifications never break the trade action that triggered them */
  }
}
