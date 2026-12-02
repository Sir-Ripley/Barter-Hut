'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, apiJson } from '@/lib/client';
import { CATEGORIES, type PortfolioItem, type Profile } from '@/lib/types';

export default function PortfolioPanel({ me }: { me: Profile }) {
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Crafts & Handmade');
  const [imageUrl, setImageUrl] = useState('');
  const [tradeMode, setTradeMode] = useState<'barter' | 'fee' | 'either'>('either');
  const [feeUsd, setFeeUsd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { items: mine } = await apiJson<{ items: PortfolioItem[] }>(`/api/portfolio?profile=${me.id}`);
      setItems(mine);
    } catch {
      setItems([]);
    }
  }, [me.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setImageUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    setBusy(true);
    setError('');
    try {
      await apiJson('/api/portfolio', {
        method: 'POST',
        body: JSON.stringify({ title, description, category, image_url: imageUrl, trade_mode: tradeMode, fee_usd: feeUsd ? Number(feeUsd) : null }),
      });
      setTitle('');
      setDescription('');
      setImageUrl('');
      setFeeUsd('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await apiJson(`/api/portfolio/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove item');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>🛠️ Things I can make</h2>
      <p className="panel-note">Your portfolio shelf — goods and creations you can make to order, shown on your public Hut page.</p>
      {items.length > 0 && (
        <ul className="list-plain">
          {items.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <span className="panel-note"> · {item.category}{item.fee_usd ? ` · $${item.fee_usd}` : ''}</span>
              {item.description && <p className="panel-note">{item.description}</p>}
              <button className="btn btn-ghost btn-small" onClick={() => remove(item.id)} disabled={busy}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <label className="field">
        <span>What can you make?</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Knitted socks in your colors" />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Materials, turnaround, what trades delight you…" />
      </label>
      <label className="field">
        <span>Category</span>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Photo</span>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="form-preview" />
      )}
      <label className="field">
        <span>Trade terms</span>
        <select value={tradeMode} onChange={(e) => setTradeMode(e.target.value as typeof tradeMode)}>
          <option value="either">Barter or fee</option>
          <option value="barter">Barter only</option>
          <option value="fee">Fee only</option>
        </select>
      </label>
      {tradeMode !== 'barter' && (
        <label className="field">
          <span>Fee (USD)</span>
          <input type="number" min="0" step="0.01" value={feeUsd} onChange={(e) => setFeeUsd(e.target.value)} />
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-gold" onClick={add} disabled={busy || !title.trim()}>{busy ? 'Adding…' : 'Add to my shelf'}</button>
    </section>
  );
}
