// Reads your PUBLIC GitHub activity feed — no auth, no GitHub App, no webhook.
// This feed only ever contains public events, so private repos can't leak.
//
// Repo selection:
//   - allowlist non-empty  → only those repos
//   - allowlist empty      → ALL your public repos, except your profile repo and forks

import type { DayEvent } from "./compose";

interface GhEvent {
  type: string;
  created_at: string;
  repo: { name: string };
  payload: any;
}

// Optional auth: set GITHUB_TOKEN to lift the 60/hr unauthenticated limit to 5000/hr.
// Strongly recommended in the cloud — Vercel's shared IPs are often rate-limited unauthenticated.
function ghHeaders(): Record<string, string> {
  const h: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "filaxy-herald",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) h.authorization = `Bearer ${token}`;
  return h;
}

export async function fetchRecentActivity(
  user: string,
  windowMs: number,
  allowlist: string[],
): Promise<DayEvent[]> {
  const res = await fetch(`https://api.github.com/users/${user}/events/public`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`GitHub events ${res.status}: ${await res.text()}`);

  const events: GhEvent[] = await res.json();
  const cutoff = Date.now() - windowMs;
  const recent = events.filter((e) => new Date(e.created_at).getTime() >= cutoff);

  const allMode = allowlist.length === 0;
  const profileRepo = `${user}/${user}`.toLowerCase();
  const allowCache = new Map<string, boolean>();

  async function allowed(repo: string): Promise<boolean> {
    if (allowCache.has(repo)) return allowCache.get(repo)!;
    let ok: boolean;
    if (!allMode) ok = allowlist.includes(repo);
    else if (repo.toLowerCase() === profileRepo) ok = false; // skip the profile README repo
    else ok = await isOwnNonFork(repo); // skip forks of other people's repos
    allowCache.set(repo, ok);
    return ok;
  }

  const out: DayEvent[] = [];
  const pushRepos = new Map<string, { head: string; count: number }>(); // newest-first feed

  for (const e of recent) {
    const repo = e.repo.name;
    if (!(await allowed(repo))) continue;
    const url = `https://github.com/${repo}`;

    if (e.type === "ReleaseEvent" && e.payload?.action === "published" && !e.payload.release?.draft) {
      const r = e.payload.release;
      out.push({ kind: "release", repo, url: r.html_url ?? url,
        summary: `Released ${r.tag_name}${r.name ? ` — ${r.name}` : ""}` });
    } else if (e.type === "CreateEvent" && isNewRepoCreate(e)) {
      // GitHub's public feed surfaces a brand-new repo as the creation of its default
      // branch (ref_type "branch", ref main/master), NOT as ref_type "repository".
      out.push({ kind: "new-repo", repo, url, summary: `New public repo: ${repo}`, details: await repoContext(repo) });
    } else if (e.type === "PublicEvent") {
      out.push({ kind: "new-repo", repo, url, summary: `Open-sourced: ${repo}`, details: await repoContext(repo) });
    } else if (e.type === "PushEvent") {
      const branch = (e.payload?.ref ?? "").replace("refs/heads/", "");
      if (branch !== "main" && branch !== "master") continue;
      const cur = pushRepos.get(repo);
      if (cur) cur.count++;
      else pushRepos.set(repo, { head: e.payload.head, count: 1 });
    }
  }

  for (const [repo, { head, count }] of pushRepos) {
    const msg = await headCommitMessage(repo, head);
    if (!msg || isTrivial(msg)) continue;
    out.push({
      kind: "push",
      repo,
      url: `https://github.com/${repo}`,
      summary: count > 1 ? `${count} pushes, latest: ${msg}` : msg,
    });
  }

  return out;
}

// For a new repo, fetch its description + README so the writer can explain WHY it exists.
async function repoContext(repo: string): Promise<string> {
  let description = "";
  let readme = "";
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: ghHeaders() });
    if (r.ok) description = ((await r.json()) as any).description ?? "";
  } catch {}
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/readme`, { headers: ghHeaders() });
    if (r.ok) {
      const d: any = await r.json();
      if (d.content) readme = decodeBase64(d.content).slice(0, 1800);
    }
  } catch {}
  return [description && `Description: ${description}`, readme && `README:\n${readme}`]
    .filter(Boolean)
    .join("\n\n");
}

function decodeBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function isOwnNonFork(repo: string): Promise<boolean> {
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: ghHeaders(),
    });
    if (!res.ok) return false;
    const data: any = await res.json();
    return data.private === false && data.fork === false;
  } catch {
    return false;
  }
}

async function headCommitMessage(repo: string, sha: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}`, {
      headers: ghHeaders(),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    return String(data.commit?.message ?? "").split("\n")[0] || null;
  } catch {
    return null;
  }
}

// A new repo shows up either as a repository-create, or (more commonly in the public
// feed) as the creation of its default branch.
function isNewRepoCreate(e: GhEvent): boolean {
  const p = e.payload ?? {};
  if (p.ref_type === "repository") return true;
  return p.ref_type === "branch" && (p.ref === "main" || p.ref === "master");
}

const TRIVIAL =
  /^(merge\b|wip\b|typo\b|fixup!|squash!|\.{3}|chore: bump|bump version|update readme$)/i;
function isTrivial(message: string): boolean {
  return TRIVIAL.test(message.trim());
}
