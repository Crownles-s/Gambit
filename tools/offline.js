// Only the portable edition and icons are needed offline. Never cache room traffic.
const prefix = "gambit-" + self.registration.scope + "-";
const cacheName = prefix + "__REVISION__";
const url = (file) => new URL(file, self.registration.scope).href;
const bundle = url("Gambit.html");
const assets = [
  bundle,
  url("app.webmanifest"),
  url("knight-192.png"),
  url("knight-512.png"),
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cacheName);
      await c.addAll(
        assets.map((href) => new Request(href, { cache: "reload" })),
      );
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const href = e.request.url;
  if (assets.includes(href))
    e.respondWith(
      caches
        .open(cacheName)
        .then(async (c) => (await c.match(href)) || fetch(e.request)),
    );
  else if (
    e.request.mode === "navigate" &&
    [url(""), url("index.html")].includes(href)
  )
    e.respondWith(
      fetch(e.request).catch(async () =>
        (await caches.open(cacheName)).match(bundle),
      ),
    );
});
