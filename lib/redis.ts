// Minimal Upstash Redis REST client (edge + node compatible).

const URL = process.env.UPSTASH_REDIS_REST_URL!;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN!;

async function cmd(args: (string | number)[]): Promise<any> {
  const res = await fetch(URL, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(args),
  });
  const data: any = await res.json();
  if (data.error) throw new Error("Redis: " + data.error);
  return data.result;
}

export async function setJSON(key: string, value: unknown, ttlSec: number): Promise<void> {
  await cmd(["SET", key, JSON.stringify(value), "EX", ttlSec]);
}

export async function getJSON<T>(key: string): Promise<T | null> {
  const raw = await cmd(["GET", key]);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function del(key: string): Promise<void> {
  await cmd(["DEL", key]);
}

// --- History lists (most-recent-first), used to avoid repeating posts/emojis/palettes ---

export async function pushHistory(key: string, value: string, keep: number): Promise<void> {
  await cmd(["LPUSH", key, value]);
  await cmd(["LTRIM", key, 0, keep - 1]);
}

export async function getHistory(key: string): Promise<string[]> {
  const r = await cmd(["LRANGE", key, 0, -1]);
  return Array.isArray(r) ? r : [];
}
