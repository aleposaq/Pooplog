/* Built by tools/build.py, which fills in the two lines below. Edit src/sw.js, not the copy at the root.
   One build = one cache. Every file is checked against its fingerprint before the build is used, so a page never meets files from
   another build, even while GitHub Pages is halfway through publishing one. */
const BUILD = '%BUILD%';
const FILES = /*%FILES%*/ {};
const CACHE = 'poop-log-v-' + BUILD;
const print = async b =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');

async function get(path, want) {
  const have = await caches.match(path); // unchanged since the last build?
  if (have) {
    const b = await have.clone().arrayBuffer();
    if ((await print(b)) === want) return have;
  }
  // The query and "reload" get past the 10 minutes that GitHub Pages lets browsers and its own servers keep a file
  const r = await fetch(`${path}?v=${BUILD}`, { cache: 'reload' });
  const b = r.ok && (await r.arrayBuffer());
  if (!b || (await print(b)) !== want) throw new Error(path + ' is not from this build');
  return new Response(b, { headers: { 'content-type': r.headers.get('content-type') || '' } });
}
self.addEventListener('install', e =>
  e.waitUntil(
    (async () => {
      const all = await Promise.all(Object.entries(FILES).map(async ([p, want]) => [p, await get(p, want)]));
      const c = await caches.open(CACHE);
      await Promise.all(all.map(([p, r]) => c.put(p, r)));
      // The first versions of the app cannot ask for the switch, so take over from them straight away
      if ((await caches.has('poop-log-2')) || (await caches.has('poop-log-3'))) await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter(k => k.startsWith('poop-log-') && k !== CACHE);
      await Promise.all(old.map(k => caches.delete(k)));
      await self.clients.claim();
      (await self.clients.matchAll()).forEach(c => c.postMessage({ build: BUILD }));
    })(),
  ),
);
// The page says when it is a good moment to switch to a new build
self.addEventListener('message', e => {
  if (e.data === 'go') self.skipWaiting();
});
self.addEventListener('fetch', e => {
  const q = e.request,
    scope = self.registration.scope;
  if (q.method !== 'GET' || !q.url.startsWith(scope)) return;
  const name = q.url.slice(scope.length).replace(/[?#].*$/, ''),
    path = name === '' || name === 'index.html' ? './' : name;
  if (!Object.hasOwn(FILES, path)) return;
  e.respondWith(
    caches
      .open(CACHE)
      .then(c => c.match(path))
      .then(r => r || fetch(q)),
  );
});
