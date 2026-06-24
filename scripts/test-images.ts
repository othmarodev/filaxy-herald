// Generates sample images so we can SEE both strategies:
//   A) a branded ship card
//   B) a real screenshot of a live project
//   npx tsx scripts/test-images.ts

import { mkdirSync, writeFileSync } from "node:fs";
import { cardHtml } from "../lib/card";
import { htmlToPng, screenshotUrl } from "../lib/render";

const outDir = new URL("../out/", import.meta.url);
mkdirSync(outDir, { recursive: true });

// A — ship card from a sample release event
console.log("Generando ship card (A)...");
const card = await htmlToPng(
  cardHtml({
    repo: "profile-counter",
    badge: "Release v1.2.0",
    title: "Self-hosted GitHub profile view counter. No tracking, runs on your own infra.",
    handle: "@Othmaro_dev",
  }),
);
writeFileSync(new URL("card.png", outDir), card);
console.log("  ✓ out/card.png");

// B — real screenshot of a live project
console.log("Generando screenshot del sitio (B)...");
try {
  const shot = await screenshotUrl("https://counter.othmaro.dev");
  writeFileSync(new URL("screenshot.png", outDir), shot);
  console.log("  ✓ out/screenshot.png");
} catch (err: any) {
  console.error("  ✗ screenshot falló:", err.message);
}
