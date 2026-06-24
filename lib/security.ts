// SECURITY GATE — runs before anything else.
// Goal: a private/non-public/non-allowlisted repo must NEVER reach X.
// Fail-safe by design: when in doubt, block.

export interface SecurityResult {
  ok: boolean;
  reason: string;
}

export function securityCheck(payload: any, allowlist: string[]): SecurityResult {
  const repo = payload?.repository;
  if (!repo) return { ok: false, reason: "payload has no repository — blocked" };

  const name: string = repo.full_name ?? repo.name ?? "<unknown>";

  // Defense in depth: two independent signals must both say "public".
  if (repo.private === true) {
    return { ok: false, reason: `PRIVATE repo blocked: ${name}` };
  }
  if (repo.visibility && repo.visibility !== "public") {
    return { ok: false, reason: `non-public visibility (${repo.visibility}) blocked: ${name}` };
  }

  // Explicit allowlist. Empty allowlist = block everything (fail-safe).
  if (allowlist.length === 0) {
    return { ok: false, reason: "allowlist is empty — blocking by default" };
  }
  if (!allowlist.includes(name)) {
    return { ok: false, reason: `not in allowlist: ${name}` };
  }

  return { ok: true, reason: `public + allowed: ${name}` };
}

export function parseAllowlist(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
