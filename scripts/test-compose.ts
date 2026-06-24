// Generates a real build-in-public post from sample events via the Anthropic API.
// Verifies the ANTHROPIC_API_KEY and shows the actual voice.
//   npx tsx scripts/test-compose.ts

import { readFileSync } from "node:fs";
import { composePost, type DayEvent } from "../lib/compose";

function loadEnv(path: string | URL): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

const env = loadEnv(new URL("../.env.local", import.meta.url));
const apiKey = env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error("✗ Missing ANTHROPIC_API_KEY in .env.local");
  process.exit(1);
}

const events: DayEvent[] = [
  {
    kind: "release",
    repo: "othmarodev/profile-counter",
    summary: "Released v1.2.0 — Faster counts, cleaner dark landing",
    url: "https://github.com/othmarodev/profile-counter",
  },
  {
    kind: "push",
    repo: "othmarodev/morph-hero",
    summary: "Added a WebGL fallback so the shader doesn't break on older Safari",
    url: "https://github.com/othmarodev/morph-hero",
  },
];

console.log("\nGenerando post real desde la API de Claude...\n");
try {
  const post = await composePost(events, { apiKey, lang: "en" });
  console.log("─".repeat(60));
  console.log(post);
  console.log("─".repeat(60));
} catch (err: any) {
  console.error("✗ Error:", err.message);
  process.exit(1);
}
