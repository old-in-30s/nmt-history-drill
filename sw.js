// Цей файл створює інструменти/тренажер/build.py. Зберігає тренажер на пристрої, щоб він відкривався без мережі.
const CACHE = 'nmt-6cbcaf9040';
const FILES = ["./", "index.html", "style.css", "data.js", "questions.js", "schedule.js", "app.js", "img.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "IBMPlexSans-Regular.ttf", "IBMPlexSans-SemiBold.ttf", "IBMPlexSans-Bold.ttf"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nmt-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request).then(n => {
    if (n.ok && /\/test-\w+\.js$/.test(u.pathname)) { const copy = n.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }   // відкритий тест лишається на пристрої
    return n;
  })));
});
