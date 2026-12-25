/* Keeps one whole version of the recorder on the computer. A new version is fetched completely, next to the old one, and takes over only when the page says so:
   never while something is open. So the page starts without internet, and files of two versions are never mixed. VERSION is written by tools/host-recorder-stamp.mjs. */
const VERSION = "b68272638e", KEEP = "host-recorder-" + VERSION;
const FILES = ["./", "app.css", "follow.js", "read.js", "voice.js", "sound.js", "app.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(KEEP).then((c) => Promise.all(FILES.map(async (f) => { const r = await fetch(f + "?v=" + VERSION, { cache: "reload" }); if (!r.ok) throw Error(f + " " + r.status); await c.put(f, r); })))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("host-recorder-") && k !== KEEP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => e.data === "take over" && self.skipWaiting());
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url), home = new URL("./", self.location).pathname; if (e.request.method !== "GET" || u.origin !== self.location.origin || !u.pathname.startsWith(home)) return;
  const f = u.pathname.slice(home.length), name = f === "" || f === "index.html" ? "./" : f; if (!FILES.includes(name)) return;
  e.respondWith(caches.open(KEEP).then((c) => c.match(name)).then((r) => r || fetch(e.request)));
});
