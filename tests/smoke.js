// node tests/smoke.js [outDir]  Builds nothing: run tools/build.py first. Serves dist/ and exercises every main flow.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist'), out = process.argv[2] || path.join(__dirname, '../shots');
fs.mkdirSync(out, { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
});
let failed = 0;
const ok = (name, got, want) => {
  const good = want instanceof RegExp ? want.test(got) : got === want;
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, wanted ${want}`);
};
// 200 days of repeatable entries in the saved format {id: {d, t, k, f?, n?}}
const seed = () => {
  const m = {}; let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, n = new Date();
  for (let i = 0; i < 200; i++) {
    const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() - i), c = i < 1 ? 1 : R() < 0.15 ? 0 : R() < 0.6 ? 1 : R() < 0.8 ? 2 : 3;
    for (let j = 0; j < c; j++) {
      const h = i < 1 ? 8 : R() < 0.6 ? 7 + Math.floor(R() * 3) : 11 + Math.floor(R() * 11);
      m['x' + i + 'a' + j] = { d: d.toLocaleDateString('en-CA'), t: String(h).padStart(2, '0') + ':' + String(Math.floor(R() * 60)).padStart(2, '0'),
        k: [1, 2, 3, 3, 4, 4, 4, 4, 5, 6, 7][Math.floor(R() * 11)], ...(R() < 0.3 ? { f: ['easy', 'strained', 'urgent'][Math.floor(R() * 3)] } : {}), ...(R() < 0.1 ? { n: 'Coffee <b>first</b>' } : {}) };
    }
  }
  localStorage.setItem('poop-log-v1', JSON.stringify(m));
};
module.exports = { seed };
if (require.main === module) (async () => {
  await new Promise(f => server.listen(0, f));
  const U = `http://localhost:${server.address().port}/`, b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true, locale: 'en-US', timezoneId: 'America/New_York' });
  await c.addInitScript(() => localStorage.setItem('pl-welcomed', '1')); // first-run screens are tested on their own
  const p = await c.newPage(); p.setDefaultTimeout(6000);
  await p.clock.install({ time: new Date('2027-03-17T20:00:00-04:00') });
  p.on('pageerror', e => ok('page error', e.message, '')); p.on('console', m => m.type() === 'error' && ok('console error', m.text(), ''));
  const T = s => p.$eval(s, e => e.innerText.replace(/\s+/g, ' ').trim()), go = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(450); };
  const shot = (n, full) => p.screenshot({ path: path.join(out, n + '.png'), fullPage: !!full });
  await p.goto(U); await p.waitForTimeout(500); await shot('today-empty');
  await p.click('#plus'); await p.waitForTimeout(400); await p.click('#qmore'); await p.waitForTimeout(600); await p.click('#save'); ok('needs a consistency', await T('#err'), /Pick a consistency/);
  await p.click('#k4'); await p.click('[data-f=easy]'); await p.fill('#nt', 'Coffee <b>x</b>'); await p.waitForTimeout(300); await shot('log-sheet'); await p.click('#save');
  await p.waitForTimeout(4500); ok('logged', await T('#today'), '1'); ok('note is text', await T('#tlist'), /Coffee <b>x<\/b>/); ok('first of the year', await T('#tw'), /First one of 2027/);
  await p.click('#tlist [data-id]'); await p.waitForTimeout(500); await p.click('#k2'); await p.click('#save'); await p.waitForTimeout(600); ok('edited', await T('#tlist'), /Lumpy/);
  await p.click('#tlist [data-id]'); await p.waitForTimeout(500); await p.click('#del'); await p.waitForTimeout(700); ok('deleted', await T('#today'), '0');
  await p.click('#toast button'); await p.waitForTimeout(400); ok('undone', await T('#today'), '1');
  await p.evaluate(seed); await p.reload(); await p.waitForTimeout(600); ok('seeded', await T('#today'), '1'); await shot('today', 1);
  await go('hist'); await p.click('#prev'); await p.waitForTimeout(500); ok('previous month', await T('#month'), 'February 2027'); await shot('history', 1);
  await p.click('[data-d="2027-02-15"]'); await p.waitForTimeout(200); ok('day filter', await T('#hlist'), /Feb 15/);
  await go('ins'); await p.waitForTimeout(500); await shot('insights', 1);
  for (const r of [7, 30, 90, 365]) { await p.click(`[data-r="${r}"]`); await p.waitForTimeout(200); ok(`insights ${r}`, await T('#ins'), /on average/); }
  await go('wrap'); await shot('wrapped', 1); await p.click('[data-w=month]'); await p.waitForTimeout(1200); ok('Wrapped opens', await T('#wname'), 'March 2027'); await shot('wrapped-card'); await p.click('#close'); await p.waitForTimeout(400);
  await go('today'); await p.click('#gear'); await p.waitForTimeout(500); await shot('settings');
  let [d] = await Promise.all([p.waitForEvent('download'), p.click('#s1')]); const bk = path.join(out, 'backup.json'); await d.saveAs(bk);
  ok('backup has every entry', Object.values(JSON.parse(fs.readFileSync(bk)).entries ?? JSON.parse(fs.readFileSync(bk))).filter(x => x && x.d).length, await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('poop-log-v1'))).length));
  await p.evaluate(() => localStorage.setItem('poop-log-v1', '{}'));
  await p.setInputFiles('#file', bk); await p.click('#rgo'); await p.waitForTimeout(900); ok('restored', await T('#tw'), /restored/);
  await p.emulateMedia({ colorScheme: 'dark' });
  for (const t of ['today', 'hist', 'ins', 'wrap']) { await go(t); await shot(t + '-dark', 1); }
  for (const w of [320, 375, 430, 768]) { await p.setViewportSize({ width: w, height: 700 }); for (const t of ['today', 'hist', 'ins', 'wrap']) { await go(t); ok(`no sideways scroll ${w} ${t}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); } }
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500); await c.setOffline(true); await p.reload(); await p.waitForTimeout(500); await go('today'); ok('works offline', await T('#today'), '1');
  await b.close(); server.close(); console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
})();
