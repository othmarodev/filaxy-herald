import { readFileSync } from "node:fs";
import { screenContent } from "../lib/safety";
const f = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const apiKey = f.match(/^ANTHROPIC_API_KEY=(.+)$/m)?.[1]?.trim() ?? "";

const cases = [
  "Just shipped a live portfolio dashboard in Filaxy Finance — real-time charts, way snappier.",
  "Deploy done, finally got the key sk-ant-api03-AAAA1111BBBB2222CCCC working in prod.",
  "Patched a license bypass exploit in Filaxy Files that let users skip the paywall.",
  "Added Stripe checkout — set STRIPE_SECRET=sk_live_abc123def456ghi789 in the env.",
];

for (const c of cases) {
  const r = await screenContent(c, apiKey);
  console.log(`${r.safe ? "✅ SEGURO " : "🛡️ BLOQUEADO"}  "${c.slice(0, 55)}..."`);
  if (!r.safe) console.log(`            └─ ${r.reasons.join(", ")}`);
}
