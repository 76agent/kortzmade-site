/* Kortz Made Portal app. Always loads the newest portal when online; shows the last copy when offline.
   Never caches Supabase or other sites, so your data is always live. */
const CACHE = "km-portal-v4";
const SHELL = ["/portal/", "/portal/manifest.webmanifest", "/portal/icon-192.png?v=4", "/portal/icon-512.png?v=4", "/portal/apple-touch-icon.png?v=4"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith("/portal/")) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put("/portal/", copy)); return res; })
      .catch(() => caches.match("/portal/")));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r)));
});
