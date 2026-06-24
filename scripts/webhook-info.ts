import { readFileSync } from "node:fs";
const f = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const token = f.match(/^TELEGRAM_BOT_TOKEN=(.+)$/m)?.[1]?.trim() ?? "";
const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
const d: any = await res.json();
console.log(JSON.stringify(d.result, null, 2));
