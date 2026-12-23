// Viskoe service worker.
// Kept deliberately small: it never caches the app itself or any API call,
// so a new deploy is always picked up. It only shows a branded page when
// the device is offline.
const CACHE = 'viskoe-shell-v2'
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

// ---------- Whisper notifications ----------
// The server sends only who Whispered and a link, never the Whisper's text.

self.addEventListener('push', event => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {}
  const title = data.title || 'Viskoé'
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        tag: data.tag,
        renotify: !!data.tag,
        data: {url: data.url || '/whispers'},
      }),
      self.navigator.setAppBadge
        ? self.navigator.setAppBadge().catch(() => {})
        : null,
    ]),
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = new URL(
    event.notification.data?.url || '/whispers',
    self.location.origin,
  ).href
  event.waitUntil(
    self.clients
      .matchAll({type: 'window', includeUncontrolled: true})
      .then(list => {
        for (const client of list) {
          if (
            new URL(client.url).origin === self.location.origin &&
            'focus' in client
          ) {
            client.navigate ? client.navigate(url) : null
            return client.focus()
          }
        }
        return self.clients.openWindow(url)
      }),
  )
})
