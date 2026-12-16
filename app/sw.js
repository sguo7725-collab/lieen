'use strict';

// VERSION is stamped by scripts/build-web.cjs from the contents of every other file in app/: it changes
// exactly when a cached file changes, which keeps each installed shell coherent. Do not edit it by hand.
const VERSION = 'web-89e6eb308ecb';
const PREFIX = `suisui-pwa-${encodeURIComponent(self.registration.scope)}-`;
const CACHE = PREFIX + VERSION;
const SHELL = [
  './motion.js', './has-lite.js', './compat.js',
  './', './index.html', './privacy.html', './terms.html', './iphone.html', './styles.css', './night.css', './looks.css', './i18n.js', './pro-i18n.js', './pro-config.js', './app.js', './pro-skins.js', './pro.js', './pro.css', './fonts-pro.css', './settings.css', './vendor/fonts/suisui-sans/noto-sans-sc-Medium.woff2', './vendor/fonts/suisui-sans/noto-sans-sc-Bold.woff2', './vendor/fonts/bodoni-moda/bodoni-moda-latin-400-normal.woff2', './vendor/fonts/bodoni-moda/bodoni-moda-latin-400-italic.woff2', './pwa.js', './vendor/fonts/Geist-Variable.woff2',
  './manifest.webmanifest', './vendor/anime.umd.min.js', './vendor/lucide.min.js', './vendor/icons.js',
  './assets/lake.jpg',
  ...['ui-glass', 'ui-paper', 'ui-night', 'auto', 'dawn', 'day', 'night', 'bloom', 'riso', 'room', 'fluff'].flatMap(n => [`./assets/themes/${n}.jpg`, `./assets/themes/${n}-en.jpg`, `./assets/themes/${n}-pad.jpg`, `./assets/themes/${n}-pad-en.jpg`]), './assets/themes/auto-wide.jpg', './assets/themes/auto-wide-en.jpg', './assets/pay-qr.jpg',
  ...['mist', 'dusk', 'forest', 'sea', 'night', 'aurora', 'dunes', 'pine'].flatMap(n => [`./assets/wallpapers/${n}.jpg`, `./assets/wallpapers/${n}-thumb.jpg`]),
  './icons/apple-touch-icon.png', './icons/icon-192.png',
  './icons/icon-512.png', './icons/icon-maskable-512.png'
].map(file => new URL(file, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  url.search = '';
  url.hash = '';
  // Cute fonts and the Pro theme wallpapers: cached the first time they are used, so they also work offline afterwards.
  if (/\/vendor\/fonts\/|\/fonts-cute\.css$|\/assets\/wallpapers\/pro-/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(url.href); if (hit) return hit;
      const res = await fetch(event.request); if (res.ok) cache.put(url.href, res.clone()); return res;
    })());
    return;
  }
  if (!SHELL.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(url.href) || fetch(event.request);
  })());
});

// Lock-screen notification: tapping it returns to the open app or launches it on the requested view.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './?view=preview', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => client.url.startsWith(self.registration.scope));
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  })());
});

// Reserved for an optional reminder server. iOS requires every push to show a notification.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { data = { body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || '碎碎清单', {
    body: data.body || '打开看看今天的待办。', tag: data.tag || 'suisui-today', icon: 'icons/icon-192.png', data: { url: data.url || './?view=preview' }
  }));
});
