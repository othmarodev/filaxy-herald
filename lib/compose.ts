// The brain: turns the day's GitHub events into a build-in-public post.
// Edge-compatible (calls the Anthropic API via fetch, no SDK).

export interface DayEvent {
  kind: string; // "release" | "new-repo" | "push"
  repo: string; // owner/name
  summary: string; // human headline from classify.ts
  url?: string; // link to the repo / release
  details?: string; // extra context (e.g. a new repo's description + README) for the writer
}

export interface ComposeOptions {
  apiKey: string;
  model?: string;
  lang?: "en" | "es";
  recentPosts?: string[]; // recent published posts the new one must NOT resemble
}

const SYSTEM = `You write build-in-public posts for X (Twitter) for an indie developer.

Voice:
- First person, conversational, like a real person — not a changelog, not a corporate brand.
- Lead with the interesting part (what changed, why it matters, a number), never "I pushed N commits".
- Specific and concrete. Show the work or the reason behind it.
- Confident but human. Zero buzzwords, zero hype, zero hashtags spam (0-1 hashtag max).
- Use 1-2 emojis that fit naturally and ADD personality.

VARIETY — never repeat yourself (this is a hard rule):
- Your post must be CLEARLY DIFFERENT from the recent posts listed in the prompt: a different
  opening line, different sentence structure, and a different angle. Never echo their phrasing.
- Use DIFFERENT emojis than the recent posts — do not reuse any emoji that appears in them.
- Two posts that read alike will be rejected by X as duplicate content, so make each one fresh.

TONE — ALWAYS POSITIVE (this is a hard rule):
- Every post ANNOUNCES a feature, improvement, launch, or win. Frame everything as progress and value.
- NEVER self-deprecating, never complain, never frame the author or his accounts negatively
  (no "my X is dead/a graveyard", no "I'm bad at X", no problems framed as negatives). Lead with the upside.
- Sell the value, celebrate the progress. Make people excited about what was built.

NEW PROJECT/REPO posts:
- When announcing a new repo, USE the provided repo context (description + README) to explain
  WHAT it does and WHY it exists — the problem it solves and who it helps — as an exciting launch.
- Never write a bland "new public repo: X". Tell people why they should care.

Rules:
- A single post must be under 280 characters.
- If the day has several meaningful things, write a short thread (2-4 tweets) instead of cramming.
- Do NOT put any URL or link in the post yourself — a canonical link is appended automatically afterward.
- Never invent features or numbers that aren't in the events. If unsure, stay vague but honest.
- Do NOT mention this is AI-generated or automated.

SAFETY — never include, hint at, or reference:
- Any API key, token, secret, password, or credential.
- Any security bug, vulnerability, exploit, or how to bypass something.
- Sensitive personal data, or private/internal info not meant to be public.
- Anything that could embarrass or damage the Filaxy or Othmarodev brand.
Keep it about the WIN (the feature/progress), never the internals.`;

// Renders the "do not resemble these" block from recent published posts.
function avoidBlock(recentPosts?: string[]): string[] {
  if (!recentPosts?.length) return [];
  const list = recentPosts.slice(0, 6).map((p, i) => `  ${i + 1}. ${p.replace(/\n+/g, " ").slice(0, 200)}`);
  return [
    ``,
    `RECENT POSTS — your new post must NOT resemble any of these (different opening,`,
    `different structure, different angle, different emojis):`,
    list.join("\n"),
  ];
}

export function buildUserPrompt(events: DayEvent[], lang: "en" | "es", recentPosts?: string[]): string {
  const lines = events.map((e) => {
    let s = `- [${e.kind}] ${e.repo}: ${e.summary}${e.url ? ` (${e.url})` : ""}`;
    if (e.details) s += `\n  Context (read this to explain what it is and why it exists):\n  ${e.details.replace(/\n/g, "\n  ")}`;
    return s;
  });
  return [
    `Language: ${lang === "es" ? "Spanish (casual, natural)" : "English"}.`,
    `Today's GitHub activity:`,
    lines.join("\n"),
    ...avoidBlock(recentPosts),
    ``,
    `Write the post. If it's a thread, separate tweets with a line of "---".`,
    `Return ONLY the post text, nothing else.`,
  ].join("\n");
}

// Compose an announcement post from a manually-typed feature description (Vía B).
// Used for ANY project (incl. private products) — content comes from the description,
// never from code, so nothing internal can leak.
export async function composeAnnouncement(
  project: string,
  description: string,
  opts: ComposeOptions,
): Promise<string> {
  const user = [
    `ALWAYS write the post in ENGLISH, even if my description below is in Spanish.`,
    `Project: ${project}`,
    `What I just shipped: ${description}`,
    ...avoidBlock(opts.recentPosts),
    ``,
    `Write a single build-in-public post announcing this. Keep it to the win.`,
    `This may be a PRIVATE product — do NOT include any GitHub link or repo URL,`,
    `and never reference a repository. No links at all unless I included one above.`,
    `Return ONLY the post text.`,
  ].join("\n");

  return callClaude(opts.apiKey, opts.model ?? "claude-sonnet-4-6", user);
}

export async function composePost(
  events: DayEvent[],
  opts: ComposeOptions,
): Promise<string> {
  const lang = opts.lang ?? "en";
  return callClaude(opts.apiKey, opts.model ?? "claude-sonnet-4-6", buildUserPrompt(events, lang, opts.recentPosts));
}

async function callClaude(apiKey: string, model: string, userContent: string): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 600,
      system: SYSTEM,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  }

  const data: any = await res.json();
  return (data.content?.[0]?.text ?? "").trim();
}
