// Telegram webhook: fires when you tap ✅/❌ on a pending post.
// ✅ → publish to X (text + ship card). ❌ → discard. Always-on, so you approve anytime.
// Self-contained (no relative imports) to avoid Vercel Node ESM resolution issues.

import { TwitterApi } from "twitter-api-v2";

interface Pending {
  text: string;
  cardB64: string;
  mime?: string; // "image/png" (card) or "image/jpeg" (your screenshot)
  themeId?: string; // card palette id, recorded to history on publish
  emoji?: string; // card emoji, recorded to history on publish
}

// History keys + sizes — kept in sync with lib/history.ts (this file is
// intentionally self-contained, so the literals are duplicated here).
const HIST_TEXTS = "hist:texts";
const HIST_PALETTES = "hist:palettes";
const HIST_EMOJIS = "hist:emojis";
const KEEP_TEXTS = 10;
const KEEP_PALETTES = 6;
const KEEP_EMOJIS = 12;

function emojisIn(s: string): string[] {
  return s.match(/\p{Extended_Pictographic}/gu) ?? [];
}

async function pushHist(key: string, value: string, keep: number) {
  await redis(["LPUSH", key, value]);
  await redis(["LTRIM", key, 0, keep - 1]);
}

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL!;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN!;

async function redis(args: (string | number)[]): Promise<any> {
  const res = await fetch(REDIS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${REDIS_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(args),
  });
  const data: any = await res.json();
  if (data.error) throw new Error("Redis: " + data.error);
  return data.result;
}

async function tg(token: string, method: string, body: unknown) {
  await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function removeButtons(token: string, chatId: any, messageId: any, caption: string) {
  if (!chatId || !messageId) return;
  await tg(token, "editMessageCaption", { chat_id: chatId, message_id: messageId, caption });
}

const BASE = process.env.SELF_BASE_URL ?? "https://repo-to-x.vercel.app";

export default async function handler(req: any, res: any) {
  const update = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body ?? {};
  const token = process.env.TELEGRAM_BOT_TOKEN!;

  // --- Vía B: /announce <project>: <what you shipped>  (text OR photo+caption) ---
  const msg = update.message;
  if (msg) {
    const command = (msg.text ?? msg.caption ?? "").trim();

    if (command.startsWith("/announce")) {
      const rest = command.slice("/announce".length).trim();
      if (!rest) {
        await tg(token, "sendMessage", {
          chat_id: msg.chat.id,
          text: "Uso: /announce proyecto: qué shippeaste\n(opcional: adjuntá una captura)\nEj: /announce filaxy-finance: nuevo dashboard en vivo",
        });
        return res.status(200).json({ ok: true });
      }
      const ci = rest.indexOf(":");
      const project = (ci >= 0 ? rest.slice(0, ci).trim() : rest.split(/\s+/)[0]) ?? rest;
      const description = ci >= 0 ? rest.slice(ci + 1).trim() : rest.slice(project.length).trim();

      // If a photo is attached, grab the largest size's file_id → real screenshot.
      const photoFileId = Array.isArray(msg.photo) && msg.photo.length
        ? msg.photo[msg.photo.length - 1].file_id
        : undefined;

      await tg(token, "sendMessage", {
        chat_id: msg.chat.id,
        text: photoFileId ? "⏳ Generando tu post con tu captura…" : "⏳ Generando tu post…",
      });
      await fetch(`${BASE}/api/announce`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-secret": process.env.INTERNAL_SECRET ?? "" },
        body: JSON.stringify({ project, description, photoFileId }),
      }).catch(() => {});
      return res.status(200).json({ ok: true });
    }

    if (command.startsWith("/start") || command.startsWith("/help")) {
      await tg(token, "sendMessage", {
        chat_id: msg.chat.id,
        text: "repo-to-x 🤖\n\nPosteo automático de tus repos públicos + comando manual:\n/announce proyecto: qué shippeaste\n(podés adjuntar una captura del producto)",
      });
    }
    return res.status(200).json({ ok: true });
  }

  const cq = update.callback_query;
  if (!cq) return res.status(200).json({ ok: true });
  // callback_data is "a:<key>" / "d:<key>". The key itself contains ":" (e.g. "pending:abc"),
  // so split on the FIRST colon only — splitting on every colon breaks the key lookup.
  const data = String(cq.data ?? "");
  const sep = data.indexOf(":");
  const action = sep >= 0 ? data.slice(0, sep) : data;
  const key = sep >= 0 ? data.slice(sep + 1) : "";

  await tg(token, "answerCallbackQuery", {
    callback_query_id: cq.id,
    text: action === "a" ? "Posteando en X…" : "Descartado",
  });

  const chatId = cq.message?.chat?.id;
  const messageId = cq.message?.message_id;

  if (action === "d") {
    if (key) await redis(["DEL", key]);
    await removeButtons(token, chatId, messageId, "❌ Descartado");
    return res.status(200).json({ ok: true });
  }

  if (action !== "a" || !key) return res.status(200).json({ ok: true });

  const raw = await redis(["GET", key]);
  const pending: Pending | null = raw ? JSON.parse(raw) : null;
  if (!pending) {
    await removeButtons(token, chatId, messageId, "⚠️ Expiró (ya no estaba en memoria)");
    return res.status(200).json({ ok: true });
  }

  const x = new TwitterApi({
    appKey: process.env.X_API_KEY!,
    appSecret: process.env.X_API_SECRET!,
    accessToken: process.env.X_ACCESS_TOKEN!,
    accessSecret: process.env.X_ACCESS_SECRET!,
  });

  try {
    let media: { media_ids: [string] } | undefined;
    if (pending.cardB64) {
      const buf = Buffer.from(pending.cardB64, "base64");
      const id = await x.v1.uploadMedia(buf, { mimeType: pending.mime ?? "image/png" });
      media = { media_ids: [id] };
    }
    const tweet = await x.v2.tweet({ text: pending.text, ...(media ? { media } : {}) });
    const url = `https://x.com/Othmaro_dev/status/${tweet.data.id}`;
    await redis(["DEL", key]);
    // Record to history so the next post/card never repeats this one's text/palette/emojis.
    try {
      await pushHist(HIST_TEXTS, pending.text, KEEP_TEXTS);
      if (pending.themeId) await pushHist(HIST_PALETTES, pending.themeId, KEEP_PALETTES);
      const emojis = new Set([...(pending.emoji ? [pending.emoji] : []), ...emojisIn(pending.text)]);
      for (const e of emojis) await pushHist(HIST_EMOJIS, e, KEEP_EMOJIS);
    } catch (e) {
      console.error("[webhook] history update failed:", e);
    }
    await removeButtons(token, chatId, messageId, `✅ Publicado: ${url}`);
  } catch (err: any) {
    const detail = err?.data ? JSON.stringify(err.data) : err.message;
    await removeButtons(token, chatId, messageId, `⚠️ X rechazó: ${detail}`.slice(0, 900));
  }

  return res.status(200).json({ ok: true });
}
