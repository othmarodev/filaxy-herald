// The brain: turns the day's GitHub events into a build-in-public post.
// Edge-compatible (calls the Anthropic API via fetch, no SDK).

export interface DayEvent {
  kind: string; // "release" | "new-repo" | "push"
  repo: string; // owner/name
  summary: string; // human headline from classify.ts
  url?: string; // link to the repo / release
}

export interface ComposeOptions {
  apiKey: string;
  model?: string;
  lang?: "en" | "es";
}

const SYSTEM = `You write build-in-public posts for X (Twitter) for an indie developer.

Voice:
- First person, conversational, like a real person — not a changelog, not a corporate brand.
- Lead with the interesting part (what changed, why it matters, a number), never "I pushed N commits".
- Specific and concrete. Show the work or the reason behind it.
- Confident but human. Zero buzzwords, zero hype, zero hashtags spam (0-1 hashtag max).
- At most one emoji, and only if it earns its place.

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

export function buildUserPrompt(events: DayEvent[], lang: "en" | "es"): string {
  const lines = events.map(
    (e) => `- [${e.kind}] ${e.repo}: ${e.summary}${e.url ? ` (${e.url})` : ""}`,
  );
  return [
    `Language: ${lang === "es" ? "Spanish (casual, natural)" : "English"}.`,
    `Today's GitHub activity:`,
    lines.join("\n"),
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
  return callClaude(opts.apiKey, opts.model ?? "claude-sonnet-4-6", buildUserPrompt(events, lang));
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
