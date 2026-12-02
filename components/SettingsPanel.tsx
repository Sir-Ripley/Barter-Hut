'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase';
import { apiJson } from '@/lib/client';
import type { Profile } from '@/lib/types';

interface Settings {
  contact_email: string | null;
  contact_email_verified: boolean;
  contact_phone: string | null;
  contact_phone_verified: boolean;
  notify_email: boolean;
  notify_sms: boolean;
  notify_proposals: boolean;
  notify_messages: boolean;
  notify_trade_updates: boolean;
  readiness: { emailProvider: boolean; smsProvider: boolean };
}

/** Settings: verified contact channels + notification preferences.
 *  Email/phone are for barter alerts only — the wallet stays the login. */
export default function SettingsPanel({ me }: { me: Profile }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [email, setEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneSent, setPhoneSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(async () => {
    try {
      const { settings: s } = await apiJson<{ settings: Settings }>('/api/profile/settings');
      setSettings(s);
      setEmail(s.contact_email ?? '');
      setPhone(s.contact_phone ?? '');
    } catch {
      /* settings load is best-effort */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // If the trader just clicked the email verification link, a Supabase
  // session exists — confirm it against the wallet profile automatically.
  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabaseBrowser().auth.getSession();
        const sessionEmail = data.session?.user?.email?.toLowerCase();
        if (!sessionEmail || !data.session?.access_token) return;
        const { settings: s } = await apiJson<{ settings: Settings }>('/api/profile/settings');
        if (s.contact_email_verified && s.contact_email === sessionEmail) return;
        await apiJson('/api/profile/contact', {
          method: 'POST',
          body: JSON.stringify({ action: 'email_confirm', email: sessionEmail, supabase_token: data.session.access_token }),
        });
        setOk('Email verified 🌿');
        await load();
      } catch {
        /* no pending email verification */
      }
    })();
  }, [load]);

  async function savePrefs(patch: Partial<Settings>) {
    if (!settings) return;
    setSettings({ ...settings, ...patch });
    try {
      const { settings: s } = await apiJson<{ settings: Settings }>('/api/profile/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setSettings(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences');
    }
  }

  async function sendEmailVerification() {
    setBusy(true);
    setError('');
    setOk('');
    try {
      await apiJson('/api/profile/settings', { method: 'PATCH', body: JSON.stringify({ contact_email: email }) });
      const { error: err } = await supabaseBrowser().auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/dashboard`, shouldCreateUser: true },
      });
      if (err) throw new Error(err.message);
      setEmailSent(true);
      setOk('Verification email sent — click the link (or enter the code if your email shows one).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification email');
    } finally {
      setBusy(false);
    }
  }

  async function confirmEmailCode() {
    setBusy(true);
    setError('');
    try {
      const { data, error: err } = await supabaseBrowser().auth.verifyOtp({ email, token: emailCode.trim(), type: 'email' });
      if (err || !data.session?.access_token) throw new Error(err?.message || 'That code did not verify');
      await apiJson('/api/profile/contact', {
        method: 'POST',
        body: JSON.stringify({ action: 'email_confirm', email, supabase_token: data.session.access_token }),
      });
      setOk('Email verified 🌿');
      setEmailSent(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email verification failed');
    } finally {
      setBusy(false);
    }
  }

  async function sendPhoneCode() {
    setBusy(true);
    setError('');
    setOk('');
    try {
      await apiJson('/api/profile/settings', { method: 'PATCH', body: JSON.stringify({ contact_phone: phone }) });
      await apiJson('/api/profile/contact', { method: 'POST', body: JSON.stringify({ action: 'phone_start', phone }) });
      setPhoneSent(true);
      setOk('Text sent — enter the 6-digit code.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send text');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function confirmPhoneCode() {
    setBusy(true);
    setError('');
    try {
      await apiJson('/api/profile/contact', { method: 'POST', body: JSON.stringify({ action: 'phone_confirm', phone, code: phoneCode }) });
      setOk('Phone verified 🌿');
      setPhoneSent(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Phone verification failed');
    } finally {
      setBusy(false);
    }
  }

  async function sendTestAlert() {
    setBusy(true);
    setError('');
    setOk('');
    try {
      const { channels, readiness } = await apiJson<{ channels: string[]; readiness: { emailProvider: boolean; smsProvider: boolean } }>(
        '/api/profile/notifications/test',
        { method: 'POST', body: JSON.stringify({}) },
      );
      const live = channels.filter((c) => (c === 'email' ? readiness.emailProvider : readiness.smsProvider));
      setOk(
        live.length
          ? `Test alert sent by ${live.join(' + ')} 🌿`
          : 'Test alert recorded — delivery lights up when the Hut keeper connects the provider.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send test alert');
    } finally {
      setBusy(false);
    }
  }

  if (!settings) return null;

  const toggle = (key: keyof Settings, label: string, note?: string) => (
    <label className="toggle-row">
      <input
        type="checkbox"
        checked={Boolean(settings[key])}
        onChange={(e) => savePrefs({ [key]: e.target.checked } as Partial<Settings>)}
      />
      <span>{label}{note ? <small>{note}</small> : null}</span>
    </label>
  );

  return (
    <section className="panel glass">
      <h2>Settings &amp; notifications</h2>
      <p className="panel-note">
        Your wallet is your sign-in. Email and phone are optional, verified contact channels
        so the Hut can tap your shoulder when someone wants to barter.
      </p>
      {error && <p className="form-error">{error}</p>}
      {ok && <p className="form-ok">{ok}</p>}

      <h3>Email {settings.contact_email_verified && <span className="badge badge-wallet">✓ verified</span>}</h3>
      <label className="field">
        <span>Notification email</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      <div className="button-row">
        <button className="btn btn-teal btn-small" onClick={sendEmailVerification} disabled={busy || !email.includes('@')}>
          {settings.contact_email_verified ? 'Re-verify email' : 'Verify email'}
        </button>
      </div>
      {emailSent && (
        <>
          <label className="field">
            <span>Code from the email (if it shows one)</span>
            <input value={emailCode} onChange={(e) => setEmailCode(e.target.value)} placeholder="123456" inputMode="numeric" />
          </label>
          <button className="btn btn-ghost btn-small" onClick={confirmEmailCode} disabled={busy || emailCode.trim().length < 6}>
            Confirm code
          </button>
        </>
      )}

      <h3 style={{ marginTop: '1.2rem' }}>Phone {settings.contact_phone_verified && <span className="badge badge-wallet">✓ verified</span>}</h3>
      <label className="field">
        <span>Mobile number for texts</span>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 555 5555" />
      </label>
      <div className="button-row">
        <button className="btn btn-teal btn-small" onClick={sendPhoneCode} disabled={busy || phone.trim().length < 7}>
          {settings.contact_phone_verified ? 'Re-verify phone' : 'Text me a code'}
        </button>
      </div>
      {phoneSent && (
        <>
          <label className="field">
            <span>6-digit code</span>
            <input value={phoneCode} onChange={(e) => setPhoneCode(e.target.value)} placeholder="123456" inputMode="numeric" />
          </label>
          <button className="btn btn-ghost btn-small" onClick={confirmPhoneCode} disabled={busy || phoneCode.trim().length !== 6}>
            Confirm code
          </button>
        </>
      )}
      {!settings.readiness.smsProvider && (
        <p className="panel-note">Text delivery lights up when the Hut keeper connects an SMS provider — your number and preferences are saved either way.</p>
      )}

      <h3 style={{ marginTop: '1.2rem' }}>Notify me</h3>
      {toggle('notify_email', 'By email', settings.contact_email_verified ? undefined : 'needs a verified email')}
      {toggle('notify_sms', 'By text', settings.contact_phone_verified ? undefined : 'needs a verified phone')}
      {toggle('notify_proposals', 'When someone proposes a barter on my page')}
      {toggle('notify_messages', 'When I get a trade-room message')}
      {toggle('notify_trade_updates', 'When a trade is accepted, confirmed, or closed')}
      {!settings.readiness.emailProvider && settings.notify_email && (
        <p className="panel-note">Email delivery lights up when the Hut keeper connects an email provider — alerts are recorded in your Hut outbox until then.</p>
      )}
      {!settings.readiness.smsProvider && settings.notify_sms && (
        <p className="panel-note">Text delivery lights up when the Hut keeper connects an SMS provider — alerts are recorded in your Hut outbox until then.</p>
      )}
      <div className="button-row">
        <button
          className="btn btn-ghost btn-small"
          onClick={sendTestAlert}
          disabled={busy || !((settings.notify_email && settings.contact_email_verified) || (settings.notify_sms && settings.contact_phone_verified))}
        >
          Send test alert
        </button>
      </div>
      <p className="panel-note">Signed in as @{me.handle} with your wallet{me.basename_verified && me.basename ? <> · ✓ {me.basename}</> : null}.</p>
    </section>
  );
}
