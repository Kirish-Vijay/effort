// The real server on a local Postgres (dev/), for tests. Run `npm install` in dev/ once.
import { openDb } from "../dev/db.mjs";
import { loadFunction } from "../dev/fn.mjs";
import { seed } from "../dev/seed.mjs";
import { readFileSync } from "node:fs";
export async function server(opts) {
  const db = await openDb(), squad = await seed(db, opts), handler = await loadFunction("effort", db);
  const call = async (action, body, token = "tok1") => { const r = await handler(new Request("https://x/effort/" + action, { method: "POST", body: JSON.stringify({ token, ...body }) })); return { status: r.status, ...(await r.json()) }; };
  return { db, ...squad, call, handler, sql: async (q, p) => (await db.pg.query(q, p)).rows };
}
// The browser's rule files, as the server loads them.
export function rules(...files) { const root = {}; for (const f of files) new Function("window", "globalThis", readFileSync(new URL("../docs/" + f, import.meta.url), "utf8"))(root, root); return root; }
