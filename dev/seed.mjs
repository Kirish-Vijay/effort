// A made-up squad: six walkers from about 3,000 to 16,000 steps a day, playing since 2 November.
export const OWNER = "ff9cc9b5-b51a-4643-a779-63ed178862f9";
export const WALKERS = [["Ash", 13000, "android"], ["Bea", 16000, "ios"], ["Cal", 6000, "android"], ["Dee", 5000, "ios"], ["Eli", 4000, "android"], ["Fin", 3000, "android"]];
const ANSWERS = { morning: "early", snack: "crisps", hue: 200, number: 7 };
export const localDay = (at = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
export const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export async function seed(db, { start = "2026-11-02", today = localDay(), health = false } = {}) {
  let r = 7; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647);
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const g = must(await db.from("groups").insert({ code: "WALKRS", admin_key: "local", name: "Local Legends" }).select().single());
  const ids = [];
  for (const [i, [name, avg, platform]] of WALKERS.entries()) {
    const p = must(await db.from("players").insert({ ...(i ? {} : { id: OWNER }), token: "tok" + (i + 1), name, platform, color: ["#e4572e", "#2e86ab", "#f3a712", "#6a994e", "#a23b72", "#3d5a80"][i],
      character: { ...ANSWERS, hue: i * 60, number: i + 3 }, created_at: start + "T00:00:00Z", steps_synced_at: new Date(Date.now() - i * 1700000).toISOString(), steps_source: platform === "ios" ? "shortcut" : "android-hc" }).select().single());
    ids.push(p.id);
    must(await db.from("memberships").insert({ player_id: p.id, group_id: g.id, joined_at: start + "T00:00:00Z" }));
    const days = []; for (let d = start; d <= today; d = addDays(d, 1)) days.push({ player_id: p.id, day: d, steps: Math.round(avg * (0.45 + rnd() * 1.1)), source: platform === "ios" ? "shortcut" : "android-hc" });
    must(await db.from("daily_steps").insert(days));
  }
  if (health) {
    const rows = [], shape = [0, 0, 0, 0, 0, 0, 1, 6, 12, 4, 3, 4, 9, 6, 3, 3, 4, 10, 14, 9, 5, 4, 2, 1];
    for (let d = start; d <= today; d = addDays(d, 1)) {
      const n = must(await db.from("daily_steps").select("steps").eq("player_id", ids[0]).eq("day", d).single()).steps;
      rows.push({ player_id: ids[0], day: d, m: { dist: Math.round(n * 0.74), kcal: Math.round(n * 0.042), active: Math.round(n / 95), brisk: Math.round(n / 420), vig: rnd() > 0.8 ? 14 : 0, rhr: Math.round(58 + rnd() * 6), sleep: Math.round(390 + rnd() * 110), floors: Math.round(rnd() * 14), ...(rnd() > 0.7 ? { ex: [{ t: "running", min: 28 }] } : {}), ...(rnd() > 0.9 ? { vo2: 44.2, spo2: 97 } : {}) }, hours: shape.map((k) => Math.round((n * k) / 100)) });
    }
    must(await db.from("health_days").insert(rows));
    must(await db.from("players").update({ health_ok: start + "T00:00:00Z" }).eq("id", ids[0]));
  }
  return { group: g, ids };
}
