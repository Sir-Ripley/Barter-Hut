/** Gemini access for the AI studio + optional match explanations.
 *  Server-side only; the key never reaches the browser.
 *  When no key is configured the studio says so plainly — the Hut
 *  never dresses up a template as AI. */

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function geminiGenerate(prompt: string, system?: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not configured');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.9, maxOutputTokens: 1200 },
      }),
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Gemini request failed (${res.status}): ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  if (!text.trim()) throw new Error('Gemini returned an empty creation');
  return text.trim();
}

export const STUDIO_MODES: Record<string, { label: string; system: string; prompt: (idea: string) => string }> = {
  poem: {
    label: 'Poem',
    system: 'You are the Barter-Hut muse: warm, vivid, a little psychedelic, never cheesy. Write original work the trader can offer in a swap.',
    prompt: (idea) => `Write a short original poem (12-20 lines) about: ${idea}. Give it a title.`,
  },
  'logo-brief': {
    label: 'Logo & brand brief',
    system: 'You are a brand designer at a creative barter market. Produce briefs a designer (or an image model) can execute.',
    prompt: (idea) => `Create a logo and mini brand brief for: ${idea}. Include: concept, 3 visual directions, color palette (hex), typography mood, and an image-generation prompt for the strongest direction.`,
  },
  lyrics: {
    label: 'Song lyrics',
    system: 'You are a songwriter-collaborator. Write singable, original lyrics with a clear hook.',
    prompt: (idea) => `Write original song lyrics (verse, chorus, verse, chorus, bridge) about: ${idea}. Mark the sections.`,
  },
  'song-idea': {
    label: 'Song concept',
    system: 'You are a music producer sketching tradeable song concepts.',
    prompt: (idea) => `Sketch a song concept for: ${idea}. Include genre, tempo, key, chord progression, instrumentation, and a 4-line hook.`,
  },
  'trade-pitch': {
    label: 'Trade pitch',
    system: 'You help traders write warm, honest pitches for a barter marketplace. No hype, no pressure.',
    prompt: (idea) => `Write a short marketplace pitch (under 120 words) for this offering: ${idea}. Say what it is, who it delights, and what kinds of trades would be welcome.`,
  },
  'story-seed': {
    label: 'Story seed',
    system: 'You are a storyteller around a digital campfire. Write openings that beg to be continued.',
    prompt: (idea) => `Write a story opening (250-350 words) seeded by: ${idea}. End on a hook.`,
  },
};
