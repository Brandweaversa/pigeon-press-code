/* Dot54 service worker — keeps the app installable and usable offline.
   Strategy:
   - navigations (HTML): network first, fall back to the cached /offline page
   - brand icons (/icons/): cache-first (precached at install)
   - everything else same-origin GET: cache hit if present, else live network
   - /api/* (auth, editions, settings…): always live — never cached here */
const CACHE = "pigeon-press-v3";
const OFFLINE_URL = "/offline";
const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-64.png",
  "/icons/icon-180.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
  "/icons/logo-mark.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // live data only

  // App navigations: go to the network first; if the device is offline show
  // the branded offline page instead of the browser's error screen.
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => res)
        .catch(async () => (await caches.match(event.request)) || (await caches.match(OFFLINE_URL)) || Response.error())
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(
      (hit) =>
        hit ||
        fetch(event.request).then((res) => {
          if (res.ok && url.pathname.startsWith("/icons/")) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(event.request, clone));
          }
          return res;
        })
    )
  );
});

/* ------- Web Push: system notifications even when the app is closed ------- */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Dot54", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-64.png",
      image: data.image, // edition thumbnail / marketing banner — big preview in the expanded tray
      tag: "pigeon-press",
      // Tapping the notification opens this address (relative paths stay in
      // the app; absolute http(s) URLs may leave it — e.g. a sponsor's site).
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Resolve against the origin so relative payload urls ("/magazine/x") work;
  // absolute ones pass through untouched.
  let target;
  try {
    target = new URL(
      (event.notification.data && event.notification.data.url) || "/",
      self.location.origin
    );
  } catch {
    target = new URL("/", self.location.origin);
  }
  const sameOrigin = target.origin === self.location.origin;
  const inApp = sameOrigin ? target.pathname + target.search + target.hash : target.href;

  event.waitUntil(
    (async () => {
      // Off-site destinations cannot be reached by focusing our own window —
      // always open them in a new one.
      if (!sameOrigin) return self.clients.openWindow(target.href);
      // Same-origin: reuse an open app window (focus + navigate) so the reader
      // doesn't end up with a stack of duplicate tabs; none open → open one.
      const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.focus();
          if (inApp !== "/") {
            try {
              await client.navigate(inApp);
            } catch {
              await self.clients.openWindow(inApp); // e.g. client navigated away mid-click
            }
          }
          return;
        }
      }
      return self.clients.openWindow(inApp);
    })()
  );
});
