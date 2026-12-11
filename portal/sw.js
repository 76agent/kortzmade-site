/* Kortz Made Portal app. Always loads the newest portal when online; shows the last copy when offline.
   Never caches Supabase or other sites, so your data is always live. */
const CACHE = "km-portal-v7";
const SHELL = ["/portal/", "/portal/manifest.webmanifest", "/portal/icon-192.png?v=6", "/portal/icon-512.png?v=6", "/portal/apple-touch-icon.png?v=6"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "km-badge").map(k => caches.delete(k)))).then(() => self.clients.claim()));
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

/* "Turn on alerts": show the notification the portal's server pushed (free Web Push). */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(bumpBadge().then(() => self.registration.showNotification(d.title || "Kortz Made", {
    body: d.body || "You have a new message.",
    icon: "/portal/icon-192.png?v=6",
    badge: "/portal/icon-192.png?v=6",
    tag: d.tag || "km",
    renotify: true,
    data: { url: d.url || "/portal/" },
  })));
});

/* App icon badge: the portal sends the bell's number; each new alert adds one while the app is closed. */
const BADGE_KEY = "/portal/__badge";
async function readBadge(){ try { const r = await (await caches.open("km-badge")).match(BADGE_KEY); return r ? +(await r.text()) || 0 : 0; } catch { return 0; } }
async function writeBadge(n){ try { await (await caches.open("km-badge")).put(BADGE_KEY, new Response(String(n))); } catch {} }
async function bumpBadge(){
  const n = (await readBadge()) + 1; await writeBadge(n);
  try { if (self.navigator.setAppBadge) await self.navigator.setAppBadge(n); } catch {}
}
self.addEventListener("message", e => { if (e.data && typeof e.data.badge === "number") e.waitUntil(writeBadge(e.data.badge)); });
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/portal/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const open = list.find(c => new URL(c.url).pathname.startsWith("/portal/"));
    if (!open) return self.clients.openWindow(url);
    return open.focus().then(c => (c || open).navigate(url)).catch(() => self.clients.openWindow(url));
  }));
});
