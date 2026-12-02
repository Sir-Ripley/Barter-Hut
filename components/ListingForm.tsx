'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, apiJson } from '@/lib/client';
import { CATEGORIES, type Listing, type NftAsset } from '@/lib/types';

export default function ListingForm({ editId }: { editId?: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<'offer' | 'need'>('offer');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Art & Design');
  const [tags, setTags] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [tradeMode, setTradeMode] = useState<'barter' | 'fee' | 'either'>('either');
  const [feeUsd, setFeeUsd] = useState('');
  const [location, setLocation] = useState('');
  const [remote, setRemote] = useState(true);
  const [nftAssetId, setNftAssetId] = useState('');
  const [myNfts, setMyNfts] = useState<NftAsset[]>([]);
  const [status, setStatus] = useState<'active' | 'paused' | 'closed'>('active');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    apiJson<{ profile: unknown }>('/api/auth/me')
      .then(({ profile }) => setSignedIn(Boolean(profile)))
      .catch(() => setSignedIn(false));
    apiJson<{ nfts: NftAsset[] }>('/api/nfts')
      .then(({ nfts }) => setMyNfts(nfts.filter((n) => n.status !== 'released')))
      .catch(() => setMyNfts([]));
    if (editId) {
      apiJson<{ listing: Listing }>(`/api/listings/${editId}`).then(({ listing }) => {
        setKind(listing.kind);
        setTitle(listing.title);
        setDescription(listing.description);
        setCategory(listing.category);
        setTags(listing.tags.join(', '));
        setImageUrl(listing.image_url ?? '');
        setTradeMode(listing.trade_mode);
        setFeeUsd(listing.fee_usd ? String(listing.fee_usd) : '');
        setLocation(listing.location);
        setRemote(listing.remote);
        setNftAssetId(listing.nft_asset_id ?? '');
        setStatus(listing.status);
      }).catch(() => setError('Could not load that listing'));
    }
  }, [editId]);

  async function upload(file: File) {
    setBusy(true);
    setError('');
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

  async function submit() {
    setBusy(true);
    setError('');
    const payload = {
      kind,
      title,
      description,
      category,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      image_url: imageUrl,
      trade_mode: tradeMode,
      fee_usd: feeUsd ? Number(feeUsd) : null,
      location,
      remote,
      nft_asset_id: nftAssetId || null,
      ...(editId ? { status } : {}),
    };
    try {
      if (editId) {
        await apiJson(`/api/listings/${editId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        router.push(`/listing/${editId}`);
      } else {
        const { listing } = await apiJson<{ listing: Listing }>('/api/listings', { method: 'POST', body: JSON.stringify(payload) });
        router.push(`/listing/${listing.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save listing');
    } finally {
      setBusy(false);
    }
  }

  if (signedIn === false) {
    return (
      <div className="panel narrow">
        <h2>Post a swap</h2>
        <p>Sign in first — Google, an email link, or your wallet.</p>
        <button className="btn btn-gold" onClick={() => router.push('/signin')}>Sign in</button>
      </div>
    );
  }

  return (
    <div className="panel narrow">
      <h2>{editId ? 'Edit listing' : 'Post a swap'}</h2>
      <label className="field">
        <span>I am…</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="offer">Offering something</option>
          <option value="need">Seeking something</option>
        </select>
      </label>
      <label className="field">
        <span>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Groovy logo for your lucid-dreaming blog" />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is it, what does it include, and what trades would delight you?" />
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
        <span>Tags (comma separated)</span>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="logo, psychedelic, blog" />
      </label>
      <label className="field">
        <span>Image</span>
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
          <span>Fee (USD, paid in USDC)</span>
          <input type="number" min="0" step="0.01" value={feeUsd} onChange={(e) => setFeeUsd(e.target.value)} placeholder="Leave blank to negotiate" />
        </label>
      )}
      {myNfts.length > 0 && kind === 'offer' && (
        <label className="field">
          <span>Attach an NFT you hold (optional)</span>
          <select value={nftAssetId} onChange={(e) => setNftAssetId(e.target.value)}>
            <option value="">No NFT attached</option>
            {myNfts.map((n) => (
              <option key={n.id} value={n.id}>{n.name} (#{n.token_id}) — {n.status === 'escrowed' ? 'held by the Hut' : 'wallet-verified'}</option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span>Location</span>
        <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, or leave blank" />
      </label>
      <label className="field checkbox">
        <input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />
        <span>Remote / shipped trades welcome</span>
      </label>
      {editId && (
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="closed">Closed</option>
          </select>
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-gold" onClick={submit} disabled={busy}>{busy ? 'Saving…' : editId ? 'Save changes' : 'Post to the Hut'}</button>
    </div>
  );
}
