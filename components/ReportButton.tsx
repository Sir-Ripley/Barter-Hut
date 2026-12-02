'use client';

import { useState } from 'react';
import { apiJson } from '@/lib/client';

export default function ReportButton({ listingId }: { listingId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  if (sent) return <p className="form-ok">Report sent — the Hut keeper will take a look.</p>;
  if (!open) {
    return (
      <button className="btn btn-ghost btn-small" onClick={() => setOpen(true)}>
        Report this listing
      </button>
    );
  }
  return (
    <div>
      <label className="field">
        <span>What looks wrong?</span>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button
        className="btn btn-gold btn-small"
        onClick={async () => {
          try {
            await apiJson('/api/reports', { method: 'POST', body: JSON.stringify({ listing_id: listingId, reason }) });
            setSent(true);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Report failed');
          }
        }}
      >
        Send report
      </button>
    </div>
  );
}
