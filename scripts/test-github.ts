import { fetchRecentActivity } from "../lib/github";
// allowlist vacía = modo TODOS los repos públicos (excluye perfil + forks)
const acts = await fetchRecentActivity("othmarodev", 30 * 24 * 3600 * 1000, []);
console.log(`\nProyectos con actividad (modo todos): ${acts.length}\n`);
const byRepo = new Map<string, number>();
for (const a of acts) byRepo.set(a.repo, (byRepo.get(a.repo) ?? 0) + 1);
for (const [repo] of byRepo) console.log(`  📦 ${repo}`);
for (const a of acts) console.log(`     [${a.kind}] ${a.repo}: ${a.summary.slice(0,70)}`);
