import { supabaseServer } from '@/lib/supabase';
import { requireProfile } from '@/lib/auth';
import { geminiConfigured, geminiGenerate, STUDIO_MODES } from '@/lib/gemini';
import { json, fail, readJson, str } from '@/lib/api';

export async function POST(req: Request) {
  let profile;
  try {
    profile = await requireProfile(req);
  } catch (e) {
    return e as Response;
  }
  if (!geminiConfigured()) {
    return fail('The AI studio is not lit yet — GEMINI_API_KEY is not set on the server. The Hut Catalyst matching still works without it.', 503);
  }
  const body = await readJson(req);
  const mode = str(body.mode, 30);
  const idea = str(body.idea, 1000);
  const spec = STUDIO_MODES[mode];
  if (!spec || !idea) return fail('Pick a creation type and describe your idea');

  let output: string;
  try {
    output = await geminiGenerate(spec.prompt(idea), spec.system);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Gemini request failed', 502);
  }

  const db = supabaseServer();
  const { data: creation } = await db
    .from('barter_ai_creations')
    .insert({ profile_id: profile.id, mode, prompt: idea, output })
    .select('*')
    .single();
  await db.from('barter_profiles').update({ ai_creations_used: (profile.ai_creations_used ?? 0) + 1 }).eq('id', profile.id);

  let listing = null;
  if (body.save_as_listing === true) {
    const title = str(body.title, 140) || `${spec.label}: ${idea.slice(0, 60)}`;
    const { data } = await db
      .from('barter_listings')
      .insert({
        owner_id: profile.id,
        kind: 'offer',
        title,
        description: output.slice(0, 3900),
        category: mode === 'logo-brief' ? 'Art & Design' : mode === 'lyrics' || mode === 'song-idea' ? 'Music & Audio' : 'Writing & Poetry',
        tags: ['ai-crafted', mode],
        trade_mode: 'either',
        remote: true,
      })
      .select('*')
      .single();
    listing = data;
  }

  return json({ creation, output, listing });
}
