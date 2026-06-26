// Visual variety for ship cards: a pool of palettes + a picker that alternates
// dark/light by day, varies the palette per repo, never repeats a recently-used
// one, and rotates an emoji. Keeps cards from ever looking the same twice.
//
// Edge-compatible (pure, no I/O). The caller supplies recent history (from Redis)
// so this module stays deterministic and testable.

export interface Palette {
  id: string;
  from: string; // accent gradient start (hex)
  to: string; // accent gradient end (hex)
}

// 10 premium accent pairs. The background comes from the dark/light mode;
// the palette drives every accent (dot, badge, repo-title gradient, bar).
export const PALETTES: Palette[] = [
  { id: "violet-sky", from: "#8b5cf6", to: "#38bdf8" },
  { id: "emerald-teal", from: "#10b981", to: "#2dd4bf" },
  { id: "amber-rose", from: "#f59e0b", to: "#fb7185" },
  { id: "fuchsia-indigo", from: "#d946ef", to: "#6366f1" },
  { id: "cyan-blue", from: "#22d3ee", to: "#3b82f6" },
  { id: "orange-pink", from: "#fb923c", to: "#ec4899" },
  { id: "lime-emerald", from: "#84cc16", to: "#10b981" },
  { id: "rose-purple", from: "#f43f5e", to: "#a855f7" },
  { id: "sky-indigo", from: "#0ea5e9", to: "#818cf8" },
  { id: "gold-amber", from: "#eab308", to: "#f97316" },
];

// Emoji pool, biased a bit by event kind but always rotating.
const EMOJI_BY_KIND: Record<string, string[]> = {
  "new-repo": ["🚀", "🌱", "🎉", "📦", "✨"],
  release: ["🏷️", "🎯", "📈", "🔖", "🚢"],
  push: ["⚡", "🛠️", "🔧", "🧩", "💪"],
};
const EMOJI_GENERIC = ["🚀", "✨", "⚡", "🔥", "🎯", "🛠️", "📦", "🧩", "🌟", "💡", "🎉", "🙌", "🧠", "📈"];

export interface CardTheme {
  id: string; // palette id (for history)
  dark: boolean;
  bg: string;
  ink: string;
  muted: string;
  bip: string; // "BUILD IN PUBLIC" label color
  accentFrom: string;
  accentTo: string;
  badgeText: string;
  badgeBg: string;
  badgeBorder: string;
  repoFrom: string; // repo-title gradient
  repoTo: string;
  emoji: string;
}

function hexToRgba(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Whole days since the Unix epoch, UTC. Parity drives dark/light alternation.
export function dayIndexUTC(now = new Date()): number {
  return Math.floor(now.getTime() / 86_400_000);
}

function buildTheme(pal: Palette, dark: boolean, emoji: string): CardTheme {
  if (dark) {
    return {
      id: pal.id,
      dark: true,
      bg: "linear-gradient(135deg, #0a0e1c 0%, #121a33 100%)",
      ink: "#f2f6ff",
      muted: "#9aa7bd",
      bip: hexToRgba(pal.from, 0.85),
      accentFrom: pal.from,
      accentTo: pal.to,
      badgeText: "#eaf0ff",
      badgeBg: hexToRgba(pal.from, 0.16),
      badgeBorder: hexToRgba(pal.from, 0.55),
      repoFrom: "#ffffff",
      repoTo: pal.to,
      emoji,
    };
  }
  return {
    id: pal.id,
    dark: false,
    bg: "linear-gradient(135deg, #f7f9fc 0%, #eaf0fb 100%)",
    ink: "#0d1424",
    muted: "#5b6678",
    bip: hexToRgba(pal.from, 0.9),
    accentFrom: pal.from,
    accentTo: pal.to,
    badgeText: "#1a1040",
    badgeBg: hexToRgba(pal.from, 0.14),
    badgeBorder: hexToRgba(pal.from, 0.5),
    repoFrom: "#0d1424",
    repoTo: pal.from,
    emoji,
  };
}

/**
 * Pick a card theme.
 * - dark/light alternates by calendar day (one day dark, next day light).
 * - palette varies per repo and skips any in `exclude` (recent history + this run).
 * - emoji rotates, skipping any in `excludeEmojis`.
 */
export function pickCardTheme(opts: {
  repo: string;
  kind?: string;
  dayIndex?: number;
  exclude?: string[]; // palette ids to avoid
  excludeEmojis?: string[];
}): CardTheme {
  const dayIndex = opts.dayIndex ?? dayIndexUTC();
  const dark = dayIndex % 2 === 0;

  const exclude = new Set(opts.exclude ?? []);
  const available = PALETTES.filter((p) => !exclude.has(p.id));
  const pool = available.length ? available : PALETTES; // if we've excluded them all, reset
  const palIdx = (hashStr(opts.repo) + dayIndex) % pool.length;
  const pal = pool[palIdx]!;

  const kindList = (opts.kind && EMOJI_BY_KIND[opts.kind]) || EMOJI_GENERIC;
  const exEmoji = new Set(opts.excludeEmojis ?? []);
  const emojiPool = kindList.filter((e) => !exEmoji.has(e));
  const emojiSrc = emojiPool.length ? emojiPool : kindList;
  const emoji = emojiSrc[hashStr(opts.repo + ":" + dayIndex) % emojiSrc.length]!;

  return buildTheme(pal, dark, emoji);
}
