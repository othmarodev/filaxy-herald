// Cloud ship-card renderer using @vercel/og (satori) — runs on Vercel Edge.
// Returns a PNG as Uint8Array. Builds plain element objects (no JSX needed).

import { ImageResponse } from "@vercel/og";
import { cardFooter, type CardData } from "./card";

const FONT = "https://cdn.jsdelivr.net/npm/@fontsource/inter@5.1.0/files";

let fontCache: { name: string; data: ArrayBuffer; weight: 400 | 700 }[] | null = null;

async function loadFonts() {
  if (fontCache) return fontCache;
  const [r400, r700] = await Promise.all([
    fetch(`${FONT}/inter-latin-400-normal.woff`),
    fetch(`${FONT}/inter-latin-700-normal.woff`),
  ]);
  fontCache = [
    { name: "Inter", data: await r400.arrayBuffer(), weight: 400 },
    { name: "Inter", data: await r700.arrayBuffer(), weight: 700 },
  ];
  return fontCache;
}

const el = (type: string, style: Record<string, unknown>, children?: unknown) => ({
  type,
  props: { style, ...(children !== undefined ? { children } : {}) },
});

export async function renderCardPng(d: CardData): Promise<Uint8Array> {
  const fonts = await loadFonts();

  const tree = el(
    "div",
    {
      width: "1200px",
      height: "630px",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "72px 80px",
      background: "linear-gradient(135deg, #0b1020 0%, #131a33 100%)",
      fontFamily: "Inter",
      color: "#e7ecf5",
    },
    [
      // top row
      el("div", { display: "flex", alignItems: "center" }, [
        el("div", {
          width: "34px", height: "34px", borderRadius: "10px", marginRight: "16px",
          background: "linear-gradient(135deg, #8b5cf6, #38bdf8)",
        }),
        el("div", { fontSize: "26px", fontWeight: 700 }, d.handle),
        el("div", {
          marginLeft: "auto", fontSize: "17px", fontWeight: 700, letterSpacing: "3px", color: "#93a1b5",
        }, "BUILD IN PUBLIC"),
      ]),
      // middle
      el("div", { display: "flex", flexDirection: "column" }, [
        el("div", {
          display: "flex", alignSelf: "flex-start", fontSize: "22px", fontWeight: 700,
          letterSpacing: "1px", color: "#d8e7ff", padding: "10px 22px", borderRadius: "999px",
          border: "1px solid #6d4fd0", background: "rgba(139,92,246,0.14)", marginBottom: "26px",
          textTransform: "uppercase",
        }, d.badge),
        el("div", { fontSize: "88px", fontWeight: 700, lineHeight: 1.02, color: "#ffffff" }, d.repo),
        el("div", { fontSize: "36px", fontWeight: 400, color: "#93a1b5", marginTop: "22px", lineHeight: 1.3 }, d.title),
      ]),
      // footer (hidden when empty — e.g. private-project announcements)
      cardFooter(d)
        ? el("div", { display: "flex", alignItems: "center", fontSize: "28px", fontWeight: 700 }, [
            el("div", {
              width: "56px", height: "6px", borderRadius: "3px", marginRight: "16px",
              background: "linear-gradient(90deg, #8b5cf6, #38bdf8)",
            }),
            el("div", {}, cardFooter(d)),
          ])
        : el("div", {}, ""),
    ],
  );

  const res = new ImageResponse(tree as any, { width: 1200, height: 630, fonts: fonts as any });
  return new Uint8Array(await res.arrayBuffer());
}
