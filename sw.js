/* Offline copy of the page for the airport, where data may not work yet.
   Pages: network first, cache as fallback. Forecast and map tiles are not cached here. */
var CACHE = 'cumbuco-v9';
var SHELL = ['./', './index.html', './styles.css?v=9', './app.js?v=9', './manifest.webmanifest',
  './assets/icon.svg', './assets/apple-touch-icon.png', './assets/icon-192.png', './assets/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // forecast, tiles, CDN: browser handles them
  var net = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }) : fetch(req);
  e.respondWith(net.then(function (res) {
    if (res && res.ok && res.type === 'basic') {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;                                              // redirects pass through untouched
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    });
  }));
});
