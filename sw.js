const CACHE = 've-log-app-shell-v1'
const SHELL = ['./', './index.html', './manifest.webmanifest', './ve-log-icon.png']
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL))))
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))))
self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  event.respondWith(fetch(req).then(res => {
    if (res.ok && req.mode === 'navigate') { const copy = res.clone(); void caches.open(CACHE).then(c => c.put('./index.html', copy)) }
    return res
  }).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))))
})
