// Shared Redis keys + sizes for post/visual history (anti-repetition).
// NOTE: api/telegram-webhook.ts is intentionally self-contained (no relative
// imports, to dodge Vercel Node ESM resolution issues) — it duplicates these
// literal key strings. Keep them in sync if you ever change them here.

export const HIST_TEXTS = "hist:texts"; // last N published post texts
export const HIST_PALETTES = "hist:palettes"; // last N card palette ids
export const HIST_EMOJIS = "hist:emojis"; // last N emojis used in posts/cards

export const KEEP_TEXTS = 10;
export const KEEP_PALETTES = 6;
export const KEEP_EMOJIS = 12;

// Pull the emojis out of a string (so we can avoid reusing them next time).
export function extractEmojis(s: string): string[] {
  return s.match(/\p{Extended_Pictographic}/gu) ?? [];
}
