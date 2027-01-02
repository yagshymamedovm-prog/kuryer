/* =====================================================================
 * SARGA KURYE SERVICE WORKER v5.9 (kurye-sw.js)
 * Otomatik Sessiz Güncelleme (Tekrar PWA Kurulumu Gerekmez) + Çevrimdışı Harita
 * ===================================================================== */
const CACHE_VERSION = 'sarga-kurye-v6.2';
const TILE_CACHE = 'sarga-map-tiles-v1';
const MAX_TILES = 600;

const APP_SHELL = [
  './',
  './index.html',
  './kurye.html',
  './sarga-bridge.js',
  './sarga-panel-chat.js',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache =>
      Promise.allSettled(
        APP_SHELL.map(url =>
          fetch(url, { cache: 'no-store' })
            .then(res => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(k => k !== CACHE_VERSION && k !== TILE_CACHE)
            .map(k => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function trimTileCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > MAX_TILES) {
      const excess = keys.slice(0, keys.length - MAX_TILES);
      await Promise.all(excess.map(k => cache.delete(k)));
    }
  } catch {}
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = req.url;
  if (!url.startsWith('http://') && !url.startsWith('https://')) return;

  // Never intercept Supabase API/Auth/Realtime or SW script itself
  if (url.includes('supabase.co') || url.endsWith('/kurye-sw.js')) return;

  // 1) Map tiles (OSM & Carto dark): Cache-first for offline map support
  if (url.includes('tile.openstreetmap.org') || url.includes('basemaps.cartocdn.com')) {
    event.respondWith(
      caches.open(TILE_CACHE).then(cache =>
        cache.match(req).then(cached => {
          if (cached) return cached;
          return fetch(req)
            .then(netRes => {
              if (netRes && (netRes.ok || netRes.type === 'opaque')) {
                cache.put(req, netRes.clone()).then(() => trimTileCache(cache)).catch(() => {});
              }
              return netRes;
            })
            .catch(() => new Response('', { status: 404 }));
        })
      )
    );
    return;
  }

  // 2) Static CDN libraries & fonts: Stale-while-revalidate (instant load at 256 kbit/s)
  if (
    url.includes('cdn.jsdelivr.net') ||
    url.includes('fonts.googleapis.com') ||
    url.includes('fonts.gstatic.com')
  ) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(cache =>
        cache.match(req).then(cached => {
          const netFetch = fetch(req)
            .then(netRes => {
              if (netRes && (netRes.ok || netRes.type === 'opaque')) {
                cache.put(req, netRes.clone()).catch(() => {});
              }
              return netRes;
            })
            .catch(() => cached);
          return cached || netFetch;
        })
      )
    );
    return;
  }

  // 3) Same-origin app files (HTML & sarga-bridge.js): Always Network-First (no-cache) so updates arrive seamlessly!
  if (url.startsWith(self.location.origin)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then(netRes => {
          if (netRes && netRes.ok) {
            const copy = netRes.clone();
            caches.open(CACHE_VERSION).then(c => c.put(req, copy)).catch(() => {});
          }
          return netRes;
        })
        .catch(() =>
          caches.match(req).then(cached => {
            if (cached) return cached;
            if (req.mode === 'navigate') {
              return caches.match('./sarga-kurye.html').then(r => r || caches.match('./kurye.html'));
            }
            return new Response('', { status: 503 });
          })
        )
    );
  }
});
