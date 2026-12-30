// Service worker: shows push notifications (sent by lib/push.ts) and opens the
// app when one is tapped. For decks downloaded to this device (lib/offline.ts)
// it also serves the saved /offline page and card images without a connection.
// It never stores anything itself; lib/offline.ts fills the caches.

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const saved = (path, cache) => caches.match(path, { cacheName: cache, ignoreVary: true, ignoreSearch: true });

  if (request.mode === "navigate") {
    if (url.pathname.startsWith("/api/")) return;
    if (url.pathname === "/offline") {
      event.respondWith(saved("/offline", "study-shell").then((page) => page || fetch(request)));
      return;
    }
    // Any other page needs the server; without it, go to the downloaded decks if there are any.
    event.respondWith(
      fetch(request).catch(async (err) => {
        if (await saved("/offline", "study-shell")) return Response.redirect("/offline", 302);
        throw err;
      })
    );
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(saved(url.pathname, "study-shell").then((file) => file || fetch(request)));
  } else if (url.pathname.startsWith("/api/media/")) {
    event.respondWith(saved(url.pathname, "study-media").then((file) => file || fetch(request)));
  }
});

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "MCAT Study", {
      body: data.body || "",
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => w.url.startsWith(self.location.origin));
      if (win) return win.focus().then((w) => (w && "navigate" in w ? w.navigate(url) : undefined));
      return self.clients.openWindow(url);
    })
  );
});
