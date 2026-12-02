// Writes every record in the stats database (counters, anonymous signups and email signups) to one JSON file.
//   node scripts/backup.mjs <file>
// Used by the stats workflow, which keeps only the latest copy in the private stats repo. It prints counts, never
// values, so email addresses don't end up in Actions logs. Skips the short-lived signup rate-limit keys.
import { writeFileSync } from "fs";

const file = process.argv[2];
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token =
  process.env.KV_REST_API_READ_ONLY_TOKEN ?? process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
if (!file || !url || !token) {
  console.error("Usage: node scripts/backup.mjs <file>, with KV_REST_API_URL and a KV_REST_API token set");
  process.exit(1);
}

async function redis(commands) {
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Redis answered ${res.status}`);
  const results = await res.json();
  const failed = results.find((r) => r.error);
  if (failed) throw new Error(`Redis error: ${failed.error}`);
  return results.map((r) => r.result);
}

const SKIP = (key) => key.startsWith("signup:rl:");

let cursor = "0";
const keys = [];
do {
  const [[next, batch]] = await redis([["SCAN", cursor, "COUNT", "1000"]]);
  cursor = String(next);
  keys.push(...batch.filter((k) => !SKIP(k)));
} while (cursor !== "0");
keys.sort();

const types = keys.length ? await redis(keys.map((k) => ["TYPE", k])) : [];
const read = { string: (k) => ["GET", k], hash: (k) => ["HGETALL", k], set: (k) => ["SMEMBERS", k], list: (k) => ["LRANGE", k, "0", "-1"] };
const unknown = keys.filter((_, i) => !read[types[i]]);
if (unknown.length) throw new Error(`Unexpected key types: ${unknown.map((k, i) => `${k}`).join(", ")}`);
const values = keys.length ? await redis(keys.map((k, i) => read[types[i]](k))) : [];

const parse = (v) => {
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};
const data = {};
keys.forEach((key, i) => {
  if (types[i] !== "hash") return (data[key] = types[i] === "string" ? parse(values[i]) : values[i]);
  const flat = values[i];
  const hash = {};
  // Signup records are JSON strings; counters are numbers in string form
  for (let j = 0; j < flat.length; j += 2) hash[flat[j]] = parse(flat[j + 1]);
  data[key] = hash;
});

writeFileSync(file, `${JSON.stringify({ exportedAt: new Date().toISOString(), keys: data }, null, 2)}\n`);
const emails = Object.keys(data["signup:emails"] ?? {}).length;
console.log(`Backed up ${keys.length} keys (${emails} email signups) to ${file}`);
