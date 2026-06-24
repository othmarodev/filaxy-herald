// Branded "ship card" — a clean 1200x675 image generated from post data.
// Brand: deep navy + violet→sky gradient. Rendered to PNG by render.ts.

export interface CardData {
  repo: string; // "profile-counter"
  badge: string; // "RELEASE v1.2.0" | "SHIPPED" | "NEW REPO"
  title: string; // one-line headline
  handle: string; // "@Othmaro_dev"
  // Footer line. Defaults to the public GitHub URL. Pass "" to hide it
  // (e.g. private-project announcements that must NOT link a private repo).
  footer?: string;
}

export function cardFooter(d: CardData): string {
  return d.footer ?? `github.com/othmarodev/${d.repo}`;
}

export function cardHtml(d: CardData): string {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  :root {
    --violet: #8b5cf6;
    --sky: #38bdf8;
    --ink: #e7ecf5;
    --muted: #93a1b5;
  }
  html, body { width: 1200px; height: 675px; }
  body {
    font-family: -apple-system, "SF Pro Display", "Helvetica Neue", Inter, sans-serif;
    background: #0b1020;
    color: var(--ink);
    position: relative;
    overflow: hidden;
  }
  .glow {
    position: absolute; inset: 0;
    background:
      radial-gradient(900px 500px at 18% -10%, rgba(139,92,246,.28), transparent 60%),
      radial-gradient(800px 500px at 110% 120%, rgba(56,189,248,.22), transparent 55%);
  }
  .grid {
    position: absolute; inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px);
    background-size: 48px 48px;
    mask-image: radial-gradient(700px 500px at 50% 40%, #000, transparent 80%);
  }
  .frame {
    position: relative; z-index: 2;
    height: 100%;
    padding: 72px 80px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .top { display: flex; align-items: center; gap: 16px; }
  .dot {
    width: 34px; height: 34px; border-radius: 10px;
    background: linear-gradient(135deg, var(--violet), var(--sky));
    box-shadow: 0 0 24px rgba(99,102,241,.5);
  }
  .handle { font-size: 26px; font-weight: 600; color: var(--ink); letter-spacing: .2px; }
  .bip { margin-left: auto; font-size: 18px; font-weight: 600; color: var(--muted);
         text-transform: uppercase; letter-spacing: 3px; }
  .badge {
    align-self: flex-start;
    font-size: 22px; font-weight: 700; letter-spacing: 1px;
    padding: 10px 20px; border-radius: 999px;
    color: #d8e7ff;
    background: rgba(139,92,246,.14);
    border: 1px solid rgba(139,92,246,.5);
    text-transform: uppercase;
  }
  .repo {
    font-size: 86px; font-weight: 800; letter-spacing: -2px; line-height: 1.02;
    background: linear-gradient(120deg, #ffffff 20%, #b9c6ff 60%, var(--sky));
    -webkit-background-clip: text; background-clip: text; color: transparent;
  }
  .title { font-size: 38px; font-weight: 500; color: var(--muted); line-height: 1.3; max-width: 940px; margin-top: 22px; }
  .mid { display: flex; flex-direction: column; gap: 6px; }
  .foot { display: flex; align-items: center; gap: 14px; font-size: 28px; color: var(--ink); font-weight: 600; }
  .bar { width: 56px; height: 6px; border-radius: 3px; background: linear-gradient(90deg, var(--violet), var(--sky)); }
</style></head>
<body>
  <div class="glow"></div>
  <div class="grid"></div>
  <div class="frame">
    <div class="top">
      <div class="dot"></div>
      <div class="handle">${esc(d.handle)}</div>
      <div class="bip">Build in public</div>
    </div>
    <div class="mid">
      <div class="badge">${esc(d.badge)}</div>
      <div class="repo" style="margin-top:26px">${esc(d.repo)}</div>
      <div class="title">${esc(d.title)}</div>
    </div>
    ${cardFooter(d) ? `<div class="foot">
      <div class="bar"></div>
      ${esc(cardFooter(d))}
    </div>` : `<div></div>`}
  </div>
</body>
</html>`;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
