// Service worker minimal: hanya halaman offline. Data rapat sengaja TIDAK di-cache (rahasia kantor).
const CACHE = "trec-offline-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return; // selain navigasi: biarkan browser menangani
  event.respondWith(
    fetch(event.request).catch(async () => (await caches.match(OFFLINE)) ?? new Response("Offline", { status: 503 })),
  );
});
