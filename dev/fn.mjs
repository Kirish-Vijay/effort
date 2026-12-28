// Loads a real Edge Function from supabase/functions with its database swapped for the local one.
import { registerHooks } from "node:module";
let ready = false, current;
export async function loadFunction(name, db, env = {}) {
  globalThis.__effortDb = db;
  const vars = { SUPABASE_URL: "http://local", SUPABASE_SERVICE_ROLE_KEY: "local", ...env };
  globalThis.Deno = { env: { get: (k) => vars[k] }, serve: (h) => { current = h; } };
  globalThis.EdgeRuntime ??= { waitUntil: (p) => p };
  if (!ready) {
    ready = true;
    registerHooks({ resolve: (s, c, next) => (s.startsWith("npm:@supabase/supabase-js") ? { url: "data:text/javascript,export const createClient = () => globalThis.__effortDb;", shortCircuit: true }
      // Notifications go into a list instead of out to phones.
      : s.startsWith("npm:web-push") ? { url: "data:text/javascript,export default { generateVAPIDKeys: () => ({ publicKey: 'pub', privateKey: 'priv' }), setVapidDetails() {}, sendNotification: async (to, body) => { (globalThis.__pushes ??= []).push({ to: to.endpoint, ...JSON.parse(body) }); } };", shortCircuit: true } : next(s, c)) });
  }
  await import(new URL(`../supabase/functions/${name}/index.ts`, import.meta.url));
  return current;
}
