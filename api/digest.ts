// Daily cron (Vercel): read today's public GitHub activity → compose → ship card
// → send to Telegram for approval. Posting to X happens in telegram-webhook on ✅.

import { fetchRecentActivity } from "../lib/github";
import { composePost } from "../lib/compose";
import { screenContent } from "../lib/safety";
import { renderCardPng } from "../lib/card-og";
import { setJSON } from "../lib/redis";
import { sendForApprovalKeyed, notify } from "../lib/telegram";
import { parseAllowlist } from "../lib/security";

export const config = { runtime: "edge" };

export default async function handler(req: Request): Promise<Response> {
  // Protect against random hits: Vercel Cron sends the CRON_SECRET.
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return json({ error: "unauthorized" }, 401);
  }

  const user = process.env.GITHUB_USER ?? "othmarodev";
  const allowlist = parseAllowlist(process.env.ALLOWLIST);
  const tgToken = process.env.TELEGRAM_BOT_TOKEN!;
  const chatId = process.env.TELEGRAM_CHAT_ID!;
  const windowMs = (Number(process.env.WINDOW_HOURS) || 24) * 60 * 60 * 1000;

  const events = await fetchRecentActivity(user, windowMs, allowlist);
  if (events.length === 0) {
    return json({ posted: false, reason: "no post-worthy activity today" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY!;

  // Group by repo → one separate suggestion per repo (approve/discard each on its own).
  const byRepo = new Map<string, typeof events>();
  for (const e of events) {
    const arr = byRepo.get(e.repo) ?? [];
    arr.push(e);
    byRepo.set(e.repo, arr);
  }

  let queued = 0;
  for (const [repo, repoEvents] of byRepo) {
    const primary = repoEvents.sort(rank)[0]!;
    const shortRepo = repo.split("/")[1] ?? repo;

    // Compose this repo's post, then ALWAYS append its full repo link.
    const body = await composePost(repoEvents, { apiKey, lang: "en" });
    const text = `${body}\n\n${primary.url}`;

    // SAFETY GATE per post (a commit message could leak a secret).
    const safety = await screenContent(text, apiKey);
    if (!safety.safe) {
      await notify(tgToken, chatId, `🛡️ ${repo}: post bloqueado por seguridad (${safety.reasons.join(", ")})`);
      continue;
    }

    let cardB64 = "";
    try {
      const png = await renderCardPng({
        repo: shortRepo,
        badge: badgeFor(primary.kind),
        title: primary.summary,
        handle: "@Othmaro_dev",
      });
      cardB64 = u8ToB64(png);
    } catch (err) {
      console.error(`[digest] card render failed for ${repo}:`, err);
    }

    const key = `pending:${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    await setJSON(key, { text, cardB64, mime: "image/png" }, 24 * 60 * 60);

    if (cardB64) {
      await sendForApprovalKeyed(tgToken, chatId, b64ToU8(cardB64), text, key);
    } else {
      await notify(tgToken, chatId, `${text}\n\n(sin imagen)`);
    }
    queued++;
  }

  return json({ posted: false, queued, repos: byRepo.size });
}

function rank(a: { kind: string }, b: { kind: string }): number {
  const w = (k: string) => (k === "release" ? 0 : k === "new-repo" ? 1 : 2);
  return w(a.kind) - w(b.kind);
}

function badgeFor(kind: string): string {
  return kind === "release" ? "Release" : kind === "new-repo" ? "New Repo" : "Shipped";
}

function u8ToB64(u8: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]!);
  return btoa(s);
}
function b64ToU8(b64: string): Uint8Array {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
