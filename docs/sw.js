// Network first so updates show up straight away; cached shell only when offline.
const CACHE = "effort-v39";
const SHELL = ["./", "index.html", "game.css", "character.js", "icons.js", "items.js", "prompts.js", "game.js", "seasons.js", "world.js", "story.js", "stories.js", "realms.js", "realms.css", "fx.js", "fitness.js", "fitness.css", "camp.js", "camp-art.js", "camp-ui.js", "camp.css", "fonts/hammersmith-one.woff2", "fonts/signika.woff2", "app.js", "models.js", "arena3d.js", "icon.svg", "manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    // no-cache: always ask the server, so a new release shows up on the next open rather than after the HTTP cache expires.
    fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" })
      .then((res) => {
        // Only keep complete, successful responses; never cache a 404 or a partial (206) one.
        if (res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))),
  );
});

// Push notifications: how the night went, an hour till the horde, and chat mentions.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Effort", {
    body: d.body || "", tag: d.tag || "effort", renotify: true, icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || self.registration.scope },
  }));
});
// Tapping it brings the app to the front (or opens it).
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow(self.registration.scope);
  }));
});
