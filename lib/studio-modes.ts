/** Studio mode labels — safe for the browser. Prompt text lives server-side in lib/gemini.ts. */
export const STUDIO_MODES: Record<string, { label: string }> = {
  poem: { label: 'Poem' },
  'logo-brief': { label: 'Logo & brand brief' },
  lyrics: { label: 'Song lyrics' },
  'song-idea': { label: 'Song concept' },
  'trade-pitch': { label: 'Trade pitch' },
  'story-seed': { label: 'Story seed' },
};
