// Renders scene.html frame-by-frame with Playwright, then ffmpeg → MP4.
//   npx tsx scripts/capture-motion.ts
import { chromium } from "playwright";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const FPS = 30, SECONDS = 9;
const TOTAL = FPS * SECONDS;
const dir = new URL("../motion/", import.meta.url);
const root = decodeURIComponent(dir.pathname);
const framesDir = root + "frames";

if (existsSync(framesDir)) rmSync(framesDir, { recursive: true });
mkdirSync(framesDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2160, height: 2700 }, deviceScaleFactor: 1 });
await page.goto("file://" + root + "scene.html");
await page.evaluate(() => (document as any).fonts.ready);
await page.waitForTimeout(600); // let Inter settle
await page.evaluate(() => { (window as any).CAPTURING = true; });

const canvas = page.locator("#stage");
console.log(`Capturando ${TOTAL} frames...`);
for (let i = 0; i < TOTAL; i++) {
  await page.evaluate((p) => (window as any).renderFrame(p), i / TOTAL);
  await canvas.screenshot({ path: `${framesDir}/f_${String(i).padStart(4, "0")}.png` });
  if (i % 30 === 0) process.stdout.write(`  ${i}/${TOTAL}\n`);
}
await browser.close();

console.log("Codificando MP4 (downscale 2x → 1080x1350, H.264)...");
execFileSync("ffmpeg", [
  "-y", "-framerate", String(FPS),
  "-i", `${framesDir}/f_%04d.png`,
  "-vf", "scale=1080:1350:flags=lanczos",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
  "-crf", "17", "-an",
  root + "repo-to-x-flow.mp4",
], { stdio: "inherit" });

console.log("Generando GIF de respaldo...");
execFileSync("ffmpeg", [
  "-y", "-i", root + "repo-to-x-flow.mp4",
  "-vf", "fps=20,scale=720:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
  root + "repo-to-x-flow.gif",
], { stdio: "inherit" });

rmSync(framesDir, { recursive: true });
console.log("\n✓ Listo: motion/repo-to-x-flow.mp4  +  motion/repo-to-x-flow.gif");
