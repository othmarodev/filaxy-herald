// Sends a test message to confirm the Telegram channel works.
// Reads creds from .env.local so no secret ever touches the command line.
//   npx tsx scripts/test-telegram.ts

import { readFileSync } from "node:fs";

function loadEnv(path: string | URL): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

const env = loadEnv(new URL("../.env.local", import.meta.url));
const token = env.TELEGRAM_BOT_TOKEN;
const chatId = env.TELEGRAM_CHAT_ID;

if (!token || !chatId) {
  console.error("✗ Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in .env.local");
  process.exit(1);
}

const text = [
  "✅ *repo-to-x* conectado a tu Telegram.",
  "",
  "Acá es donde te va a llegar cada post antes de publicarse en X,",
  "para que aprobés con un toque. Si ves esto, el canal funciona. 🚀",
].join("\n");

const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown" }),
});

const data: any = await res.json();
if (data.ok) {
  console.log("✓ Mensaje enviado a tu Telegram. Revisá el chat con tu bot.");
} else {
  console.error("✗ Telegram error:", data.description ?? JSON.stringify(data));
  process.exit(1);
}
