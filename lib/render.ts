// Renders images with a headless browser:
//   - htmlToPng: a branded ship card (HTML string → PNG buffer)
//   - screenshotUrl: a real screenshot of a live site (URL → PNG buffer)

import { chromium } from "playwright";

const VIEWPORT = { width: 1200, height: 675 };

export async function htmlToPng(html: string): Promise<Buffer> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "networkidle" });
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}

export async function screenshotUrl(url: string): Promise<Buffer> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2 });
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(1500); // let animations/heroes settle
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}
