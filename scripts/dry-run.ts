// Local demo of the security gate + classifier — no credentials, no deploy.
//   npm run dry-run
// Each sample is a trimmed-down real GitHub webhook payload.

import { securityCheck, parseAllowlist } from "../lib/security";
import { classify } from "../lib/classify";

const allowlist = parseAllowlist("othmarodev/profile-counter,othmarodev/morph-hero");

interface Sample {
  title: string;
  event: string;
  payload: any;
}

const samples: Sample[] = [
  {
    title: "Release published on an allowed public repo",
    event: "release",
    payload: {
      action: "published",
      release: { tag_name: "v1.2.0", name: "Faster counts", draft: false },
      repository: { full_name: "othmarodev/profile-counter", private: false, visibility: "public", default_branch: "main" },
    },
  },
  {
    title: "Push to main on an allowed public repo",
    event: "push",
    payload: {
      ref: "refs/heads/main",
      repository: { full_name: "othmarodev/morph-hero", private: false, visibility: "public", default_branch: "main" },
      commits: [{ message: "Add WebGL fallback for Safari" }, { message: "merge branch main" }],
    },
  },
  {
    title: "Push to a PRIVATE repo (Filaxy) — must be blocked",
    event: "push",
    payload: {
      ref: "refs/heads/main",
      repository: { full_name: "othmarodev/filaxy", private: true, visibility: "private", default_branch: "main" },
      commits: [{ message: "Add licensing layer" }],
    },
  },
  {
    title: "Push to a public repo NOT in the allowlist — must be blocked",
    event: "push",
    payload: {
      ref: "refs/heads/main",
      repository: { full_name: "othmarodev/some-experiment", private: false, visibility: "public", default_branch: "main" },
      commits: [{ message: "Initial commit" }],
    },
  },
  {
    title: "Push to a non-default branch — skipped",
    event: "push",
    payload: {
      ref: "refs/heads/feature/foo",
      repository: { full_name: "othmarodev/profile-counter", private: false, visibility: "public", default_branch: "main" },
      commits: [{ message: "WIP experiment" }],
    },
  },
  {
    title: "New public repo created — instant candidate",
    event: "repository",
    payload: {
      action: "created",
      repository: { full_name: "othmarodev/repo-to-x", private: false, visibility: "public", default_branch: "main" },
    },
  },
];

const ICON: Record<string, string> = { INSTANT: "🚀", DIGEST: "📰", SKIP: "⏭️ ", BLOCKED: "🛡️ " };

console.log("\n  repo-to-x — Fase 0 dry-run");
console.log("  allowlist:", allowlist.join(", "), "\n");

for (const s of samples) {
  const sec = securityCheck(s.payload, allowlist);
  let label: string;
  let detail: string;

  if (!sec.ok) {
    label = `${ICON.BLOCKED} BLOCKED`;
    detail = sec.reason;
  } else {
    const cls = classify(s.event, s.payload);
    label = `${ICON[cls.decision] ?? ""} ${cls.decision}`;
    detail = cls.summary;
  }

  console.log(`  ${label.padEnd(12)} ${s.title}`);
  console.log(`  ${" ".repeat(12)} └─ ${detail}\n`);
}
