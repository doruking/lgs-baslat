// Kurulabilir uygulama için asgari service worker: önce ağ, olmazsa önbellekteki kabuk.
const K = "lgs-baslat-v1", DOSYALAR = ["./", "index.html", "app.js", "style.css", "icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(K).then((c) => c.addAll(DOSYALAR))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== K).map((k) => caches.delete(k))))));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
