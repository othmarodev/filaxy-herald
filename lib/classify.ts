// Decide whether a GitHub event is worth posting, and how.
//   INSTANT → big moment, candidate for an immediate post (release, new repo)
//   DIGEST  → material for the once-a-day round-up (meaningful pushes)
//   SKIP    → not worth it (trivial commits, non-default branch, noise)

export type Decision = "INSTANT" | "DIGEST" | "SKIP";

export interface Classification {
  decision: Decision;
  kind: string;
  summary: string;
}

export function classify(event: string, payload: any): Classification {
  switch (event) {
    case "release": {
      const r = payload.release;
      if (payload.action === "published" && r && !r.draft) {
        return {
          decision: "INSTANT",
          kind: "release",
          summary: `Released ${r.tag_name}${r.name ? ` — ${r.name}` : ""}`,
        };
      }
      return skip("release", `action=${payload.action}`);
    }

    case "repository": {
      if (payload.action === "created" || payload.action === "publicized") {
        return {
          decision: "INSTANT",
          kind: "new-repo",
          summary: `New public repo: ${payload.repository.full_name}`,
        };
      }
      return skip("repository", `action=${payload.action}`);
    }

    case "push": {
      const def = payload.repository?.default_branch;
      const branch = (payload.ref ?? "").replace("refs/heads/", "");
      if (!branch || branch !== def) {
        return skip("push", `non-default branch (${branch || "?"})`);
      }
      const commits = (payload.commits ?? []).filter(
        (c: any) => !isTrivial(c.message ?? ""),
      );
      if (commits.length === 0) {
        return skip("push", "only trivial/merge commits");
      }
      const headline = String(commits[0].message).split("\n")[0];
      return {
        decision: "DIGEST",
        kind: "push",
        summary: `${commits.length} commit(s) on ${branch}: ${headline}`,
      };
    }

    default:
      return skip(event, "event type not tracked");
  }
}

function skip(kind: string, why: string): Classification {
  return { decision: "SKIP", kind, summary: why };
}

const TRIVIAL =
  /^(merge\b|wip\b|typo\b|fixup!|squash!|\.{3}|chore: bump|bump version|update readme$)/i;

function isTrivial(message: string): boolean {
  return TRIVIAL.test(message.trim());
}
