// Unmuddle offline support.
// App files are fetched fresh whenever you're online (so you always get the latest version),
// and the last copies are kept so the app still opens with no internet.
// Your notes are NOT stored here; they live in the browser's localStorage.
const CACHE = "unmuddle-v17";
const FILES = ["./", "./index.html", "./styles.css", "./app.js", "./export.js", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const key = req.mode === "navigate" ? "./index.html" : url.pathname.replace(/^.*\//, "./") || "./";
  e.respondWith(
    fetch(req, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    }).catch(() => caches.match(key))
  );
});
