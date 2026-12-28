// Effort push notifications. Squads whose camps are open (Last Light): 8am, how the night went; 9pm, an hour till the
// horde. Squads still on the old game: 6pm, when the Taxman's in (on Sunday he's off, so it's the raid lobby opening), and
// 9pm to anyone who hasn't fought him yet, with two hours left (on Sunday, anyone whose squad hasn't raided yet).
// Nothing in between, and a ping that can't arrive within 15 minutes is dropped, so nobody hears about a fight
// after it's over.
//   GET  /key          the public key phones subscribe with (made on first use, kept in app_config)
//   POST /subscribe    {token, sub}       this phone wants notifications
//   POST /unsubscribe  {token, endpoint}  this phone doesn't
//   POST /test         {token}            send yourself one now
//   POST /tick         pg_cron calls this on the hour and half hour; it pings everyone whose local time is one of theirs
//   POST /mention      {ids, title, body}  the effort function, when a chat message @mentions people (or @everyone)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
import { rules } from "./rules.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (msg: string, status = 400) => json({ ok: false, error: msg }, status);
const APP = "https://effort-game.vercel.app/";
const SQUAD_TZ = "Europe/London";
// deno-lint-ignore no-explicit-any
type Any = any;

// The signing keys: made once, on first use, and kept in app_config (only this server can read it).
let vapid: { publicKey: string; privateKey: string } | null = null;
async function keys() {
  if (vapid) return vapid;
  const read = async () => {
    const { data } = await db.from("app_config").select("key,value").in("key", ["vapid_public", "vapid_private"]);
    const get = (k: string) => data?.find((r: Any) => r.key === k)?.value;
    return get("vapid_public") && get("vapid_private") ? { publicKey: get("vapid_public"), privateKey: get("vapid_private") } : null;
  };
  let k = await read();
  if (!k) {
    const fresh = webpush.generateVAPIDKeys();
    await db.from("app_config").upsert([{ key: "vapid_public", value: fresh.publicKey }, { key: "vapid_private", value: fresh.privateKey }], { onConflict: "key", ignoreDuplicates: true });
    k = await read(); // whichever pair landed first
  }
  webpush.setVapidDetails(APP, k!.publicKey, k!.privateKey);
  return (vapid = k!);
}

function local(t: number, tz: string) {
  let p: Record<string, string>;
  try {
    p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  } catch { return local(t, SQUAD_TZ); }
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute, sunday: p.weekday === "Sun" };
}
const addDays = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const mondayOf = (day: string) => addDays(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));

async function playerByToken(token: unknown) {
  if (typeof token !== "string" || !token) return null;
  const { data } = await db.from("players").select("id,name,tz").eq("token", token).maybeSingle();
  return data;
}

// Send one message to every phone a player has; phones that have gone away (404/410) are forgotten.
async function sendTo(subs: Any[], msg: Any, ttl = 15 * 60) {
  await keys();
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: ttl, urgency: "high", topic: msg.tag });
      sent++;
    } catch (e) {
      const code = (e as Any)?.statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
      else console.error("push failed", code, (e as Any)?.body ?? e);
    }
  }));
  return sent;
}

// What the evening ping says: at 6pm the Taxman's cut on today's steps so far (on Sunday, the raid instead); at 9pm,
// that he's still in till 11 (on Sunday, that the raid lobby is). No message (null) when there's nothing to say.
async function evening(players: Any[], now: number, late: boolean) {
  const G = await rules();
  const ids = players.map((p) => p.id);
  const { data: mine } = await db.from("memberships").select("player_id, group_id, groups(tier)").in("player_id", ids);
  const groupOf = Object.fromEntries((mine ?? []).map((m: Any) => [m.player_id, m]));
  const groupIds = [...new Set((mine ?? []).map((m: Any) => m.group_id as string))];
  const { data: mates } = groupIds.length ? await db.from("memberships").select("player_id, group_id, joined_at").in("group_id", groupIds) : { data: [] };
  const everyone = [...new Set([...ids, ...(mates ?? []).map((m: Any) => m.player_id)])];
  const today = local(now, SQUAD_TZ).day, monday = mondayOf(today);
  const [{ data: steps }, { data: scroll }] = await Promise.all([
    db.from("daily_steps").select("player_id,day,steps").in("player_id", everyone).gte("day", addDays(monday, -1)).lte("day", addDays(today, 1)).limit(20000),
    db.from("daily_scroll").select("player_id,day,minutes,auto_minutes").in("player_id", ids).gte("day", addDays(today, -1)).lte("day", addDays(today, 1)),
  ]);
  const stepsOn = (id: string, day: string) => steps?.find((r: Any) => r.player_id === id && r.day === day)?.steps ?? 0;
  // Squads whose Sunday raid has started or finished don't need telling about the lobby.
  // (A Sunday raid moved to today keeps its Sunday's slot.)
  const slot = (Object.entries(G.RULES.raidMoved || {}) as [string, string][]).find(([, moved]) => moved === today)?.[0] ?? today;
  const { data: raided } = late && groupIds.length ? await db.from("raids").select("group_id").in("group_id", groupIds).eq("slot", slot).neq("status", "lobby") : { data: [] };
  const raidDone = new Set((raided ?? []).map((r: Any) => r.group_id));
  // Hunt days: who's already hunted (the 9pm ping is only for those who haven't).
  const huntDay = G.isHuntDay ? G.isHuntDay(today) : false;
  const { data: hunted } = late && huntDay ? await db.from("ledger").select("player_id").eq("kind", "hunt").eq("ref", today).in("player_id", ids) : { data: [] };
  const huntDone = new Set((hunted ?? []).map((r: Any) => r.player_id));
  return players.map((p) => {
    const L0 = local(now, p.tz || SQUAD_TZ), g = groupOf[p.id];
    // A raid moved off its Sunday turns that day into a Sunday: raid pings, no Taxman. Hunt days: no Taxman either,
    // the pings are about the Hunt.
    const L = { ...L0, sunday: L0.sunday || Object.values(G.RULES.raidMoved || {}).includes(L0.day) };
    const hunt = !L.sunday && (G.isHuntDay ? G.isHuntDay(L0.day) : false);
    if (hunt) return { player: p, msg: !g || (late && huntDone.has(p.id)) ? null : late
      ? { title: "The Hunt's open till 11pm", body: "You haven't hunted yet this week. No Taxman today.", tag: "hunt", url: APP }
      : { title: "The Midweek Hunt's on", body: "No Taxman today. You and your squad's stand-ins, till 11pm.", tag: "hunt", url: APP } };
    const squadIds = g ? (mates ?? []).filter((m: Any) => m.group_id === g.group_id).map((m: Any) => m.player_id) : [p.id];
    const s = stepsOn(p.id, L.day), E = G.effortsFromSteps(s);
    const sc = scroll?.find((r: Any) => r.player_id === p.id && r.day === L.day);
    const avg = squadIds.length > 1 ? squadIds.reduce((a: number, id: string) => a + stepsOn(id, L.day), 0) / squadIds.length : 0;
    const pct = Math.round(G.taxRate(s, G.scrollCounted(s, sc ? sc.minutes ?? sc.auto_minutes ?? 0 : 0, p.scroll_source === "auto"), avg) * 100);
    if (L.sunday && late) return { player: p, msg: g && !raidDone.has(g.group_id) ? { title: "Raid lobby's open till 11pm", body: `Start the raid with ${G.RULES.raidSquadSize} or more of you before 11.`, tag: "raid", url: APP } : null };
    if (L.sunday && !g) return { player: p, msg: null };
    if (late) return { player: p, msg: { title: "The Taxman's in till 11pm", body: `You haven't fought him yet. He wants ${pct}% of today's Efforts.`, tag: "taxman", url: APP } };
    const tax = E ? `He wants ${pct}% of today's ${E} Efforts. Five minutes to stop him.` : "Sync today's steps, then fight him.";
    if (g && L.sunday) {
      const week = (id: string) => [0, 1, 2, 3, 4, 5, 6].reduce((a, i) => a + stepsOn(id, addDays(mondayOf(L.day), i)), 0);
      const freshAfter = Date.parse(addDays(mondayOf(L.day), 3) + "T00:00:00Z");
      const T = G.weekTable((mates ?? []).filter((m: Any) => m.group_id === g.group_id).map((m: Any) => ({ id: m.player_id, weekSteps: week(m.player_id), fresh: Date.parse(m.joined_at) > freshAfter })));
      const row = T.rows.find((r: Any) => r.id === p.id);
      const boss = G.bossFor(g.groups?.tier ?? 1);
      const note = row?.title === "top" ? " You're top walker this week." : row?.title === "last" ? " You're the lowest walker. It's coming for you." : "";
      return { player: p, msg: { title: "Raid lobby's open", body: `Open till 11pm. Your steps give you ×${(row?.stride ?? 1).toFixed(2)} power.${note} No Taxman today.`, tag: "raid", url: APP } };
    }
    return { player: p, msg: { title: "The Taxman's in till 11pm", body: tax, tag: "taxman", url: APP } };
  });
}

// Who has a camp: everyone in a squad whose camps are open, and people without a squad once RULES.campsFrom has come.
async function campers(ids: string[], now: number) {
  const G = await rules(), today = local(now, SQUAD_TZ).day;
  const { data } = await db.from("memberships").select("player_id, group_id, groups(camp_from)").in("player_id", ids);
  const out = new Map<string, string>();
  for (const id of ids) { const m = data?.find((r: Any) => r.player_id === id), from = m ? m.groups?.camp_from : G.RULES.campsFrom; if (G.Camp && from && today >= from) out.set(id, m?.group_id ?? id); }
  return out;
}
// Last Light's two pings. In the morning, only if there's a night they haven't watched yet.
async function campPings(players: Any[], squadOf: Map<string, string>, now: number, late: boolean) {
  const C = (await rules()).Camp, day = local(now, SQUAD_TZ).day, tw = C.twistFor(mondayOf(day)), SIDES = ["north", "east", "south", "west"];
  if (late) return players.map((p) => ({ player: p, msg: { title: "The horde's here at 10", body: `${tw.id === "oneway" ? `They're all coming from the ${SIDES[C.sideFor(squadOf.get(p.id), day)]}.` : `${tw.name}. ${tw.what}`} An hour to fix that wall.`, tag: "camp", url: APP } }));
  const { data } = await db.from("camp_nights").select("player_id,kept,hq,pay,seen_at").in("player_id", players.map((p) => p.id)).eq("day", addDays(day, -1));
  return players.map((p) => {
    const n = data?.find((r: Any) => r.player_id === p.id);
    return { player: p, msg: !n || n.seen_at ? null : { title: !n.hq ? "They got the HQ" : n.kept >= 100 ? "Not a scratch" : "Camp held", body: `${n.kept}% still standing.${n.pay ? ` The allotments paid ${n.pay}.` : ""} It's all been repaired. Watch it back.`, tag: "camp", url: APP } };
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const action = new URL(req.url).pathname.split("/").filter(Boolean).pop();
  let body: Any = {};
  if (req.method === "POST") { try { body = JSON.parse((await req.text()) || "{}"); } catch { /* empty */ } }
  try {
    switch (action) {
      case "key":
        return json({ ok: true, key: (await keys()).publicKey });

      case "subscribe": {
        const p = await playerByToken(body.token);
        if (!p) return fail("Unknown token", 401);
        const s = body.sub;
        if (typeof s?.endpoint !== "string" || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000 || typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") return fail("Bad subscription");
        const { error } = await db.from("push_subs").upsert({ endpoint: s.endpoint, player_id: p.id, p256dh: s.keys.p256dh, auth: s.keys.auth }, { onConflict: "endpoint" });
        if (error) throw error;
        return json({ ok: true });
      }

      case "unsubscribe": {
        const p = await playerByToken(body.token);
        if (!p) return fail("Unknown token", 401);
        await db.from("push_subs").delete().eq("player_id", p.id).eq("endpoint", String(body.endpoint ?? ""));
        return json({ ok: true });
      }

      case "test": {
        const p = await playerByToken(body.token);
        if (!p) return fail("Unknown token", 401);
        const minute = new Date().toISOString().slice(0, 16);
        const { error } = await db.from("push_log").insert({ player_id: p.id, kind: "test", day: minute });
        if (error) return fail("One test a minute");
        const { data: subs } = await db.from("push_subs").select("*").eq("player_id", p.id);
        if (!subs?.length) return fail("This phone isn't signed up for notifications");
        const sent = await sendTo(subs, { title: "Notifications are on", body: (await campers([p.id], Date.now())).size ? "8am for how last night went, 9pm for an hour till the horde." : "A ping at 6pm when the Taxman's in, and at 9pm if you haven't fought him yet.", tag: "test", url: APP });
        return sent ? json({ ok: true, sent }) : fail("Couldn't reach your phone. Try turning notifications off and on again.");
      }

      case "tick": {
        const { data: cfg } = await db.from("app_config").select("value").eq("key", "cron_key").maybeSingle();
        if (!cfg || req.headers.get("x-cron-key") !== cfg.value) return fail("Not allowed", 403);
        const now = Date.now();
        const { data: subs } = await db.from("push_subs").select("endpoint,p256dh,auth,player_id,players(id,name,tz,scroll_source)");
        const camp = await campers([...new Set(((subs ?? []) as Any[]).map((s) => s.player_id as string))], now);
        // 6pm (the Taxman's in; for camps, 8am) and 9pm, each within the first quarter of the hour.
        const due = { soon: new Map<string, Any>(), missed: new Map<string, Any>() };
        for (const s of (subs ?? []) as Any[]) {
          const L = local(now, s.players?.tz || SQUAD_TZ);
          const kind = L.hour === (camp.has(s.player_id) ? 8 : 18) && L.minute < 15 ? "soon" : L.hour === 21 && L.minute < 15 ? "missed" : null;
          if (!kind) continue;
          const m = due[kind];
          if (!m.has(s.player_id)) m.set(s.player_id, { player: s.players, day: L.day, subs: [] });
          m.get(s.player_id).subs.push(s);
        }
        // The 9pm one is only for people who haven't fought today.
        if (due.missed.size) {
          const { data: fought } = await db.from("tax_fights").select("player_id,day").in("player_id", [...due.missed.keys()]);
          for (const f of fought ?? []) if (!camp.has(f.player_id) && due.missed.get(f.player_id)?.day === f.day) due.missed.delete(f.player_id);
        }
        let sent = 0, count = 0;
        for (const kind of ["soon", "missed"] as const) {
          const m = due[kind];
          if (!m.size) continue;
          count += m.size;
          const all = [...m.values()].map((x) => x.player), mine = all.filter((p) => camp.has(p.id)), rest = all.filter((p) => !camp.has(p.id)), late = kind === "missed";
          for (const { player, msg } of [...(mine.length ? await campPings(mine, camp, now, late) : []), ...(rest.length ? await evening(rest, now, late) : [])]) {
            if (!msg) continue;
            const x = m.get(player.id);
            // Once each a day, however often the timer fires.
            const { error } = await db.from("push_log").insert({ player_id: player.id, kind, day: x.day });
            if (error) continue;
            sent += await sendTo(x.subs, msg);
          }
        }
        return json({ ok: true, due: count, sent });
      }

      // A chat mention: only the effort function calls this (it has the cron key). Kept for 6 hours, since a mention
      // read late is still worth reading, unlike a Taxman reminder.
      case "mention": {
        const { data: cfg } = await db.from("app_config").select("value").eq("key", "cron_key").maybeSingle();
        if (!cfg || req.headers.get("x-cron-key") !== cfg.value) return fail("Not allowed", 403);
        const ids = (Array.isArray(body.ids) ? body.ids : []).filter((x: unknown) => typeof x === "string").slice(0, 200);
        if (!ids.length) return json({ ok: true, sent: 0 });
        const { data: subs } = await db.from("push_subs").select("endpoint,p256dh,auth").in("player_id", ids);
        const sent = await sendTo(subs ?? [], { title: String(body.title ?? "").slice(0, 80), body: String(body.body ?? "").slice(0, 200), tag: "chat", url: APP }, 6 * 3600);
        return json({ ok: true, sent });
      }

      default:
        return fail("Unknown endpoint", 404);
    }
  } catch (e) {
    console.error(e);
    return fail("Server error: " + (e instanceof Error ? e.message : String(e)), 500);
  }
});
