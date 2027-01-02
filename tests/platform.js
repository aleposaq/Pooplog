// node tests/platform.js [filter]   Storage, backup, first run, service worker and offline. Run tools/build.py first.
// Serves dist/ under /Pooplog/ with the 10 minute caching GitHub Pages uses. Chromium only: Safari has to be tried on a phone.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), only = process.argv[2] && new RegExp(process.argv[2]);
// The versions that were live before this storage and service worker, with the cache each one used
const DEPLOYED = [['f79c429', 'poop-log-2'], ['a761982', 'poop-log-3']];
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = d => {
  const m = {};
  const walk = (a, pre) => fs.readdirSync(a, { withFileTypes: true }).forEach(f => (f.isDirectory() ? walk(path.join(a, f.name), pre + f.name + '/') : (m[pre + f.name] = fs.readFileSync(path.join(a, f.name)))));
  walk(d, '');
  return m;
};
const now = read(dist);
let site = now, hits = [], down = false;
// The app with its insides reachable, only ever served at t.html
const open = h => Buffer.from(h.toString().replace(/\}\n<\/script>\n<\/body>/, '\nwindow.T={store,unpack,planRestore,sheetFile,cell,update,HOME,feedback,rows:()=>rows,tint};\n}\n</script>\n</body>'));
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  hits.push(q.url);
  if (down) return q.socket.destroy();
  let f = u.replace(/^\/Pooplog\//, '') || 'index.html';
  const body = f === 't.html' ? open(site['index.html']) : site[f];
  if (!u.startsWith('/Pooplog/') || !body) return r.writeHead(404).end();
  const tag = `"${sha(body).slice(0, 16)}"`, head = { 'content-type': type[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag: tag };
  if (q.headers['if-none-match'] === tag) return r.writeHead(304, head).end();
  r.writeHead(200, head).end(body);
});
// Another build of the same app: a visible change, fingerprinted the way tools/build.py does it
const variant = (name, base = now) => {
  const m = { ...base }, old = /const BUILD = '(\w+)'/.exec(base['sw.js'])[1], id = name.padEnd(8, '0');
  m['index.html'] = Buffer.from(base['index.html'].toString().replaceAll(old, id).replace('<title>Poop log', `<title>${name} Poop log`));
  m['icon-192.png'] = Buffer.concat([base['icon-192.png'], Buffer.from(name)]);
  m['sw.js'] = Buffer.from(base['sw.js'].toString().replaceAll(old, id).replace(sha(base['index.html']), sha(m['index.html'])).replace(sha(base['icon-192.png']), sha(m['icon-192.png'])));
  return m;
};
let failed = 0, passed = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ok = (name, got, want = true) => {
  const good = want instanceof RegExp ? want.test(got) : same(got, want);
  good ? passed++ : failed++;
  if (!good) console.log('FAIL ', name, `got ${JSON.stringify(got)}, wanted ${want instanceof RegExp ? want : JSON.stringify(want)}`);
};
const KEY = 'poop-log-v1', META = 'poop-log-meta';
const UA = {
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1',
  app: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
};
const E = (d, k = 4, more = {}) => ({ d: '2026-12-' + String(d).padStart(2, '0'), t: '08:00', k, ...more });
const five = { a1: E(1), a2: E(2, 3, { f: 'easy' }), a3: E(3, 5, { n: 'Coffee' }), a4: E(4), a5: E(5) };

(async () => {
  await new Promise(f => server.listen(0, f));
  const U = `http://localhost:${server.address().port}/Pooplog/`, b = await chromium.launch();
  const ctx = async ({ ua, app, sw = false, init, wel = true, ...o } = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true, locale: 'en-US', timezoneId: 'America/New_York', serviceWorkers: sw ? 'allow' : 'block', ...(ua ? { userAgent: UA[ua] } : {}), ...o });
    if (wel) await c.addInitScript(() => { try { localStorage.setItem('pl-welcomed', '1'); } catch {} });
    if (ua) await c.addInitScript(a => Object.defineProperty(navigator, 'standalone', { value: a }), !!app);
    if (init) await c.addInitScript(init);
    return c;
  };
  const page = async (c, at = 't.html') => {
    const p = await c.newPage();
    p.setDefaultTimeout(6000);
    p.errors = [];
    p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(U + at);
    return p;
  };
  const T = (p, s) => p.$eval(s, e => e.innerText.replace(/\s+/g, ' ').trim());
  const ls = (p, k = KEY) => p.evaluate(k => localStorage.getItem(k), k);
  const log = async p => JSON.parse(await ls(p));
  const ids = async p => Object.keys(await log(p)).sort();
  const settled = async p => { await p.waitForFunction(() => T.store.seen !== undefined || T.store.up); await p.evaluate(() => T.store.settle()); };
  const idb = (p, k = 'now') => p.evaluate(k => new Promise(f => { const q = indexedDB.open('poop-log', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const t = q.result.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => { q.result.close(); f(t.result); }; }; }), k);
  const spareIds = async p => Object.keys(JSON.parse((await idb(p)).text)).sort();
  const start = async (data = five, o) => { // a context whose log and spare both hold `data`
    const c = await ctx(o), p = await page(c);
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, typeof data === 'string' ? data : JSON.stringify(data)]);
    await p.reload(); await settled(p);
    return [c, p];
  };
  const noIdb = () => { const real = indexedDB.open; IDBFactory.prototype.open = function (...a) { if (sessionStorage.getItem('idb') === 'off') throw new Error('no'); if (sessionStorage.getItem('idb') === 'hang') return {}; return real.apply(this, a); }; };
  const test = async (name, f) => { if (only && !only.test(name)) return; const n = failed; down = false; site = now; try { await f(); } catch (e) { failed++; console.log('FAIL ', name, e.message.split('\n')[0]); } console.log(failed === n ? 'ok   ' : '---- ', name); };

  /* storage */
  await test('entries from the first version load unchanged and get a spare', async () => {
    const raw = JSON.stringify(five), [c, p] = await start(raw);
    ok('untouched', await ls(p), raw); ok('rows', await p.evaluate(() => T.rows().length), 5); ok('spare', (await idb(p)).text, raw); ok('no errors', p.errors, []);
    await c.close();
  });
  await test('the first version can read what this one writes', async () => {
    const old = execFileSync('git', ['show', DEPLOYED[1][0] + ':index.html'], { cwd: root });
    const [c, p] = await start(); const id = await p.evaluate(() => T.store.set(null, { d: '2026-12-20', t: '09:15', k: 2, n: 'new' }));
    site = { ...now, 'old.html': old }; const q = await page(c, 'old.html'); await q.waitForTimeout(300); await q.click('[data-t=hist]');
    await q.click('[data-t=today]');
    ok('same shape', (await log(q))[id], { d: '2026-12-20', t: '09:15', k: 2, n: 'new' });
    ok('every value is an entry', Object.values(await log(q)).every(v => v.d && v.t && v.k)); ok('old app starts', q.errors, []);
    await q.click('#gear'); ok('old app counts them', await T(q, '#sets'), /6 entries/);
    // and it deletes one, without knowing about the spare
    await q.evaluate(k => { const m = JSON.parse(localStorage.getItem(k)); delete m.a2; localStorage.setItem(k, JSON.stringify(m)); }, KEY);
    site = now; await p.reload(); await settled(p); ok('the old app’s delete stands', (await ids(p)).includes('a2'), false); ok('in the spare too', (await spareIds(p)).includes('a2'), false);
    await c.close();
  });
  await test('a bad entry and unknown fields survive writes and edits', async () => {
    const odd = { ...five, bad: { d: 'soon', t: '08:00', k: 4, n: 'keep me' }, nul: null, str: 'x', a1: E(1, 4, { mood: 7, tags: ['x'] }) }, [c, p] = await start(odd);
    ok('hidden', await p.evaluate(() => T.rows().length), 5);
    await p.evaluate(async () => { await T.store.set(null, { d: '2026-12-20', t: '09:15', k: 2 }); await T.store.set('a1', { d: '2026-12-01', t: '08:30', k: 6 }); await T.store.del('a4'); });
    const m = await log(p); ok('bad kept', m.bad, odd.bad); ok('null kept', m.nul, null); ok('string kept', m.str, 'x'); ok('fields kept', m.a1, { d: '2026-12-01', t: '08:30', k: 6, mood: 7, tags: ['x'] });
    await p.evaluate(async () => { const r = T.rows().find(r => r.id === 'a1'); await T.store.del('a1'); await T.store.set('a1', { d: r.d, t: r.t, k: r.k }); });
    ok('undo brings fields back', (await log(p)).a1.tags, ['x']); ok('in the backup', Object.keys(await p.evaluate(() => T.store.read())).includes('bad'));
    await p.click('#gear'); ok('said in Settings', await T(p, '#sets'), /3 entries can’t be shown/);
    await c.close();
  });
  await test('a missing log is put back from the spare', async () => {
    for (const all of [false, true]) {
      const [c, p] = await start(); await p.evaluate(([k, all]) => all ? localStorage.clear() : localStorage.removeItem(k), [KEY, all]); await p.reload(); await settled(p);
      ok('healed', await log(p), five); ok('says so', await T(p, '#cards'), /repaired.*5 entries/); await p.click('[data-card=off]'); ok('once', await T(p, '#cards'), ''); await c.close();
    }
  });
  await test('a damaged log is healed and its text kept', async () => {
    const raw = JSON.stringify(five);
    for (const bad of [raw.slice(0, 90), '{"a1":', 'null', '[]', '7', '', '\u0000\u0001garbage']) {
      const [c, p] = await start(); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, bad]); await p.reload(); await settled(p);
      ok('healed ' + bad.slice(0, 8), await log(p), five); ok('raw kept', await p.evaluate(() => T.store.hurt()), [bad]); await p.reload(); await settled(p); ok('kept once', (await p.evaluate(() => T.store.hurt())).length, 1); await c.close();
    }
  });
  await test('without a spare, every whole entry is read out of a damaged log', async () => {
    const c = await ctx({ init: noIdb }), p = await page(c), raw = JSON.stringify({ ...five, a6: E(6, 4, { n: 'brace } and "quote" {' }), a7: E(7) }).slice(0, -12);
    await p.evaluate(([k, v]) => { sessionStorage.setItem('idb', 'off'); localStorage.clear(); localStorage.setItem(k, v); }, [KEY, raw]); await p.reload(); await p.waitForTimeout(300);
    ok('saved', await ids(p), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']); ok('note intact', (await log(p)).a6.n, 'brace } and "quote" {'); ok('raw kept', await p.evaluate(() => T.store.hurt()), [raw]);
    await c.close();
  });
  await test('deleted entries never come back', async () => {
    let [c, p] = await start(); await p.evaluate(() => T.store.del('a3')); await settled(p); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(five).slice(0, 200)]); await p.reload(); await settled(p);
    ok('spare knew', await ids(p), ['a1', 'a2', 'a4', 'a5']); await c.close();
    [c, p] = await start(five, { init: noIdb }); // the spare misses the delete, then the log breaks
    await p.evaluate(async () => { sessionStorage.setItem('idb', 'off'); await T.store.del('a3'); await T.store.set(null, { d: '2026-12-21', t: '10:00', k: 4 }); await T.store.settle(); });
    ok('spare is behind', (await spareIds(await (async () => { await p.evaluate(() => sessionStorage.removeItem('idb')); return p; })())).includes('a3'));
    await p.evaluate(k => localStorage.removeItem(k), KEY); await p.reload(); await settled(p); ok('still deleted', await ids(p), ['a1', 'a2', 'a4', 'a5']); ok('gone from the spare', (await spareIds(p)).includes('a3'), false);
    await p.evaluate(() => T.store.set('a3', { d: '2026-12-03', t: '08:00', k: 5 })); await p.evaluate(k => localStorage.setItem(k, '{'), KEY); await p.reload(); await settled(p); ok('undone stays undone', (await ids(p)).includes('a3')); await c.close();
    [c, p] = await start(); await p.evaluate(() => { T.store.empty(); return T.store.settle(); }); await p.evaluate(k => localStorage.removeItem(k), KEY); await p.reload(); await settled(p); ok('deleting everything stands', await p.evaluate(() => T.rows().length), 0); await c.close();
  });
  await test('a spare that fell behind never overwrites the log', async () => {
    const [c, p] = await start(five, { init: noIdb }); await p.evaluate(async () => { sessionStorage.setItem('idb', 'off'); await T.store.set('b1', { d: '2026-12-22', t: '10:00', k: 4 }); await T.store.set('a1', { d: '2026-12-01', t: '08:00', k: 7 }); });
    await p.evaluate(() => sessionStorage.removeItem('idb')); await p.reload(); await settled(p); const m = await log(p); ok('kept', [m.b1.k, m.a1.k], [4, 7]); ok('spare caught up', JSON.parse((await idb(p)).text), m); ok('no repair notice', await T(p, '#cards'), ''); await c.close();
  });
  await test('a log that lost its last writes catches up from the spare', async () => {
    const [c, p] = await start(); const was = [await ls(p), await ls(p, META)]; await p.evaluate(async () => { await T.store.set('b1', { d: '2026-12-22', t: '10:00', k: 4 }); await T.store.del('a2'); await T.store.settle(); });
    await p.evaluate(([k, m, v]) => { localStorage.setItem(k, v[0]); localStorage.setItem(m, v[1]); }, [KEY, META, was]); await p.reload(); await settled(p); ok('caught up', await ids(p), ['a1', 'a3', 'a4', 'a5', 'b1']);
    await p.evaluate(() => T.store.set('b2', { d: '2026-12-23', t: '10:00', k: 4 })); await p.reload(); await settled(p); ok('and goes on', (await spareIds(p)).length, 6); await c.close();
  });
  await test('two windows', async () => {
    const [c, p] = await start(), q = await page(c); await settled(q);
    for (let i = 0; i < 4; i++) { await p.evaluate(i => T.store.set('p' + i, { d: '2026-12-10', t: '10:0' + i, k: 4 }), i); await q.evaluate(i => T.store.set('q' + i, { d: '2026-12-11', t: '10:0' + i, k: 4 }), i); }
    await p.evaluate(() => T.store.del('a1')); await q.waitForTimeout(400); ok('both see all', [await p.evaluate(() => T.rows().length), await q.evaluate(() => T.rows().length)], [12, 12]);
    await settled(p); await settled(q); ok('spare has all', (await spareIds(q)), await ids(p)); ok('nothing thrown', [...p.errors, ...q.errors], []); await c.close();
  });
  await test('a failed save rejects and changes nothing', async () => {
    const stub = () => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { const how = window.fail; if (!how || !k.startsWith('poop-log')) return real.call(this, k, v); if (how === 'mute') return; if (how === 'half' && k === 'poop-log-v1') { window.fail = 'half!'; real.call(this, k, v.slice(0, 20)); window.fail = ''; throw new Error('disk'); } throw new DOMException('full', 'QuotaExceededError'); }; };
    for (const how of ['full', 'mute', 'half']) {
      const [c, p] = await start(five, { init: stub }); const r = await p.evaluate(async h => { window.fail = h; const e = await T.store.set(null, { d: '2026-12-22', t: '10:00', k: 4 }).then(() => 'saved', () => 'rejected'); window.fail = ''; return e; }, how);
      ok(how, r, 'rejected'); ok(how + ' unchanged', await log(p), five);
      await p.click('#plus'); await p.click('#qmore'); await p.click('#k4'); await p.evaluate(h => (window.fail = h), how); await p.click('#save'); await p.waitForTimeout(300); ok(how + ' said so', await T(p, '#err'), /didn’t save/);
      await p.evaluate(() => (window.fail = '')); await p.click('#save'); await p.waitForTimeout(500); ok(how + ' then works', (await ids(p)).length, 6); await c.close();
    }
    const [c, p] = await start(); ok('not an entry', await p.evaluate(() => T.store.set(null, { d: 'x' }).then(() => 'saved', () => 'rejected')), 'rejected'); await c.close();
  });
  await test('a full disk while repairing loses neither copy', async () => {
    const stub = () => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (sessionStorage.getItem('full') && k.startsWith('poop-log')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; };
    const [c, p] = await start(five, { init: stub }); await p.evaluate(k => { localStorage.setItem(k, '{"a1":{'); sessionStorage.setItem('full', '1'); }, KEY); await p.reload(); await p.waitForTimeout(3000);
    ok('spare intact', await spareIds(p), Object.keys(five)); await p.evaluate(() => sessionStorage.removeItem('full')); await p.reload(); await settled(p); ok('healed once there is room', await log(p), five); await c.close();
  });
  await test('works with no spare, a hanging one, and one that returns later', async () => {
    const c = await ctx({ init: noIdb }), p = await page(c); await p.evaluate(() => sessionStorage.setItem('idb', 'hang')); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(five)]);
    let t = Date.now(); await p.reload(); await p.waitForFunction(() => T.rows().length === 5); ok('no wait when the log is fine', Date.now() - t < 1500); await c.close();
    const [d, q] = await start(five, { init: noIdb }); await q.evaluate(k => { sessionStorage.setItem('idb', 'hang'); localStorage.clear(); }, KEY); t = Date.now(); await q.reload(); await q.waitForFunction(() => T.store.up); ok('opens anyway', Date.now() - t < 3600);
    await q.evaluate(() => T.store.set('late', { d: '2026-12-24', t: '10:00', k: 4 })); await q.evaluate(() => sessionStorage.removeItem('idb')); await q.reload(); await settled(q); ok('both halves together', await ids(q), ['a1', 'a2', 'a3', 'a4', 'a5', 'late']); await d.close();
  });
  await test('blocked storage is explained', async () => {
    const c = await ctx({ wel: false, init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }) }), p = await page(c); await p.waitForTimeout(300);
    ok('said', await T(p, '#last'), /blocking storage/); ok('no errors', p.errors, []); await c.close();
  });
  await test('delete everything, undo, bring back, erase', async () => {
    const [c, p] = await start({ ...five, bad: { x: 1 } }), wipe = async () => { await p.click('#gear'); await p.click('#s4'); await p.click('#s5'); await p.waitForTimeout(400); };
    await p.click('#gear'); await p.click('#s4'); ok('asks', await T(p, '#sets'), /Delete everything\?.*Keep my log/); ok('nothing yet', (await ids(p)).length, 6); await p.click('[data-do=main]'); await p.click('[data-x] >> visible=true'); await p.waitForTimeout(300);
    await wipe(); ok('gone', await ls(p), '{}'); await p.click('#toast button'); ok('undo', (await ids(p)).length, 6);
    await wipe(); await p.evaluate(() => T.store.set('new', { d: '2026-12-24', t: '10:00', k: 4 })); await p.reload(); await settled(p); await p.click('#gear'); await p.click('[data-do=refill]'); await p.waitForTimeout(400); ok('back days later, with what came since', (await ids(p)).length, 7);
    await wipe(); await p.click('#gear'); await p.click('[data-do=burn]'); ok('one tap is not enough', await p.evaluate(() => !!T.store.bin())); await p.click('[data-do=burn]'); ok('erased', await p.evaluate(() => T.store.bin()), null);
    await p.evaluate(() => localStorage.setItem('poop-log-bin', JSON.stringify({ at: Date.now() - 31 * 864e5, n: 1, text: '{"a":{"d":"2026-01-01","t":"08:00","k":4}}' }))); ok('expires', await p.evaluate(() => [T.store.bin(), localStorage.getItem('poop-log-bin')]), [null, null]); await c.close();
  });

  /* backup */
  const file = x => ({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)) });
  const offer = async (p, x) => { await p.setInputFiles('#file', file(x)); await p.waitForTimeout(350); return T(p, '#sets'); };
  await test('backup and restore', async () => {
    const [c, p] = await start({ ...five, bad: { x: 1 } }); await p.click('#gear'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#s1')]), bk = JSON.parse(fs.readFileSync(await d.path()));
    ok('name', d.suggestedFilename(), /^poop-log-\d{4}-\d\d-\d\d\.json$/); ok('format', [bk.app, bk.format, Object.keys(bk.entries).length], ['poop-log', 2, 6]); ok('shows it', await T(p, '#s1'), /Saved/); await c.close();
    const e = await ctx(), q = await page(e); await settled(q); ok('preview', await offer(q, bk), /5 entries.*5 new 0 already here.*1 entry in the file/); ok('nothing yet', await ls(q), null); await q.click('#rgo'); await q.waitForTimeout(400); ok('restored', await log(q), five); ok('toast', await T(q, '#tw'), /5 entries restored/);
    ok('again adds nothing', await offer(q, bk), /Nothing to restore/); await q.click('#sets [data-x]'); await q.waitForTimeout(300);
    // old plain format, one new, one the same under another id, one edited here since
    await q.evaluate(() => T.store.set('a1', { d: '2026-12-01', t: '08:00', k: 1 })); ok('old format', await offer(q, { a1: E(1), zz: E(2, 3, { f: 'easy' }), n1: E(9), n2: E(9, 5) }), /2 new 2 already here.*1 entry has changed here/);
    await q.click('#rgo'); await q.waitForTimeout(400); const m = await log(q); ok('merged', [Object.keys(m).length, m.a1.k, 'zz' in m], [7, 1, false]); await q.click('#toast button'); ok('undo', (await ids(q)).length, 5); ok('undo keeps the rest', (await log(q)).a1.k, 1); await e.close();
  });
  await test('deleting everything twice loses nothing', async () => {
    const [c, p] = await start(five), wipe = async () => { await p.click('#gear'); await p.click('#s4'); await p.click('#s5'); await p.waitForTimeout(900); };
    await wipe(); ok('gone', await log(p), {}); await p.evaluate(() => T.store.set('later', { d: '2026-12-09', t: '09:00', k: 2 })); await wipe(); ok('gone again', await log(p), {});
    await p.click('#toast button'); await p.waitForTimeout(300); ok('undo brings back only the last lot', Object.keys(await log(p)), ['later']);
    await p.click('#gear'); await p.click('[data-do=refill]'); await p.waitForTimeout(900); ok('the first lot is still there to bring back', Object.keys(await log(p)).sort(), ['a1', 'a2', 'a3', 'a4', 'a5', 'later']); await c.close();
  });
  await test('bad files are refused in plain words', async () => {
    const c = await ctx(), p = await page(c); await settled(p);
    for (const [x, want] of [['hello', /isn’t a Poop log backup/], [[1, 2], /isn’t a Poop log backup/], [{ a: 1 }, /isn’t a Poop log backup/], [JSON.stringify({ app: 'poop-log', format: 2, entries: five }).slice(0, 150), /cut off or damaged/], [{ app: 'poop-log', format: 3, entries: {} }, /newer version/], [{ app: 'poop-log', format: 2, entries: {} }, /empty/]]) ok(String(want), await offer(p, x), want);
    ok('nothing written', await ls(p), null);
    const nasty = { ok: E(1, 4, { f: 'constructor', n: '<img src=x onerror=alert(1)>' }), '"><b>': E(2), feb: { d: '2026-02-31', t: '08:00', k: 4 }, hour: { d: '2026-02-01', t: '27:00', k: 4 }, half: { d: '2026-02-01', t: '07:00', k: '4' } };
    ok('sifted', await offer(p, nasty), /2 new/); await p.click('#rgo'); await p.waitForTimeout(400); const m = await log(p); ok('clean', m, { ok: { d: '2026-12-01', t: '08:00', k: 4, n: nasty.ok.n }, half: { d: '2026-02-01', t: '07:00', k: 4 } }); ok('no errors', p.errors, []); await c.close();
  });
  await test('spreadsheet export cannot run formulas', async () => {
    const [c, p] = await start({ a: E(1, 4, { n: '=HYPERLINK("http://x","y")' }), b: E(2, 4, { n: ' +1' }), c: E(3, 4, { n: '@SUM(A1)' }), d: E(4, 4, { n: 'a "quoted", note' }), e: E(5, 4, { n: '-2' }) });
    const s = await p.evaluate(() => T.sheetFile()), cells = s.split('\r\n').slice(1).map(l => l.split(',').slice(5).join(',')); ok('cells', cells, ['"\'=HYPERLINK(""http://x"",""y"")"', '"\' +1"', '"\'@SUM(A1)"', '"a ""quoted"", note"', '"\'-2"']); ok('opens as UTF-8', s.charCodeAt(0), 0xfeff); await c.close();
  });
  await test('the backup reminder is rare', async () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['m' + i, E((i % 28) + 1, 4)])), [c, p] = await start(many); ok('asks', await T(p, '#cards'), /Time for a backup/); await p.click('[data-card=off]'); ok('leaves', await T(p, '#cards'), ''); await p.reload(); await settled(p); ok('stays away', await T(p, '#cards'), '');
    await p.evaluate(() => { localStorage.removeItem('pl-off-backup'); localStorage.setItem('pl-backup', Date.now() - 40 * 864e5); localStorage.setItem('pl-backup-n', 25); }); await p.reload(); await settled(p); ok('not for a handful of new ones', await T(p, '#cards'), ''); await c.close();
  });

  /* first run */
  await test('first run', async () => {
    let c = await ctx({ ua: 'safari', wel: false }), p = await page(c); await p.waitForSelector('#hi[open]'); ok('in Safari', await T(p, '#hi'), /Home Screen.*Share.*Add to Home Screen.*Open as Web App/); await p.click('[data-hi=later]'); await p.waitForTimeout(400); ok('closes', await p.$eval('#hi', d => d.open), false); ok('card stays', await T(p, '#cards'), /Add Poop log to your Home Screen/); await p.reload(); await p.waitForTimeout(400); ok('once', await p.$eval('#hi', d => d.open), false); await c.close();
    c = await ctx({ ua: 'app', app: true, wel: false }); p = await page(c); await p.waitForSelector('#hi[open]'); ok('in the app', await T(p, '#hi'), /Ready when you are.*Start logging.*I have a backup/); ok('no install card', await T(p, '#cards'), '');
    await p.setInputFiles('#file', file(five)); await p.click('#rgo'); await p.waitForTimeout(700); ok('backup from the welcome', (await ids(p)).length, 5); ok('welcome is done', await p.$eval('#hi', d => d.open), false); await c.close();
    c = await ctx({ ua: 'app', app: true, wel: false }); p = await page(c); await p.click('[data-hi=start]'); await p.waitForTimeout(400); ok('remembered', await ls(p, 'pl-welcomed'), '1'); await c.close();
    c = await ctx({ ua: 'app', app: true, wel: false, init: `localStorage.getItem('${KEY}')||localStorage.setItem('${KEY}',${JSON.stringify(JSON.stringify(five))})` }); p = await page(c); await settled(p); ok('never with a log', [await p.$eval('#hi', d => d.open), await ls(p, 'pl-welcomed')], [false, '1']); await c.close();
    c = await ctx({ ua: 'safari', wel: false, init: `localStorage.getItem('${KEY}')||localStorage.setItem('${KEY}',${JSON.stringify(JSON.stringify(five))})` }); p = await page(c); await settled(p); ok('log in Safari', await T(p, '#cards'), /Bring your log to the app.*5 entries/); await p.click('[data-card=move]'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-hi=save]')]); ok('copy', Object.keys(JSON.parse(fs.readFileSync(await d.path())).entries).length, 5); await p.waitForTimeout(200); ok('next step', await T(p, '#hi'), /Saved\./); await c.close();
    c = await ctx({ wel: false }); p = await page(c); await settled(p); ok('not on other devices', await p.$eval('#hi', d => d.open), false); await c.close();
  });

  /* look and feel */
  await test('theme colour, resume and feedback', async () => {
    const [c, p] = await start(), tc = () => p.$$eval('meta[name=theme-color]', m => [...new Set(m.map(x => x.content))].join());
    ok('light', await tc(), '#f6a9bb'); await p.click('[data-t=hist]'); ok('page colour elsewhere', await tc(), '#fcf0f3'); await p.click('[data-t=today]'); await p.click('#gear'); await p.click('[data-h=dark]'); await p.click('#sets [data-x]'); await p.waitForTimeout(1000); ok('chosen theme', await tc(), '#4a2231'); await p.reload(); await p.waitForTimeout(200); ok('remembered', await tc(), '#4a2231');
    ok('feedback is safe', await p.evaluate(() => { localStorage.setItem('pl-sound', '1'); const t = performance.now(); window.AudioContext = class { constructor() { throw new Error('no'); } }; navigator.vibrate = () => { throw new Error('no'); }; T.feedback.tap(); T.feedback.done(); T.feedback.warn(); return performance.now() - t < 20; })); ok('silent', p.errors, []); await c.close();
    const d = await ctx({ init: `localStorage.setItem('${KEY}',${JSON.stringify(JSON.stringify(five))})` }), q = await d.newPage(); await q.clock.install({ time: new Date('2027-01-28T22:00:00-05:00') }); await q.goto(U + 't.html'); await q.waitForTimeout(300); await q.click('[data-t=hist]');
    const hide = h => q.evaluate(h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, h); await hide(true); await q.clock.setSystemTime(new Date('2027-02-02T07:30:00-05:00')); await hide(false); await q.waitForTimeout(100);
    ok('opens on today', await T(q, '#date'), /February 2/); await q.click('[data-t=hist]'); ok('this month', await T(q, '#month'), 'February 2027'); await d.close();
  });

  /* service worker */
  const title = p => p.title();
  const names = p => p.evaluate(() => caches.keys());
  const bg = (p, h) => p.evaluate(h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  const A = variant('aaa'), B = variant('bbb');
  const until = (p, want) => p.waitForFunction(w => document.title.startsWith(w), want, { timeout: 8000 }).then(() => p.waitForTimeout(300));
  const fetchNew = p => p.evaluate(() => navigator.serviceWorker.getRegistration().then(async r => { await r.update(); for (let i = 0; i < 80 && !r.waiting; i++) await new Promise(f => setTimeout(f, 50)); }));
  const active = p => p.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  await test('offline from the first visit', async () => {
    site = A; const c = await ctx({ sw: true }), p = await page(c, ''); await active(p); await p.waitForTimeout(300); down = true; await p.reload(); await p.waitForTimeout(300); ok('opens', await title(p), /aaa/); ok('font', await p.evaluate(() => document.fonts.load('20px Fredoka').then(f => f.length)), 1);
    await p.goto(U + '?from=home'); ok('with a query', await title(p), /aaa/); await p.goto(U + 'index.html'); ok('by name', await title(p), /aaa/); down = false; await c.close();
  });
  for (const [rev, cache] of DEPLOYED) await test('upgrade from ' + rev, async () => {
    const old = f => execFileSync('git', ['show', `${rev}:${f}`], { cwd: root, maxBuffer: 1e8 }); site = { ...now, 'index.html': old('index.html'), 'sw.js': old('sw.js'), 'manifest.webmanifest': old('manifest.webmanifest') };
    const c = await ctx({ sw: true }), p = await page(c, ''); await active(p); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(five)]); await p.reload(); await p.waitForTimeout(400); ok('old cache', await names(p), [cache]);
    site = A; await p.reload(); for (let i = 0; i < 80 && (await names(p)).join() !== 'poop-log-v-aaa00000'; i++) await p.waitForTimeout(100); ok('new page on the next launch', await title(p), /aaa/); ok('new cache only', await names(p), ['poop-log-v-aaa00000']); ok('entries', Object.keys(await log(p)).length, 5); ok('no errors', p.errors, []); await p.click('#gear'); ok('no update offered when there is none', /update is ready/.test(await T(p, '#sets')), false); await p.click('#sets [data-x]'); await p.waitForTimeout(900);
    down = true; await p.reload(); await p.waitForTimeout(300); ok('offline', await title(p), /aaa/); down = false;
    site = B; await p.reload(); await fetchNew(p); ok('no flash while in use', await title(p), /aaa/); await bg(p, true); await until(p, 'bbb'); ok('and the one after', await title(p), /bbb/); await c.close();
  });
  await test('a new build waits for a quiet moment, then arrives whole', async () => {
    site = A; const c = await ctx({ sw: true }), p = await page(c, ''); await active(p); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(300); await p.click('[data-t=hist]'); await p.click('[data-t=today]'); await p.click('#plus'); await p.click('#qmore'); await p.click('#k4'); await p.fill('#nt', 'half written');
    site = B; await fetchNew(p); ok('still the old page', await title(p), /aaa/); ok('both stored', (await names(p)).sort(), ['poop-log-v-aaa00000', 'poop-log-v-bbb00000']);
    await bg(p, true); await p.waitForTimeout(500); ok('not while logging', [/aaa/.test(await title(p)), await p.inputValue('#nt')], [true, 'half written']); await bg(p, false); await p.click('#log [data-x]'); await p.waitForTimeout(900); await bg(p, true); await p.waitForTimeout(400); ok('not while it can still be reopened', await title(p), /aaa/); await bg(p, false); await p.waitForTimeout(6800);
    await p.click('#gear'); ok('offered in Settings', await T(p, '#sets'), /An update is ready Restart/); await p.click('#sets [data-x]'); await p.waitForTimeout(900);
    await bg(p, true); await until(p, 'bbb'); ok('in place while away', await title(p), /bbb/); ok('old build cleared', await names(p), ['poop-log-v-bbb00000']);
    const mix = await p.evaluate(async () => { const t = await (await fetch('icon-192.png')).arrayBuffer(); return new TextDecoder().decode(t.slice(-3)); }); ok('assets match', mix, 'bbb'); await c.close();
  });
  await test('Restart in Settings, with a second window open', async () => {
    site = A; const c = await ctx({ sw: true }), p = await page(c, ''); await active(p); await p.waitForTimeout(300); const q = await page(c, ''); await q.click('#plus'); await q.click('#qmore'); await q.fill('#nt', 'other window'); await p.click('[data-t=today]');
    site = B; await fetchNew(p); await p.click('#gear'); await p.click('[data-do=update]'); await until(p, 'bbb'); ok('restarted', await title(p), /bbb/); ok('the other one is left alone', await q.inputValue('#nt'), 'other window'); await q.click('#log [data-x]'); await q.waitForTimeout(7600); await bg(q, true); await until(q, 'bbb'); ok('until it is free', await title(q), /bbb/); await c.close();
  });
  await test('a half published build is not used', async () => {
    site = A; const c = await ctx({ sw: true }), p = await page(c, ''); await active(p); await p.waitForTimeout(300); site = { ...A, 'sw.js': B['sw.js'] }; await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())).catch(() => {}); await p.waitForTimeout(600); ok('refused', await names(p), ['poop-log-v-aaa00000']); await p.reload(); await p.waitForTimeout(300); ok('old one whole', await title(p), /aaa/);
    site = B; await fetchNew(p); await p.reload(); await p.waitForTimeout(1600); if (/aaa/.test(await title(p))) await bg(p, true); await until(p, 'bbb'); ok('picked up when complete', await title(p), /bbb/);
    hits = []; site = variant('ccc', { ...B }); site['icon-192.png'] = B['icon-192.png']; site['sw.js'] = Buffer.from(site['sw.js'].toString().replace(/("icon-192.png": ")\w+/, '$1' + sha(B['icon-192.png']))); await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForTimeout(600); ok('downloads only what changed', hits.filter(h => h.includes('?v=')).length, 1); await c.close();
  });
  site = now; await b.close(); server.close(); console.log(failed ? `${failed} FAILED, ${passed} passed` : `ALL PASSED (${passed} checks)`); process.exit(failed ? 1 : 0);
})();
