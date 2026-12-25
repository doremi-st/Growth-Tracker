// Lets the page open with no internet. It keeps copies of this folder's own files and nothing else:
// measurements and photos are in localStorage, which a service worker can't reach.
// The page itself is always asked for from the internet first, so a new version shows the next time it opens online.
const CACHE = 'growth-tracker-1';
const FILES = ['./', 'manifest.webmanifest', 'dm-sans.woff2', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const ROOT = new URL('./', self.location).href;
const WAIT = 4000; // on a slow connection, show the saved copy after this long

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));

// Caches are shared by every page on this site, so only this page's own old ones are removed.
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('growth-tracker-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), url = u.origin + u.pathname;
  if (e.request.method !== 'GET') return;
  const page = url === ROOT || url === ROOT + 'index.html', key = page ? ROOT : url;
  if (!page && !FILES.some(f => f !== './' && ROOT + f === url)) return;

  const fresh = (async () => {
    const r = await fetch(key, { cache: 'no-cache' });
    if (!r.ok || new URL(r.url).href !== key) throw Error('not usable');
    await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  })();
  const kept = async () => (await caches.open(CACHE)).match(key);
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    if (!page) return (await kept()) || fresh;
    const late = new Promise(ok => setTimeout(ok, WAIT)).then(kept);
    try { return (await Promise.race([fresh, late])) || await fresh; }
    catch { return (await kept()) || Response.error(); }
  })());
});
