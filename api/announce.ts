// Vía B — manual announcement for ANY project (incl. private products).
// Called by the Telegram webhook when you send "/announce <project>: <what you shipped>".
// Content comes from your description, never from code → nothing internal can leak.
// Still runs the safety gate + your Telegram approval before anything reaches X.

import { composeAnnouncement } from "../lib/compose";
import { screenContent } from "../lib/safety";
import { renderCardPng } from "../lib/card-og";
import { setJSON, getHistory } from "../lib/redis";
import { sendForApprovalKeyed, notify } from "../lib/telegram";
import { pickCardTheme } from "../lib/card-theme";
import { HIST_TEXTS, HIST_PALETTES, HIST_EMOJIS } from "../lib/history";

export const config = { runtime: "edge" };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  // Only our own Telegram webhook may call this.
  const internal = process.env.INTERNAL_SECRET;
  if (internal && req.headers.get("x-internal-secret") !== internal) {
    return json({ error: "unauthorized" }, 401);
  }

  const tgToken = process.env.TELEGRAM_BOT_TOKEN!;
  const chatId = process.env.TELEGRAM_CHAT_ID!;
  const apiKey = process.env.ANTHROPIC_API_KEY!;

  let body: { project?: string; description?: string; photoFileId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad json" }, 400);
  }
  const project = (body.project ?? "").trim();
  const description = (body.description ?? "").trim();
  if (!project || !description) {
    await notify(tgToken, chatId, "⚠️ Formato: /announce proyecto: qué shippeaste");
    return json({ error: "missing project or description" }, 400);
  }

  // 1. Write the post, then ALWAYS append the GitHub profile link (private repo → profile, never the repo).
  const recentPosts = await getHistory(HIST_TEXTS).catch(() => [] as string[]);
  const draft = await composeAnnouncement(project, description, { apiKey, lang: "en", recentPosts });
  const text = `${draft}\n\ngithub.com/othmarodev`;

  // 2. SAFETY GATE — block anything sensitive before it can ever reach approval.
  const safety = await screenContent(`${text}\n\n(source: ${description})`, apiKey);
  if (!safety.safe) {
    await notify(
      tgToken,
      chatId,
      `🛡️ Bloqueado por seguridad — no se generó el post.\nMotivo: ${safety.reasons.join(", ")}\n\nReformulá sin info sensible.`,
    );
    return json({ blocked: true, reasons: safety.reasons });
  }

  // 3. Image: your attached screenshot wins; otherwise fall back to the branded card.
  let cardB64 = "";
  let mime = "image/png";
  let announceTheme: ReturnType<typeof pickCardTheme> | undefined;
  const photoFileId = body.photoFileId;
  if (photoFileId) {
    try {
      cardB64 = await telegramPhotoB64(tgToken, photoFileId);
      mime = "image/jpeg"; // Telegram photos are JPEG
    } catch (err) {
      console.error("[announce] photo download failed, falling back to card:", err);
    }
  }
  if (!cardB64) {
    const cardTitle =
      (text.split("\n").find((l) => l.trim())?.trim() ?? description)
        .replace(/https?:\/\/\S+/g, "")
        .trim()
        .slice(0, 120);
    try {
      const usedPalettes = await getHistory(HIST_PALETTES).catch(() => [] as string[]);
      const usedEmojis = await getHistory(HIST_EMOJIS).catch(() => [] as string[]);
      announceTheme = pickCardTheme({
        repo: project,
        kind: "release",
        exclude: usedPalettes,
        excludeEmojis: usedEmojis,
      });
      const png = await renderCardPng(
        {
          repo: project,
          badge: "Shipped",
          title: cardTitle,
          handle: "@Othmaro_dev",
          footer: "github.com/othmarodev", // private products: profile link, never the repo
        },
        announceTheme,
      );
      cardB64 = u8ToB64(png);
    } catch (err) {
      console.error("[announce] card render failed:", err);
    }
  }

  // 4. Queue + send to Telegram for approval.
  const key = `pending:${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  await setJSON(
    key,
    { text, cardB64, mime, themeId: announceTheme?.id, emoji: announceTheme?.emoji },
    24 * 60 * 60,
  );

  if (cardB64) {
    await sendForApprovalKeyed(tgToken, chatId, b64ToU8(cardB64), text, key);
  } else {
    await notify(tgToken, chatId, `${text}\n\n(sin imagen)`);
  }

  return json({ queued: true, key });
}

// Download a Telegram photo by file_id and return it as base64.
async function telegramPhotoB64(token: string, fileId: string): Promise<string> {
  const r = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${fileId}`);
  const d: any = await r.json();
  const path = d?.result?.file_path;
  if (!path) throw new Error("getFile: no file_path");
  const img = await fetch(`https://api.telegram.org/file/bot${token}/${path}`);
  return u8ToB64(new Uint8Array(await img.arrayBuffer()));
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
