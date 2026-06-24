import { readFileSync } from "node:fs";
const f = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const token = f.match(/^TELEGRAM_BOT_TOKEN=(.+)$/m)?.[1]?.trim() ?? "";
const url = "https://repo-to-x.vercel.app/api/telegram-webhook";
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ url, allowed_updates: ["callback_query", "message"] }),
});
const d: any = await res.json();
console.log(d.ok ? `✓ Webhook escuchando botones + comandos → ${url}` : `✗ ${d.description}`);
