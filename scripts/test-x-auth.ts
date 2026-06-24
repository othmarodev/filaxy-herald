// Verifies the X OAuth 1.0a credentials WITHOUT posting anything.
//   npx tsx scripts/test-x-auth.ts

import { readFileSync } from "node:fs";
import { TwitterApi } from "twitter-api-v2";

function loadEnv(path: string | URL): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

const env = loadEnv(new URL("../.env.local", import.meta.url));

const client = new TwitterApi({
  appKey: env.X_API_KEY!,
  appSecret: env.X_API_SECRET!,
  accessToken: env.X_ACCESS_TOKEN!,
  accessSecret: env.X_ACCESS_SECRET!,
});

console.log("\nVerificando credenciales de X (sin postear)...\n");
try {
  const me = await client.v2.me();
  console.log(`✓ Conectado como @${me.data.username} (${me.data.name})`);
  console.log("  Las 4 llaves funcionan. Listo para postear.");
} catch (err: any) {
  console.error("✗ Error de auth:", err?.data ? JSON.stringify(err.data) : err.message);
  process.exit(1);
}
