// Step syncing rules, with no database in them, so they can be tested on their own (tests/sync.test.mjs).

export type Day = { day: string; steps: number };

// Phones resend a run of days each time, so one that was missed heals on the next sync. Two shapes:
//   iPhone Shortcut: "2026-12-27=5781_2026-12-26=8,216" (safe in a web address with no encoding)
//   Android app:     { "2026-12-27": 5781, "2026-12-26": 8216 }
// Anything unreadable is skipped rather than failing the rest. A day sent twice counts once, at its highest.
export function parseDays(raw: unknown, max = 200000): Day[] {
  const out = new Map<string, number>();
  const add = (day: string, v: unknown) => {
    const cleaned = String(v ?? "").replace(/[^\d.]/g, "");
    if (!cleaned) return; // an empty reading isn't a zero: the phone couldn't read that day
    const n = Math.round(parseFloat(cleaned));
    if (!Number.isFinite(n) || n < 0 || n > max || !realDay(day)) return;
    out.set(day, Math.max(out.get(day) ?? 0, n));
  };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [day, v] of Object.entries(raw)) add(day, v);
  } else if (typeof raw === "string") {
    for (const part of raw.split(/[_|;\n]+/)) {
      const m = part.trim().match(/^(\d{4}-\d{2}-\d{2})\s*[=:]\s*(.*)$/);
      if (m) add(m[1], m[2]);
    }
  }
  return [...out].map(([day, steps]) => ({ day, steps })).sort((a, b) => (a.day < b.day ? -1 : 1));
}

export function realDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const t = Date.parse(day + "T12:00:00Z");
  return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === day;
}

// Which sources may correct a day downwards, and whose numbers they correct. Otherwise a day only ever goes up:
// phones can briefly report less while their health app rewrites its records.
//   android-hc replaces android-app: the old app mixed in the raw step sensor, which ran high.
//   ios-days replaces shortcut: the old Shortcut could add the iPhone's and the Watch's steps together.
const CORRECTS: Record<string, string> = { "android-hc": "android-app", "ios-days": "shortcut" };

// Should this reading be saved over what's there? `whole` is false when the reading may only cover part of the day
// (today, or the oldest day in a "last 7 days" search), so it can raise a day but never correct one down. `over` is
// true once the day has finished.
export function shouldSave(old: { steps: number; source: string } | null | undefined, steps: number, source: string, { whole = true, over = false } = {}) {
  if (source === "admin" || !old) return true;
  // The owner's correction to a finished day stands, however often a phone resends it. Today can still climb past one.
  if (old.source === "admin" && over) return false;
  if (CORRECTS[old.source] === source) return false; // an old app or Shortcut can't undo a corrected day
  if (whole && steps > 0 && CORRECTS[source] === old.source) return steps !== old.steps;
  return steps > old.steps;
}

// The days in a batch that surely cover the whole day: not today (it isn't over), and not the oldest one an iPhone
// sends (its search starts at this time of day, seven days ago). Android asks for whole days, midnight to midnight.
export function wholeDays(days: Day[], today: string, source: string) {
  const oldest = days[0]?.day;
  return new Set(days.filter((d) => d.day < today && (source === "android-hc" || d.day !== oldest)).map((d) => d.day));
}

// What the phone says about itself, so a quiet phone can be explained. Only these keys, only small values.
const INFO: Record<string, "bool" | "num" | "text"> = { app: "text", android: "num", background: "bool", battery: "bool", unused: "bool", bucket: "num", error: "text" };
export function cleanInfo(v: unknown) {
  if (!v || typeof v !== "object") return null;
  const out: Record<string, unknown> = {};
  for (const [k, kind] of Object.entries(INFO)) {
    const x = (v as Record<string, unknown>)[k];
    if (kind === "bool" && typeof x === "boolean") out[k] = x;
    else if (kind === "num" && typeof x === "number" && Number.isFinite(x)) out[k] = Math.round(x);
    else if (kind === "text" && typeof x === "string" && x) out[k] = x.slice(0, 120);
  }
  return Object.keys(out).length ? out : null;
}
