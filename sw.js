/* Offline support: precache the app shell, serve it cache-first, update in the
   background. The cache is named after the version in version.js — bump it
   there whenever any file below changes. */
importScripts('./version.js');
const VERSION = 'p150-' + self.APP_VERSION.version;
const SHELL = [
  './', './index.html', './version.js', './core.js', './app.js', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  ...['capybara', 'koala', 'llama', 'otter', 'owl', 'panda', 'penguin', 'redpanda', 'sloth'].map(m => `./assets/mascots/${m}.png`),
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
    return hit || net;
  }));
});
self.addEventListener('message', e => { if (e.data === 'version') e.source && e.source.postMessage({ version: self.APP_VERSION.version }); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => list.length ? list[0].focus() : self.clients.openWindow('./#today')));
});
