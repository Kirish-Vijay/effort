// Effort on this computer: the real site and server code on a local Postgres, with a made-up squad.   npm start
//   http://localhost:5181/?me=tok1        player 1 (the owner, so the Lab shows)   … tok6
//   &phone=android[&battery=0][&background=0]   pretend to be inside the Android app
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb } from "./db.mjs";
import { loadFunction } from "./fn.mjs";
import { seed } from "./seed.mjs";

const docs = fileURLToPath(new URL("../docs/", import.meta.url)), port = Number(process.env.PORT || 5181);
const LIVE = "https://nfsogyreyownlchwdnff.supabase.co/functions/v1/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webp": "image/webp", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const db = await openDb();
await seed(db, { health: true });
// CAMP=1: the camps opened last Monday.
if (process.env.CAMP !== "0") await db.pg.query("update groups set camp_from = (date_trunc('week', now()) - interval '14 days')::date");
// Everyone but player 1 has had a camp for ten days, at different levels; player 1's opens when they do.
if (process.env.CAMP !== "0") {
  const root = {}; new Function("window", "globalThis", await readFile(join(docs, "camp.js"), "utf8"))(root, root);
  const mates = (await db.pg.query("select id from players where token <> 'tok1' order by token")).rows;
  for (const [i, m] of mates.entries()) { const c = root.Camp.sample([4, 2, 6, 3, 8][i % 5], 11 + i, ["ring", "gap", "ring", "loose", "ring"][i % 5]); await db.pg.query("insert into camps (player_id, hq, n, b, created_at) values ($1, $2, $3, $4, now() - interval '10 days')", [m.id, c.hq, c.n, JSON.stringify(c.b)]); }
}
// tok7: joined today, no steps yet, in the squad.
await db.pg.query("with p as (insert into players (token, name, platform, color, character) values ('tok7', 'Gus', 'ios', '#3d5a80', '{\"morning\":\"late\",\"snack\":\"crisps\",\"hue\":120,\"number\":4}') returning id) insert into memberships (player_id, group_id) select p.id, g.id from p, groups g limit 1");
const effort = await loadFunction("effort", db);

const phone = (q) => `<script>window.EffortAndroid={status:()=>JSON.stringify({version:"1.21",healthOn:true,healthGroups:{activity:true,heart:false,sleep:false},health:"ok",steps:true,scroll:true,reminders:true,todaySteps:6120,syncedAt:Date.now()-240000,background:${q.get("background") !== "0"},battery:${q.get("battery") !== "0"},error:""}),setToken(){},connectHealth(g){window.__asked=g},setHealth(){},syncNow(){},connectSteps(){},connectScroll(){},fixBattery(){window.__asked="battery"},reminders(){},testReminder(){}}</script>`;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    if (url.pathname.startsWith("/fn/")) {
      const chunks = []; for await (const c of req) chunks.push(c);
      if (!url.pathname.startsWith("/fn/effort/")) { res.writeHead(503, { "Content-Type": "application/json" }); return res.end('{"ok":false,"error":"Not running locally"}'); }
      const r = await effort(new Request(url, { method: req.method, headers: { "content-type": req.headers["content-type"] || "application/json" }, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
      const body = Buffer.from(await r.arrayBuffer());
      if (r.status >= 400) console.log(req.method, url.pathname, r.status, body.toString().slice(0, 200));
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(body);
    }
    if (url.pathname === "/dev/art") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end(await readFile(new URL("art.html", import.meta.url))); }
    if (url.pathname === "/sw.js") { res.writeHead(404); return res.end(); } // no caching while developing
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
    if (!path || /[/\\]$/.test(path)) path += "index.html";
    if (path.startsWith("..")) throw 0;
    let body = await readFile(join(docs, path));
    if (/\.(js|html)$/.test(path)) body = body.toString().replaceAll(LIVE, `http://localhost:${port}/fn/`);
    if (path === "index.html" && url.searchParams.get("phone") === "android") body = body.replace("<head>", "<head>" + phone(url.searchParams));
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream", "Cache-Control": "no-store" }); res.end(body);
  } catch (e) { if (e?.code !== "ENOENT" && e !== 0) console.error(e); res.writeHead(404); res.end("not found"); }
}).listen(port, () => console.log(`Effort on http://localhost:${port}/?me=tok1`));
