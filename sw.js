/* Cycling Buddy SG PWA service worker — offline app shell + runtime basemap tile cache
   © 2026 Lin Jiaen · All rights reserved */
const VERSION = 'cbsg-v52';

// Keep preview and production caches separate on their shared origin.
const CHANNEL = self.location.pathname.includes('/cycling-buddy-sg-preview/') ? 'preview' : 'prod';
const SHELL = VERSION + '-' + CHANNEL + '-shell';
const TILES = VERSION + '-' + CHANNEL + '-tiles';
const TILE_MAX = 800; // cap runtime tile cache entries
// Match only this channel, including older versions.
const OWN_CACHE = new RegExp('^cbsg-.+-' + CHANNEL + '-(?:shell|tiles)$');

const SHELL_ASSETS = [
  './', 'index.html', 'style.css', 'app.js', 'router.js', 'manifest.webmanifest',
  'feedback.html', 'feedback.css', 'feedback.js',
  'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/goatcounter-count.js',
  'data/pcn.lines.geojson', 'data/pcn.meta.json',
  'data/cpn.lines.geojson', 'data/cpn.meta.json',
  'data/rail.lines.geojson', 'data/rail.meta.json',
  'data/parks.polys.geojson', 'data/parks.meta.json',
  'data/mrt.json',
  'data/racks.points.geojson', 'data/racks.meta.json',
  'data/crossings.json',
  'data/closures.geojson', 'data/closures.meta.json',
  'data/wx.zones.geojson',
  'icons/icon-192.png', 'icons/icon-512.png',
  'icons/icon-192-maskable.png', 'icons/icon-512-maskable.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  // Fetch fresh shell assets; activate only after the user requests an update.
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(
    SHELL_ASSETS.map(u => new Request(u, {cache: 'reload'}))
  )));
});

// The page posts this when the user taps "refresh" on the update pill.
self.addEventListener('message', e => { if(e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('activate', e => {
  // Delete only this channel's outdated caches.
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => OWN_CACHE.test(k) && k !== SHELL && k !== TILES).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

async function trimCache(name, max){
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if(keys.length <= max) return;
  for(let i=0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // Never cache analytics or typed place searches.
  if(url.hostname === 'gc.zgo.at' || url.hostname.endsWith('.goatcounter.com') || url.hostname === 'photon.komoot.io') return;

  // Serve the correct cached document within this channel.
  if(req.mode === 'navigate'){
    const page = url.pathname.endsWith('/feedback.html') ? 'feedback.html' : 'index.html';
    e.respondWith(caches.open(SHELL).then(c => c.match(page)).then(r => r || fetch(req)));
    return;
  }

  // Live weather (NEA 2-hr forecast) -> network-first, fall back to last cached response offline
  if(url.hostname === 'api-open.data.gov.sg'){
    e.respondWith(
      fetch(req).then(res => {
        if(res && res.ok){ const copy = res.clone(); caches.open(TILES).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.open(TILES).then(c => c.match(req)))
    );
    return;
  }

  // Same-origin static assets -> cache-first, scoped to this channel's SHELL cache
  if(sameOrigin){
    e.respondWith(
      caches.open(SHELL).then(cache => cache.match(req).then(hit => hit || fetch(req).then(res => {
        const copy = res.clone();
        cache.put(req, copy);
        return res;
      }).catch(() => hit)))
    );
    return;
  }

  // Cross-origin (basemap tiles/glyphs/sprites) -> stale-while-revalidate
  e.respondWith(
    caches.open(TILES).then(async cache => {
      const hit = await cache.match(req);
      const net = fetch(req).then(res => {
        if(res && (res.ok || res.type === 'opaque')){ cache.put(req, res.clone()); trimCache(TILES, TILE_MAX); }
        return res;
      }).catch(() => null);
      return hit || net || fetch(req);
    })
  );
});
