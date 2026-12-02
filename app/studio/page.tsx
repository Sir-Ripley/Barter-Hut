'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiJson } from '@/lib/client';
import { STUDIO_MODES } from '@/lib/studio-modes';
import type { Listing, Profile } from '@/lib/types';

export default function StudioPage() {
  const [me, setMe] = useState<Profile | null>(null);
  const [mode, setMode] = useState('poem');
  const [idea, setIdea] = useState('');
  const [output, setOutput] = useState('');
  const [listing, setListing] = useState<Listing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiJson<{ profile: Profile | null }>('/api/auth/me').then(({ profile }) => setMe(profile)).catch(() => setMe(null));
  }, []);

  async function create(saveAsListing: boolean) {
    setBusy(true);
    setError('');
    setListing(null);
    try {
      const data = await apiJson<{ output: string; listing: Listing | null }>('/api/ai/create', {
        method: 'POST',
        body: JSON.stringify({ mode, idea, save_as_listing: saveAsListing }),
      });
      setOutput(data.output);
      setListing(data.listing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Creation failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel narrow">
      <h1>🎨 AI co-creation studio</h1>
      <p>
        No skill to swap yet? Co-create one. Gemini helps you craft a poem, lyrics, a brand brief, or a
        story seed — then offer it at the fire. That is the Hut&apos;s “dollar for a trade” door: make
        something real, then trade it.
      </p>
      {!me ? (
        <>
          <p>Sign in to use the studio.</p>
          <Link href="/signin" className="btn btn-gold">Sign in</Link>
        </>
      ) : (
        <>
          <label className="field">
            <span>Create a…</span>
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              {Object.entries(STUDIO_MODES).map(([key, spec]) => (
                <option key={key} value={key}>{spec.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Your idea</span>
            <textarea rows={4} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="e.g. a lucid-dreaming blog called Moonmoth, dreamy and a little eerie" />
          </label>
          {error && <p className="form-error">{error}</p>}
          <div className="button-row">
            <button className="btn btn-gold" onClick={() => create(false)} disabled={busy || !idea.trim()}>
              {busy ? 'Creating…' : 'Create'}
            </button>
            <button className="btn btn-teal" onClick={() => create(true)} disabled={busy || !idea.trim()}>
              Create &amp; post as a listing
            </button>
          </div>
          {output && <div className="studio-output">{output}</div>}
          {listing && (
            <p className="form-ok">
              Posted: <Link href={`/listing/${listing.id}`}>{listing.title}</Link> — edit it any time from your dashboard.
            </p>
          )}
          <p className="panel-note">Creations so far: {me.ai_creations_used}. Premium creations (longer, richer) arrive with featured payments.</p>
        </>
      )}
    </div>
  );
}
