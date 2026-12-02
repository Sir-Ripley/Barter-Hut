'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiJson } from '@/lib/client';
import PaymentPanel from './PaymentPanel';
import type { Listing, Payment, Profile, Trade, TradeMessage } from '@/lib/types';

interface TradeData {
  trade: Trade;
  messages: TradeMessage[];
  parties: Profile[];
  listing: Listing | null;
  payments: Payment[];
}

const STATUS_LABEL: Record<Trade['status'], string> = {
  active: 'In progress',
  a_confirmed: 'One side confirmed',
  b_confirmed: 'One side confirmed',
  completed: 'Completed 🌿',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
};

export default function TradeRoom({ tradeId }: { tradeId: string }) {
  const [me, setMe] = useState<Profile | null>(null);
  const [data, setData] = useState<TradeData | null>(null);
  const [draft, setDraft] = useState('');
  const [stars, setStars] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { profile } = await apiJson<{ profile: Profile | null }>('/api/auth/me');
      setMe(profile);
      if (profile) setData(await apiJson<TradeData>(`/api/trades/${tradeId}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load trade');
    }
  }, [tradeId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!me) {
    return (
      <div className="panel">
        <h2>Trade room</h2>
        <p>Sign in to enter this trade room.</p>
        <Link href="/signin" className="btn btn-gold">Sign in</Link>
      </div>
    );
  }
  if (!data) return <div className="panel"><p>{error || 'Opening the trade room…'}</p></div>;

  const { trade, messages, parties, listing, payments } = data;
  const other = parties.find((p) => p.id !== me.id) ?? null;
  const nameOf = (id: string) => (id === me.id ? 'You' : parties.find((p) => p.id === id)?.display_name ?? 'Trader');
  const iConfirmed =
    (trade.status === 'a_confirmed' && trade.party_a === me.id) ||
    (trade.status === 'b_confirmed' && trade.party_b === me.id);

  async function act(action: string) {
    setBusy(true);
    setError('');
    try {
      await apiJson(`/api/trades/${tradeId}`, { method: 'PATCH', body: JSON.stringify({ action }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!draft.trim()) return;
    setBusy(true);
    try {
      await apiJson(`/api/trades/${tradeId}/messages`, { method: 'POST', body: JSON.stringify({ body: draft }) });
      setDraft('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message failed');
    } finally {
      setBusy(false);
    }
  }

  async function review() {
    setBusy(true);
    try {
      await apiJson('/api/reviews', { method: 'POST', body: JSON.stringify({ trade_id: tradeId, stars, body: reviewBody }) });
      setReviewed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="trade-grid">
      <section className="panel">
        <h2>Trade room {listing ? `· ${listing.title}` : ''}</h2>
        <p className="panel-note">
          Status: <strong>{STATUS_LABEL[trade.status]}</strong>
          {other && <> · Trading with <Link href={`/profile/${other.handle}`}>@{other.handle}</Link></>}
        </p>
        <div className="message-list">
          {messages.map((m) => (
            <div key={m.id} className={m.sender_id === me.id ? 'message mine' : 'message'}>
              <strong>{nameOf(m.sender_id)}</strong>
              <p>{m.body}</p>
            </div>
          ))}
        </div>
        {trade.status !== 'cancelled' && (
          <div className="message-form">
            <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Sort out the swap: what, when, how it travels…" />
            <button className="btn btn-teal" onClick={send} disabled={busy}>Send</button>
          </div>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="button-row">
          {trade.status !== 'completed' && trade.status !== 'cancelled' && !iConfirmed && (
            <button className="btn btn-gold" onClick={() => act('confirm')} disabled={busy}>Confirm swap done</button>
          )}
          {iConfirmed && trade.status !== 'completed' && <span className="panel-note">You confirmed — waiting on the other trader.</span>}
          {trade.status !== 'completed' && trade.status !== 'cancelled' && (
            <>
              <button className="btn btn-ghost" onClick={() => act('dispute')} disabled={busy}>Dispute</button>
              <button className="btn btn-ghost" onClick={() => act('cancel')} disabled={busy}>Cancel trade</button>
            </>
          )}
        </div>
        {trade.status === 'completed' && !reviewed && (
          <div className="review-form">
            <h3>Review {other ? `@${other.handle}` : 'your trader'}</h3>
            <label className="field">
              <span>Stars</span>
              <select value={stars} onChange={(e) => setStars(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((s) => (
                  <option key={s} value={s}>{'★'.repeat(s)}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>How did it go?</span>
              <textarea rows={3} value={reviewBody} onChange={(e) => setReviewBody(e.target.value)} />
            </label>
            <button className="btn btn-gold" onClick={review} disabled={busy}>Leave review</button>
          </div>
        )}
        {reviewed && <p className="form-ok">Review posted — thank you for keeping the fire honest. 🌿</p>}
      </section>
      <PaymentPanel trade={trade} me={me} other={other} payments={payments} onChange={load} />
    </div>
  );
}
