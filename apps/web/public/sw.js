/* TCGWatch — service worker : notifications du navigateur et mode hors-ligne. */
const VERSION = 'v2';
const SHELL = `tcgwatch-shell-${VERSION}`;
const PAGES = `tcgwatch-pages-${VERSION}`;
/** Fichiers du site (JS, CSS, polices) : immuables, gardés pour afficher les pages hors ligne. */
const ASSETS = 'tcgwatch-assets';
/** Images des cartes (TCGdex) déjà vues : le classeur s'affiche avec ses cartes sans réseau. */
const IMAGES = 'tcgwatch-images';
const MAX_IMAGES = 400;
const OFFLINE_URL = '/hors-ligne';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll([OFFLINE_URL, '/icon.svg', '/manifest.webmanifest']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => ![SHELL, PAGES, ASSETS, IMAGES].includes(k))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/**
 * Pages consultables hors-ligne : la collection, les classeurs, les doublons et les commandes
 * (leur dernière version vue est gardée), et une page « hors-ligne » pour le reste. Réseau
 * d'abord : en ligne, tout reste à jour.
 */
const OFFLINE_PAGES = [
  '/collection',
  '/collection/cartes',
  '/collection/cartes/classeurs',
  '/collection/cartes/doublons',
  '/collection/cartes/manquantes',
  '/collection/commandes',
];
const keepOffline = (path) =>
  OFFLINE_PAGES.includes(path) || /^\/collection\/cartes\/classeurs\/[^/]+$/.test(path);

/** Garde au plus `max` entrées dans un cache (les plus anciennes partent d'abord). */
async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

/** Cache d'abord (fichiers immuables, images), réseau sinon. */
async function cacheFirst(req, name, max) {
  const cached = await caches.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    try {
      const cache = await caches.open(name);
      await cache.put(req, res.clone());
      if (max) trim(name, max);
    } catch {
      // Quota atteint : on sert l'image sans la garder.
    }
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(req, ASSETS));
    return;
  }
  if (req.destination === 'image' && url.hostname === 'assets.tcgdex.net') {
    event.respondWith(cacheFirst(req, IMAGES, MAX_IMAGES));
    return;
  }
  if (req.mode !== 'navigate' || url.origin !== self.location.origin) return;
  const keep = keepOffline(url.pathname);
  // Clé : chemin et filtres (classeur filtré, tri…).
  const key = url.pathname + url.search;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (keep && res.ok) {
          const copy = res.clone();
          caches.open(PAGES).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = keep
          ? ((await caches.match(key)) ?? (await caches.match(url.pathname)))
          : undefined;
        return cached ?? (await caches.match(OFFLINE_URL)) ?? Response.error();
      }),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'TCGWatch', body: event.data ? event.data.text() : '' };
  }
  // Pastille sur l'icône de l'appli installée : une alerte de plus à voir.
  if (self.navigator.setAppBadge && typeof data.unread === 'number') {
    self.navigator.setAppBadge(data.unread).catch(() => undefined);
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'TCGWatch', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag,
      silent: Boolean(data.silent),
      data: { url: data.url || '/alertes' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/alertes';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const same = list.find((c) => c.url === url);
      if (same) return same.focus();
      return self.clients.openWindow(url);
    }),
  );
});
