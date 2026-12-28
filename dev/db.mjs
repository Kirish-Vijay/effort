// The bits of supabase-js the server uses, on an in-process Postgres. Errors come back as { error }, as they do live.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

const here = new URL("./", import.meta.url), repo = new URL("../", here);
const id = (s) => '"' + String(s).trim().replace(/"/g, '""') + '"';
const iso = (v) => new Date(v).toISOString();

export async function openDb() {
  const pg = new PGlite({ parsers: { 20: Number, 1700: Number, 1082: (v) => v, 1184: iso, 1114: iso } });
  await pg.exec(readFileSync(new URL("schema.sql", here), "utf8"));
  // Supabase's own roles, so grants and policies in the migrations run here too.
  await pg.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  await pg.exec("create schema cron; create function cron.schedule(text, text, text) returns int language sql as 'select 1';"); // pg_cron, so job migrations run too
  for (const f of readdirSync(new URL("supabase/migrations/", repo)).sort()) await pg.exec(readFileSync(new URL("supabase/migrations/" + f, repo), "utf8"));
  for (const f of ["items.js", "game.js", "camp.js"]) {
    let body; try { body = readFileSync(new URL("docs/" + f, repo), "utf8"); } catch { continue; }
    await pg.query("insert into app_files (name, body) values ($1, $2) on conflict (name) do update set body = excluded.body", [f, body]);
  }
  const cols = {};
  for (const r of (await pg.query("select table_name t, column_name c, data_type d from information_schema.columns where table_schema = 'public'")).rows) (cols[r.t] ??= {})[r.c] = r.d;
  return client(pg, cols);
}

function client(pg, cols) {
  const val = (t, c, v) => (v != null && /^json/.test(cols[t]?.[c]) ? JSON.stringify(v) : v);
  class Query {
    constructor(t) { Object.assign(this, { t, op: "select", w: [], p: [], sort: [], opts: {} }); if (!cols[t]) this.bad = `relation "${t}" does not exist`; }
    arg(v) { this.p.push(v); return "$" + this.p.length; }
    cmp(op) { return (c, v) => { this.w.push(`${id(c)} ${op} ${this.arg(v)}`); return this; }; }
    eq(c, v) { return this.cmp("=")(c, v); } neq(c, v) { return this.cmp("<>")(c, v); }
    gt(c, v) { return this.cmp(">")(c, v); } gte(c, v) { return this.cmp(">=")(c, v); }
    lt(c, v) { return this.cmp("<")(c, v); } lte(c, v) { return this.cmp("<=")(c, v); }
    like(c, v) { return this.cmp("like")(c, v); } ilike(c, v) { return this.cmp("ilike")(c, v); }
    in(c, list) { this.w.push(list.length ? `${id(c)} in (${list.map((v) => this.arg(v)).join(",")})` : "false"); return this; }
    is(c, v) { this.w.push(`${id(c)} is ${v === null ? "null" : v}`); return this; }
    not(c, op, v) { this.w.push(op === "is" ? `${id(c)} is not ${v === null ? "null" : v}` : `not (${id(c)} ${{ eq: "=", gt: ">", lt: "<" }[op]} ${this.arg(v)})`); return this; }
    order(c, { ascending = true } = {}) { this.sort.push(`${id(c)} ${ascending ? "asc" : "desc"}`); return this; }
    limit(n) { this.lim = n; return this; } range(a, b) { this.off = a; this.lim = b - a + 1; return this; }
    select(c = "*", opts = {}) { this.cols = c; this.opts = opts; this.back = true; return this; }
    insert(rows) { this.op = "insert"; this.rows = [rows].flat(); return this; }
    upsert(rows, o = {}) { this.op = "insert"; this.rows = [rows].flat(); this.conflict = o; return this; }
    update(set) { this.op = "update"; this.set = set; return this; }
    delete() { this.op = "delete"; return this; }
    single() { this.one = "must"; return this; } maybeSingle() { this.one = "may"; return this; }
    // "a, b, players(x, y)" → columns, with the linked row as an object
    list() {
      const out = [], src = this.cols ?? "*";
      for (const m of src.matchAll(/(\w+)\s*\(([^)]*)\)|(\*|\w+)/g)) {
        if (!m[1]) { out.push(m[3] === "*" ? `${id(this.t)}.*` : `${id(this.t)}.${id(m[3])}`); continue; }
        const fk = { players: "player_id", groups: "group_id" }[m[1]], inner = m[2].trim() === "*" ? "x.*" : m[2].split(",").map((c) => "x." + id(c)).join(",");
        out.push(`(select to_jsonb(y) from (select ${inner} from ${id(m[1])} x where x.id = ${id(this.t)}.${fk}) y) as ${id(m[1])}`);
      }
      return out.join(", ");
    }
    sql() {
      const T = id(this.t), where = () => (this.w.length ? " where " + this.w.join(" and ") : ""), back = this.back ? ` returning ${this.list()}` : "";
      if (this.op === "insert") {
        const keys = [...new Set(this.rows.flatMap(Object.keys))];
        const v = this.rows.map((r) => `(${keys.map((k) => (r[k] === undefined ? "default" : this.arg(val(this.t, k, r[k])))).join(",")})`).join(",");
        let c = "";
        if (this.conflict) {
          const on = (this.conflict.onConflict || "id").split(",").map((s) => s.trim()), rest = keys.filter((k) => !on.includes(k));
          c = ` on conflict (${on.map(id)}) do ${this.conflict.ignoreDuplicates || !rest.length ? "nothing" : "update set " + rest.map((k) => `${id(k)} = excluded.${id(k)}`)}`;
        }
        return `insert into ${T} (${keys.map(id)}) values ${v}${c}${back}`;
      }
      if (this.op === "update") return `update ${T} set ${Object.entries(this.set).filter(([, v]) => v !== undefined).map(([k, v]) => `${id(k)} = ${this.arg(val(this.t, k, v))}`)}${where()}${back}`;
      if (this.op === "delete") return `delete from ${T}${where()}${back}`;
      return `select ${this.opts.head ? "count(*)" : this.list()} from ${T}${where()}${this.sort.length ? " order by " + this.sort : ""}${this.lim != null ? " limit " + this.lim : ""}${this.off ? " offset " + this.off : ""}`;
    }
    async run() {
      try {
        if (this.bad) throw new Error(this.bad);
        if (this.op === "insert" && !this.rows.length) return { data: [], error: null };
        const r = await pg.query(this.sql(), this.p);
        if (this.opts.head) return { data: null, count: r.rows[0].count, error: null };
        if (this.one) {
          if (r.rows.length > 1 || (this.one === "must" && !r.rows.length)) return { data: null, error: { code: "PGRST116", message: `${r.rows.length} rows, wanted one` } };
          return { data: r.rows[0] ?? null, error: null };
        }
        return { data: this.back || this.op === "select" ? r.rows : null, count: r.rows.length, error: null };
      } catch (e) { return { data: null, error: { code: e.code, message: e.message } }; }
    }
    then(a, b) { return this.run().then(a, b); }
  }
  return {
    pg, from: (t) => new Query(t),
    async rpc(fn, args = {}) {
      const k = Object.keys(args), v = Object.values(args).map((x) => (x && typeof x === "object" && !Array.isArray(x) ? JSON.stringify(x) : x));
      try {
        const r = await pg.query(`select * from ${id(fn)}(${k.map((n, i) => `${id(n)} => $${i + 1}`)})`, v);
        const scalar = r.fields.length === 1 && r.fields[0].name === fn;
        return { data: scalar ? r.rows[0][fn] : r.rows, error: null };
      } catch (e) { return { data: null, error: { code: e.code, message: e.message } }; }
    },
  };
}
