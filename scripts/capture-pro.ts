// Renders scene-pro.html frame-by-frame → MP4 (white bg circuit explainer).
//   npx tsx scripts/capture-pro.ts
import { chromium } from "playwright";
import { mkdirSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const FPS = 30, SECONDS = 13;
const TOTAL = FPS * SECONDS;
const root = decodeURIComponent(new URL("../motion/", import.meta.url).pathname);
const framesDir = root + "frames_pro";

if (existsSync(framesDir)) rmSync(framesDir, { recursive: true });
mkdirSync(framesDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2160, height: 2700 }, deviceScaleFactor: 1 });
await page.goto("file://" + root + "scene-pro.html");
await page.evaluate(() => (document as any).fonts.ready);
await page.waitForTimeout(700);
await page.evaluate(() => { (window as any).CAPTURING = true; });

const canvas = page.locator("#stage");
console.log(`Capturando ${TOTAL} frames...`);
for (let i = 0; i < TOTAL; i++) {
  await page.evaluate((p) => (window as any).renderFrame(p), i / TOTAL);
  await canvas.screenshot({ path: `${framesDir}/f_${String(i).padStart(4, "0")}.png` });
  if (i % 40 === 0) process.stdout.write(`  ${i}/${TOTAL}\n`);
}
await browser.close();

const mp4 = root + "repo-to-x-engine.mp4";
console.log("Codificando MP4 (1080x1350, H.264)...");
execFileSync("ffmpeg", [
  "-y", "-framerate", String(FPS), "-i", `${framesDir}/f_%04d.png`,
  "-vf", "scale=1080:1350:flags=lanczos",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "16", "-an", mp4,
], { stdio: "inherit" });

rmSync(framesDir, { recursive: true });
const downloads = "/Users/fallaox/Downloads/repo-to-x-engine.mp4";
copyFileSync(mp4, downloads);
console.log(`\n✓ ${mp4}\n✓ ${downloads}`);
