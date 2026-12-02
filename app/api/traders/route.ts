import { supabaseServer } from '@/lib/supabase';
import { json } from '@/lib/api';

/** Public trader directory: search by handle, name, Basename, skill or want. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().toLowerCase();
  const db = supabaseServer();
  const { data: profiles } = await db
    .from('barter_profiles')
    .select('id,handle,display_name,headline,avatar_url,cover_url,location,skills,wants,reputation,trades_completed,wallet_address,basename,basename_verified')
    .order('trades_completed', { ascending: false })
    .limit(100);
  const all = profiles ?? [];
  const filtered = q
    ? all.filter((p: any) =>
        [p.handle, p.display_name, p.basename ?? '', p.location, ...(p.skills ?? []), ...(p.wants ?? [])]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
    : all;

  const ids = filtered.map((p: any) => p.id);
  const [{ data: follows }, { data: listings }] = await Promise.all([
    ids.length ? db.from('barter_follows').select('following_id').in('following_id', ids) : Promise.resolve({ data: [] }),
    ids.length ? db.from('barter_listings').select('owner_id').eq('status', 'active').in('owner_id', ids) : Promise.resolve({ data: [] }),
  ]);
  const followerCounts = new Map<string, number>();
  for (const f of follows ?? []) followerCounts.set(f.following_id, (followerCounts.get(f.following_id) ?? 0) + 1);
  const listingCounts = new Map<string, number>();
  for (const l of listings ?? []) listingCounts.set(l.owner_id, (listingCounts.get(l.owner_id) ?? 0) + 1);

  return json({
    traders: filtered.map((p: any) => ({
      ...p,
      follower_count: followerCounts.get(p.id) ?? 0,
      listing_count: listingCounts.get(p.id) ?? 0,
    })),
  });
}
