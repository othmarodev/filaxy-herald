// The REAL flow: generate post + card → Telegram for approval → only on ✅ post to X.
//   npx tsx scripts/post-with-approval.ts

import { readFileSync } from "node:fs";
import { TwitterApi } from "twitter-api-v2";
import { cardHtml } from "../lib/card";
import { htmlToPng } from "../lib/render";
import { sendForApproval, waitForDecision, notify } from "../lib/telegram";

function loadEnv(path: string | URL): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

const env = loadEnv(new URL("../.env.local", import.meta.url));
const tgToken = env.TELEGRAM_BOT_TOKEN!;
const chatId = env.TELEGRAM_CHAT_ID!;

// --- the post to review ---
const text = `Built a self-hosted GitHub profile view counter — no tracking, no third parties, just your own counter on your own infra. Open source (MIT).

That little "profile views" badge, without handing your data to anyone 👇
github.com/othmarodev/profile-counter`;

console.log("1. Generando ship card…");
const png = await htmlToPng(
  cardHtml({
    repo: "profile-counter",
    badge: "Open Source",
    title: "Self-hosted GitHub profile view counter. No tracking, runs on your own infra.",
    handle: "@Othmaro_dev",
  }),
);

console.log("2. Enviando a Telegram para tu aprobación…");
await sendForApproval(tgToken, chatId, png, text);

console.log("3. Esperando tu decisión en Telegram (✅ / ❌)…");
const decision = await waitForDecision(tgToken, chatId, 300);

if (decision === "discard") {
  console.log("   ❌ Descartado. No se publicó nada.");
  process.exit(0);
}
if (decision === "timeout") {
  console.log("   ⏰ No respondiste en 5 min. Cancelado.");
  process.exit(0);
}

console.log("4. ✅ Aprobado. Publicando en X…");
const x = new TwitterApi({
  appKey: env.X_API_KEY!,
  appSecret: env.X_API_SECRET!,
  accessToken: env.X_ACCESS_TOKEN!,
  accessSecret: env.X_ACCESS_SECRET!,
});

try {
  const mediaId = await x.v1.uploadMedia(png, { mimeType: "image/png" });
  const res = await x.v2.tweet({ text, media: { media_ids: [mediaId] } });
  const url = `https://x.com/Othmaro_dev/status/${res.data.id}`;
  console.log(`   ✓ POSTEADO! ${url}`);
  await notify(tgToken, chatId, `✅ Publicado en X:\n${url}`);
} catch (err: any) {
  const detail = err?.data ? JSON.stringify(err.data) : err.message;
  console.error(`   ✗ X rechazó: ${detail}`);
  await notify(tgToken, chatId, "⚠️ X rechazó el post (probablemente falta saldo de créditos).");
  process.exit(1);
}
