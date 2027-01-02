/* Built by tools/build.py, which fills in the two lines below. Edit src/sw.js, not the copy at the root.
   One build = one cache. Every file is checked against its fingerprint before the build is used, so a page never meets files from
   another build, even while GitHub Pages is halfway through publishing one. */
const BUILD = 'c82d0415';
const FILES = {
 "./": "447781d7f91098d06f45497649e398111966f3f061509a69b9ef542ebc402318",
 "fredoka.woff2": "86313f9d6424c30fbae897fa1d0a25214d8639da873ae3ecb9791ab3d8604e69",
 "icon-180.png": "04677768b924d473bbf29083202df3592f51c374e6d1e34230224e3f2cae7b7d",
 "icon-192.png": "11cab5c8bc3fbc72d188357477659070a1ed32e42c9c6d9665dbf60fec3b1d98",
 "icon.png": "c9130cdd47e49efd15d8779391eb5eeb5ec7a92e20701837e5e217b667cfec04",
 "manifest.webmanifest": "80c492b42a5b76bf59b28e73dbe877a3ca0792826142f537ac42744184e5ccd8"
};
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
