// Viskoe service worker.
// Kept deliberately small: it never caches the app itself or any API call,
// so a new deploy is always picked up. It only shows a branded page when
// the device is offline.
const CACHE = 'viskoe-shell-v1'
const SHELL = ['/offline.html', '/icons/icon-192.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.mode !== 'navigate') return
  event.respondWith(
    fetch(req).catch(() =>
      caches.match('/offline.html').then(res => res || Response.error()),
    ),
  )
})
