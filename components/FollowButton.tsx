'use client';

import { useEffect, useState } from 'react';
import { apiJson } from '@/lib/client';

/** Follow/unfollow a trader. Renders nothing for your own page. */
export default function FollowButton({ profileId, meId }: { profileId: string; meId?: string | null }) {
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [myId, setMyId] = useState<string | null>(meId ?? null);

  useEffect(() => {
    if (meId !== undefined) {
      setMyId(meId);
      return;
    }
    apiJson<{ profile: { id: string } | null }>('/api/auth/me')
      .then(({ profile }) => setMyId(profile?.id ?? null))
      .catch(() => setMyId(null));
  }, [meId]);

  useEffect(() => {
    if (!myId || myId === profileId) return;
    apiJson<{ following: string[] }>('/api/follows')
      .then(({ following }) => setFollowing(following.includes(profileId)))
      .catch(() => setFollowing(false));
  }, [myId, profileId]);

  if (!myId || myId === profileId || following === null) return null;

  async function toggle() {
    setBusy(true);
    try {
      if (following) {
        await apiJson('/api/follows', { method: 'DELETE', body: JSON.stringify({ profile_id: profileId }) });
        setFollowing(false);
      } else {
        await apiJson('/api/follows', { method: 'POST', body: JSON.stringify({ profile_id: profileId }) });
        setFollowing(true);
      }
    } catch {
      /* keep prior state */
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className={following ? 'btn btn-ghost btn-small' : 'btn btn-teal btn-small'} onClick={toggle} disabled={busy}>
      {following ? 'Following ✓' : 'Follow'}
    </button>
  );
}
