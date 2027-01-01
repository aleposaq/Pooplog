// node tests/insights.js   Run tools/build.py first. Checks the Insights numbers in dist/ against a second, plainer calculation on random logs
// and hand-worked cases, then the findings, the charts under a finger, the labels, and the speed.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist');
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
// The app keeps its names private. The copy served here adds one line that lets the tests call them.
const HOOK = '\nwindow.T = { analyse, tips, dur, feedback, set: r => { rows = r; }, go, draw: () => drawIns(), span: n => { span = n; } };\n}\n</script>';
const server = http.createServer((q, r) => {
  const u = q.url.split('?')[0], f = path.join(root, u === '/' ? 'index.html' : u);
  if (u === '/sw.js' || !f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  let b = fs.readFileSync(f);
  if (u === '/') { const s = b.toString(), i = s.lastIndexOf('}\n</script>'); b = s.slice(0, i) + HOOK + s.slice(i + 11); }
  r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }).end(b);
});
let failed = 0, passed = 0;
const ok = (name, got, want) => {
  const good = want instanceof RegExp ? want.test(got) : typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want);
  good ? passed++ : failed++;
  console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, wanted ${typeof want === 'function' ? want : want instanceof RegExp ? want : JSON.stringify(want)}`);
};

/* ---- runs in the page ---- */
const inPage = () => {
  const two = n => String(n).padStart(2, '0');
  // Repeatable random numbers.
  window.rng = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const iso = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  window.ago = i => { const n = new Date(); return iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - i, 12)); };
  window.log = list => list.map(([d, t, k = 4, f, n], i) => ({ id: 'a' + i, d, t, k, ...(f ? { f } : {}), ...(n ? { n } : {}) }));
  window.random = (seed, days, rate) => {
    const R = rng(seed), out = [];
    for (let i = days; i >= 0; i--) {
      let c = 0; for (let j = 0; j < 4; j++) if (R() < rate / 4) c++;
      if (i === days) c = Math.max(1, c);
      for (let j = 0; j < c; j++) out.push([ago(i), `${two(Math.floor(R() * 24))}:${two(Math.floor(R() * 60))}`, 1 + Math.floor(R() * 7), R() < 0.5 ? ['easy', 'strained', 'urgent'][Math.floor(R() * 3)] : '']);
    }
    return log(out.sort(() => R() - 0.5));
  };
  // The second calculation: walk the calendar one day at a time with text dates only, and count by filtering.
  window.plain = (rows, sp, page) => {
    const n = new Date(), today = iso(n), at = (y, m, d) => iso(new Date(y, m, d, 12)), Y = n.getFullYear(), M = n.getMonth(), Dd = n.getDate();
    const step = (d, k) => { const [a, b, c] = d.split('-').map(Number); return at(a, b - 1, c + k); };
    const list = (a, b) => { const o = []; for (let d = a; d <= b; d = step(d, 1)) o.push(d); return o; };
    let s, e, ps, pe;
    if (sp === 365) {
      s = at(Y, M - 11 - 12 * page, 1); e = page ? at(Y, M + 1 - 12 * page, 0) : today;
      ps = `${+s.slice(0, 4) - 1}${s.slice(4)}`;
      pe = page ? step(s, -1) : `${+e.slice(0, 4) - 1}${e.slice(4) === '-02-29' ? '-02-28' : e.slice(4)}`;
    } else { e = at(Y, M, Dd - sp * page); s = step(e, 1 - sp); ps = step(s, -sp); pe = step(s, -1); }
    const all = [...rows].sort((a, b) => (a.d + a.t < b.d + b.t ? -1 : a.d + a.t > b.d + b.t ? 1 : 0)), first = all[0].d,
      L = all.filter(r => r.d >= s && r.d <= e), B = first <= ps ? all.filter(r => r.d >= ps && r.d <= pe) : null;
    let days = list(s, e).filter(d => d >= first && d < today); if (!days.length) days = [today];
    const on = d => L.filter(r => r.d === d).length, cnt = days.map(on), g = x => [x.filter(r => r.k <= 2).length, x.filter(r => r.k === 3 || r.k === 4).length, x.filter(r => r.k >= 5).length];
    const wk = d => new Date(d + 'T12:00:00').getDay(), when = r => new Date(`${r.d}T${r.t}:00`).getTime(), gaps = [];
    all.forEach((r, i) => { if (i && L.includes(r)) gaps.push(when(r) - when(all[i - 1])); }); gaps.sort((a, b) => a - b);
    const h = gaps.length / 2, sum = a => a.reduce((x, y) => x + y, 0);
    return {
      n: L.length, days: days.length, avg: sum(cnt) / days.length, pavg: B ? B.length / list(ps, pe).length : null, g: g(L), pg: B ? g(B) : null,
      kinds: [1, 2, 3, 4, 5, 6, 7].map(k => L.filter(r => r.k === k).length), hrs: [...Array(24)].map((_, i) => L.filter(r => +r.t.split(':')[0] === i).length),
      wd: [0, 1, 2, 3, 4, 5, 6].map(w => { const x = days.filter(d => wk(d) === w); return x.length ? sum(x.map(on)) / x.length : 0; }),
      active: cnt.filter(x => x).length, med: gaps.length ? (gaps[Math.ceil(h) - 1] + gaps[Math.floor(h)]) / 2 : 0, long: gaps.at(-1) || 0,
    };
  };
  window.same = (rows, sp, page) => {
    T.set(rows);
    const a = T.analyse(sp, page), b = plain(rows, sp, page), bad = [];
    for (const k in b) {
      const x = k === 'long' ? (a.long ? a.long[0] : 0) : a[k] ?? null, y = b[k];
      const eq = (p, q) => (Array.isArray(q) ? q.every((v, i) => eq(p[i], v)) : q === null ? p === null : Math.abs(p - q) < 1e-9);
      if (k === 'days' && !b.n) continue;
      if (b.n ? !eq(x, y) : k === 'n' && x !== 0) bad.push(`${k}: ${JSON.stringify(x)} not ${JSON.stringify(y)}`);
    }
    return bad.length ? [`${sp}/${page} ${bad.join('; ')}`] : [];
  };
};

(async () => {
  await new Promise(f => server.listen(0, f));
  const U = `http://localhost:${server.address().port}/`, b = await chromium.launch();
  const open = async ({ now, zone = 'America/New_York', locale = 'en-US', w = 390, scheme = 'light', calm = false } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: true, locale, timezoneId: zone, colorScheme: scheme, reducedMotion: calm ? 'reduce' : 'no-preference' });
    await c.addInitScript(() => localStorage.setItem('pl-welcomed', '1'));
    const p = await c.newPage(); p.setDefaultTimeout(6000);
    if (now) await p.clock.install({ time: new Date(now) });
    p.on('pageerror', e => ok('page error', e.stack, ''));
    await p.goto(U); await p.waitForFunction(() => window.T); await p.evaluate(inPage); p.done = () => c.close();
    return p;
  };
  const show = (p, rows, sp = 30) => p.evaluate(([r, s]) => { T.set(r); T.span(s); T.go('ins'); T.draw(); }, [rows, sp]);
  const text = (p, s) => p.$eval(s, e => e.innerText.replace(/\s+/g, ' ').trim());

  /* 1. Random logs against the plain calculation, on awkward days in awkward time zones. */
  let checks = 0;
  for (const [now, zone, why] of [
    ['2027-03-17T20:00:00-04:00', 'America/New_York', 'an ordinary evening'],
    ['2027-03-14T09:00:00-04:00', 'America/New_York', 'the morning the clocks went forward'],
    ['2027-11-07T23:30:00-05:00', 'America/New_York', 'the night the clocks went back'],
    ['2027-09-05T10:00:00-03:00', 'America/Santiago', 'a day that has no midnight'],
    ['2028-02-29T12:00:00+10:30', 'Australia/Lord_Howe', 'leap day, half-hour clock change'],
    ['2029-02-28T12:00:00Z', 'UTC', 'the year after a leap year'],
    ['2027-01-01T00:05:00+05:30', 'Asia/Kolkata', 'five past midnight on New Year’s Day'],
    ['2027-03-31T23:59:00+13:00', 'Pacific/Auckland', 'the last minute of a month'],
  ]) {
    const p = await open({ now, zone });
    const [n, bad] = await p.evaluate(() => {
      let n = 0; const bad = [];
      for (const [days, rate] of [[0, 1], [0, 4], [1, 1], [5, 1.2], [8, 0.5], [29, 1.1], [45, 0.2], [100, 1.3], [200, 0.9], [420, 1.4], [800, 0.6], [1100, 1.3]])
        for (let seed = 1; seed <= (days > 300 ? 1 : 5); seed++) {
          const rows = random(seed * 97 + days, days, rate);
          for (const sp of [7, 30, 90, 365]) for (const page of [0, 1, 2, 5]) { n++; bad.push(...same(rows, sp, page)); }
        }
      return [n, bad.slice(0, 3)];
    });
    checks += n; ok(`${n} windows agree on ${why} (${zone})`, bad, []);
    await p.done();
  }

  /* 2. Cases worked out by hand. Now is Wednesday March 17, 2027, 8 in the morning. */
  let p = await open({ now: '2027-03-17T08:00:00-04:00' });
  const calc = (list, sp, page = 0) => p.evaluate(([l, s, g]) => { T.set(log(l)); const a = T.analyse(s, g), r = x => x && +x.toFixed(4); return { n: a.n, avg: r(a.avg), pavg: r(a.pavg), days: a.days, active: a.active, med: a.med / 36e5, long: a.long ? a.long[0] / 36e5 : 0 }; }, [list, sp, page]);
  const daysOf = (from, to, t = '07:30') => { const o = []; for (let d = new Date(from + 'T12:00Z'); d <= new Date(to + 'T12:00Z'); d.setUTCDate(d.getUTCDate() + 1)) o.push([d.toISOString().slice(0, 10), t]); return o; };
  ok('once a day stays once a day before today’s', await calc(daysOf('2027-03-01', '2027-03-16'), 7), { n: 6, avg: 1, pavg: 1, days: 6, active: 6, med: 24, long: 24 });
  ok('an entry today adds to the count, not the average', await calc([...daysOf('2027-03-01', '2027-03-16'), ['2027-03-17', '07:00'], ['2027-03-17', '07:30']], 7), x => x.n === 8 && x.avg === 1 && x.days === 6);
  ok('a log that starts inside the range counts from there', await calc([['2027-03-10', '09:00'], ['2027-03-10', '21:00'], ['2027-03-15', '09:00']], 30), x => x.days === 7 && x.avg === 0.4286 && x.active === 2 && x.pavg === null);
  ok('one entry, today', await calc([['2027-03-17', '07:00']], 30), { n: 1, avg: 1, pavg: null, days: 1, active: 1, med: 0, long: 0 });
  ok('ten in one day', await calc(Array.from({ length: 10 }, (_, i) => ['2027-03-16', `1${i}:00`]), 7), { n: 10, avg: 10, pavg: null, days: 1, active: 1, med: 1, long: 1 });
  ok('8 PM to 8 PM over the clock change is 23 hours', (await calc([['2027-03-13', '20:00'], ['2027-03-14', '20:00']], 7)).long, 23);
  ok('a wait that began before the range counts where it ended', (await calc([['2027-03-01', '08:00'], ['2027-03-12', '08:00']], 7)).long, 264);
  ok('the page before has its own days', await calc([...daysOf('2027-02-01', '2027-03-10'), ...daysOf('2027-03-04', '2027-03-10', '19:00')], 7, 1), x => x.n === 14 && x.avg === 2 && x.days === 7 && x.pavg === 1);
  ok('no comparison unless the log covers all of it', (await calc(daysOf('2027-03-05', '2027-03-16'), 7)).pavg, null);
  ok('a year compares the same dates', await calc([...daysOf('2025-04-01', '2026-03-17'), ...daysOf('2026-03-18', '2026-03-31', '09:00'), ...daysOf('2026-03-18', '2026-03-31', '10:00'), ...daysOf('2026-04-01', '2027-03-16')], 365), x => x.avg === 1 && x.pavg === 1 && x.days === 350);
  ok('an entry dated tomorrow (after a flight) breaks nothing', await calc([['2027-03-18', '01:00']], 30), x => x.n === 0 && Number.isFinite(x.avg));
  ok('times between', await p.evaluate(() => [0, 1, 59, 59.7, 60, 90, 599, 2849, 2880, 5000].map(m => T.dur(m * 6e4))), ['under a minute', '1 min', '59 min', '1 hr', '1 hr', '1.5 hr', '10 hr', '47 hr', '2 days', '3.5 days']);

  /* 3. What is printed agrees with the numbers. */
  const rowsIn = k => p.$eval(`[data-k=${k}]`, d => { d.open = true; d.dispatchEvent(new Event('toggle')); return [...d.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.innerText)); });
  for (const sp of [7, 30, 90, 365]) {
    const want = await p.evaluate(s => { const r = random(5, 800, 1.2); T.set(r); T.span(s); T.go('ins'); T.draw(); const x = plain(r, s, 0); return { ...x, avg1: x.avg.toFixed(1).replace('.0', ''), from: x.pavg.toFixed(1).replace('.0', '') }; }, sp);
    await p.waitForTimeout(30);
    ok(`${sp}: average`, await text(p, '#i-o .i-big'), `${want.avg1} a day on average`);
    ok(`${sp}: logged and days with one`, await text(p, '.i-st'), new RegExp(`^${want.n} logged ${want.days < 10 ? `${want.active} of ${want.days}` : Math.round((want.active / want.days) * 100) + '%'} days with one`));
    const t = await rowsIn('often'), h = await rowsIn('when');
    ok(`${sp}: chart adds up`, [t.length, t.reduce((x, r) => x + +r.at(-1), 0)], [{ 7: 7, 30: 30, 90: 13, 365: 12 }[sp], want.n]);
    ok(`${sp}: hours add up`, h.slice(0, 12).map(r => +r[8]), want.hrs.reduce((x, v, i) => (i % 2 ? (x[i >> 1] += v) : x.push(v), x), []));
    ok(`${sp}: squares add up`, h.slice(0, 12).every(r => r.slice(1, 8).reduce((x, v) => x + +v, 0) === +r[8]), true);
    ok(`${sp}: weekday averages`, h[12].slice(1, 8).map(Number), x => x.every((v, i) => Number.isNaN(v) || Math.abs(v - want.wd[i]) <= 0.051));
    const g = (await text(p, '.i-lg')).match(/\d+/g).map(Number);
    ok(`${sp}: consistency`, g, want.n < 10 ? want.g : want.g.map(v => Math.round((100 * v) / want.n)));
    ok(`${sp}: kinds`, (await p.$$eval('.i-kinds b', e => e.map(x => +x.textContent))), want.kinds);
  }
  await show(p, await p.evaluate(() => log([...Array(28)].map((_, i) => [`2027-02-${String(i + 1).padStart(2, '0')}`, '09:00']).concat([...Array(16)].map((_, i) => [`2027-03-${String(i + 1).padStart(2, '0')}`, '09:00'])))), 365);
  ok('a month still running shows its average, not a short bar', (await rowsIn('often')).map(r => r.join(' ')), ['February 2027 1 28', 'March 2027, so far 1 16']);
  ok('and is marked', await text(p, '#i-often + .i-ax + .i-key').catch(() => text(p, '.i-key')), 'March so far');
  await p.done();

  /* 4. Findings: silence on noise, a voice when there is something to say, nothing from a handful. */
  p = await open({ now: '2027-03-17T20:00:00-04:00' });
  const noise = await p.evaluate(() => {
    const c = {}, N = 300, kind = t => (/often$/.test(t) ? 'often' : /typical range|than before/.test(t) ? 'kind' : /busiest|quietest|Weekends/.test(t) ? 'week' : /felt/.test(t) ? 'felt' : /your time/.test(t) ? 'time' : '');
    for (let i = 0; i < N; i++) { T.set(random(i + 1, 420, 1.2)); for (const sp of [7, 30, 90]) T.tips(T.analyse(sp)).forEach(x => { const k = kind(x[0]); if (k) c[sp + k] = (c[sp + k] || 0) + 1 / N; }); }
    return c;
  });
  ok('random logs rarely produce a finding', Object.entries(noise).filter(([, v]) => v > 0.08), []);
  console.log('     false findings:', Object.entries(noise).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join(', ') || 'none');
  const first = (list, sp) => p.evaluate(([l, s]) => { T.set(log(l)); return T.tips(T.analyse(s)); }, [list, sp]);
  const pattern = (days, f) => p.evaluate(([n, f]) => { const o = [], g = eval(f), R = rng(3); for (let i = n; i >= 0; i--) { const d = ago(i); g(i, new Date(d + 'T12:00').getDay(), R).forEach(x => o.push([d, ...x])); } return o; }, [days, String(f)]);
  ok('twice as often', (await first(await pattern(80, (i, w, R) => Array(i < 30 ? 2 : 1).fill(0).map((_, j) => [j ? '19:00' : '08:00'])), 30))[0], ['You’re going more often', '2 a day, compared with 1 in the 30 days before.']);
  ok('looser', (await first(await pattern(80, (i, w, R) => [['08:00', i < 30 && i % 2 ? 6 : 4], ['18:00', 4]]), 30))[0], ['Looser than before', '25% were soft, mushy or liquid, compared with 0% in the 30 days before.']);
  ok('a busy weekday', (await first(await pattern(80, (i, w) => (w === 1 ? [['08:00'], ['12:00'], ['19:00']] : [['08:00']])), 90))[0], ['Mondays are busiest', '3 a day on Mondays, compared with 1 on other days.']);
  ok('a usual time', (await first(await pattern(20, (i, w, R) => [['07:10'], ...(i % 2 ? [['15:00']] : [])]), 30)).map(x => x[0]).join(), /AM is your time/);
  ok('nothing from four entries', await first(daysOf('2027-03-10', '2027-03-13'), 30), []);
  ok('nothing from ten entries in a day', await first(Array.from({ length: 10 }, (_, i) => ['2027-03-17', `0${i}:00`]), 30), []);
  ok('every finding is a title and a sentence', await p.evaluate(() => { const bad = []; for (let i = 0; i < 60; i++) { T.set(random(i, 30 + i * 9, 0.4 + (i % 5) / 2)); for (const s of [7, 30, 90, 365]) for (const g of [0, 1, 3]) T.tips(T.analyse(s, g)).forEach(x => (x.length !== 2 || /NaN|undefined|null|Infinity|  /.test(x.join()) || !/[.]$/.test(x[1])) && bad.push(x)); } return bad; }), []);

  /* 5. Notes and feelings. */
  await show(p, log2(await pattern(120, (i, w, R) => [['08:00', i % 4 ? 4 : 6, i % 4 ? 'easy' : 'urgent', i % 4 ? (i % 9 ? '' : 'Travel') : ['Hot <img src=x onerror=window.pwned=1> sauce', 'hot sauce!', 'Hot sauces'][(i / 4) % 3]], ...(i % 3 ? [['18:00', 3, '']] : [])])), 30);
  const goes = await text(p, '.i-nt');
  ok('a word that goes with loose ones', goes, /“(hot sauce|hot|sauce)” \d+ times All were loose\. Without it, none\./);
  ok('a word that makes no difference', await text(p, '.i-same'), /^No clear difference with .*“travel” \(\d+( times)?\)/);
  ok('feelings by consistency', await text(p, '.i-mx'), /Firm 0 noted – – – Typical \d+ noted 100% 0% 0% Loose \d+ noted 0% 0% 100%/);
  await show(p, log2(await pattern(120, () => [['08:00', 4, '', '<img/src=x/onerror=window.pwned=1> zebra<b>crossing']])), 30);
  ok('notes stay text', await p.evaluate(() => [!!window.pwned, document.querySelectorAll('#ins img, #ins .i-nt b b').length]), [false, 0]);
  await show(p, log2([...(await pattern(60, () => [['08:00', 4]])), ...['2027-02-01', '2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05'].map(d => [d, '12:00', 7, 'urgent', 'oysters'])]), 90);
  ok('five notes are not a pattern', await text(p, '#iall'), x => !/oyster/.test(x));

  /* 6. Records, by hand. */
  await show(p, log2([...daysOf('2026-12-28', '2027-01-03'), ...daysOf('2027-02-01', '2027-02-04'), ['2027-02-04', '12:00'], ['2027-02-04', '22:00'], ['2027-03-16', '08:00'], ['2027-03-17', '08:00']]), 30);
  ok('records', await text(p, '.i-rec'), '7 days in a row Longest streak, Dec 28, 2026 – Jan 3, 2027 3 in one day Biggest day, Feb 4 6 in February 2027 Busiest month, 0.2 a day 39.4 days Longest wait, Feb 4 – Mar 16');
  await p.click('.i-rec li:nth-child(2) button'); ok('a record opens its day', [await text(p, '#month'), /Feb 4/.test(await text(p, '#hlist'))], ['February 2027', true]);

  /* 7. A finger on the chart. */
  const half = await p.evaluate(() => random(9, 200, 1.3));
  await show(p, half, 30); await p.waitForTimeout(500);
  await p.evaluate(() => { window.taps = 0; T.feedback.tap = () => window.taps++; });
  const cdp = await p.context().newCDPSession(p), touch = (k, x, y) => cdp.send('Input.dispatchTouchEvent', { type: k, touchPoints: x === undefined ? [] : [{ x, y }] });
  const centre = s => p.$eval(s, e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (const [s, ro] of [['#i-often', '#i-o'], ['#i-heat', '#i-w']]) {
    let r = await centre(s); const rest = await text(p, ro), y = r.y + r.h * 0.6;
    await p.evaluate(() => (window.taps = 0));
    await touch('touchStart', r.x + r.w * 0.3, y); await p.waitForTimeout(120);
    const a = await text(p, ro); ok(`${s} touching shows a value`, a !== rest && /poop/.test(a), true);
    for (let i = 1; i <= 10; i++) await touch('touchMove', r.x + r.w * (0.3 + i * 0.03), y);
    const c = await text(p, ro); ok(`${s} sliding moves it`, c !== a && c !== rest, true);
    ok(`${s} a tap for every step`, await p.evaluate(() => window.taps), n => n >= 3 && n <= 11);
    ok(`${s} nothing jumps`, Math.round((await p.$eval(s, e => e.getBoundingClientRect().y)) - r.y), 0);
    await touch('touchEnd'); await p.waitForTimeout(60); ok(`${s} letting go restores the summary`, await text(p, ro), rest);
    const y0 = await p.evaluate(() => scrollY); await touch('touchStart', r.x + r.w * 0.5, y);
    for (let i = 1; i <= 12; i++) { await touch('touchMove', r.x + r.w * 0.5 + 1, y - i * 14); await p.waitForTimeout(16); }
    await p.waitForTimeout(80); ok(`${s} a vertical swipe scrolls the page`, (await p.evaluate(() => scrollY)) - y0, d => d > 60); ok(`${s} and shows no value`, await text(p, ro), rest);
    await touch('touchEnd'); await p.waitForTimeout(400);
    r = await centre(s); await touch('touchStart', r.x + r.w * 0.5, r.y + r.h * 0.6); await touch('touchEnd'); await p.waitForTimeout(200);
    ok(`${s} a quick tap leaves time to read`, (await text(p, ro)) !== rest, true); await p.waitForTimeout(1700); ok(`${s} then restores`, await text(p, ro), rest);
  }
  /* 8. Keyboard and names. */
  await p.focus('#i-often'); await p.keyboard.press('ArrowLeft'); ok('arrow keys read bars', await p.getAttribute('#i-often', 'aria-valuetext'), /poops?\. Today, so far|poops?\. Tue, Mar 16/);
  await p.keyboard.press('Home'); ok('Home goes to the first', await p.getAttribute('#i-often', 'aria-valuetext'), /Feb 16/); await p.keyboard.press('Escape'); ok('Escape restores', await p.getAttribute('#i-often', 'aria-valuetext'), /on average/);
  await p.focus('#i-heat'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); ok('arrow keys read squares', await text(p, '#i-say'), /8 – 10 AM on \d Tuesdays/);
  ok('every control has a name', await p.$$eval('#t-ins button, #t-ins [tabindex], #t-ins summary', e => e.filter(x => !(x.getAttribute('aria-label') || x.textContent.trim())).length), 0);
  ok('targets are 44px', await p.$$eval('#t-ins button, #t-ins summary', e => e.filter(x => x.offsetParent && x.offsetHeight < 44).map(x => x.textContent)), []);

  /* 9. Paging. */
  await show(p, half, 30); ok('now has no later page', [await p.isDisabled('#inext'), await p.isVisible('#inow')], [true, false]);
  await p.click('#iprev'); ok('one page back', await text(p, '#iwhen'), 'Jan 17 – Feb 15 30 days'); ok('past tense', await text(p, '#ins'), x => !/You’re going|so far/.test(x));
  await p.click('#iprev'); await p.click('#iprev'); ok('across New Year', await text(p, '#iwhen'), 'Nov 18 – Dec 17 30 days, 2026');
  await p.click('[data-r="7"]'); ok('a new range keeps the day in view', await text(p, '#iwhen'), 'Dec 17 – 23 7 days, 2026');
  await p.click('[data-r="365"]'); ok('and back out to the year', await text(p, '#iwhen'), 'Apr 2026 – Mar 2027 Last 12 months'); ok('no page before the first entry', await p.isDisabled('#iprev'), true);
  await p.click('[data-r="7"]'); let steps = 0; while (!(await p.isDisabled('#iprev')) && steps < 60) { await p.click('#iprev'); steps++; } ok('pages end at the first entry', steps, 28);
  await p.click('#inow'); ok('Latest returns', await text(p, '#iwhen'), 'Mar 11 – 17 Last 7 days');
  await p.click('[data-r="30"]'); await p.click('[data-k=often] summary'); await p.click('#iprev'); ok('an open table stays open', await p.$$eval('[data-k=often][open] tbody tr', e => e.length), 30);
  await show(p, log2([['2027-03-17', '08:00'], ['2026-09-01', '08:00']]), 30); await p.click('#inow').catch(() => {}); await p.click('#iprev'); ok('an empty stretch says so', await text(p, '#ins'), /Nothing logged in this stretch/);
  await p.done();

  /* 10. Labels never touch, at any width, in any of these languages; nothing sticks out. */
  const hit = () => [...document.querySelectorAll('#ins .i-ax')].flatMap(a => { const A = a.getBoundingClientRect(), r = [...a.children].filter(e => e.style.visibility !== 'hidden').map(e => [e.getBoundingClientRect(), e.textContent]); return r.flatMap(([x, t], i) => (x.left < A.left - 1 || x.right > A.right + 1 || (r[i + 1] && x.right + 3 > r[i + 1][0].left) ? [t] : [])).concat(r.length < 3 ? ['too few: ' + r.length] : []); });
  for (const locale of ['en-US', 'de-DE', 'ja-JP', 'fi-FI']) {
    p = await open({ now: '2027-03-17T20:00:00-04:00', locale }); const bad = [];
    for (const w of [320, 350, 375, 390, 430, 600, 768]) { await p.setViewportSize({ width: w, height: 800 }); for (const sp of [7, 30, 90, 365]) { await show(p, half, sp); (await p.evaluate(hit)).forEach(t => bad.push(`${w}/${sp} ${t}`)); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(`${w}/${sp} scrolls sideways`); } }
    ok(`labels fit from 320 to 768 in ${locale}`, bad, []); await p.done();
  }

  /* 11. Reduced motion, and motion that ends where it should. */
  p = await open({ now: '2027-03-17T20:00:00-04:00', calm: true }); await show(p, half, 30); await p.click('#iprev'); await p.click('[data-r="90"]');
  ok('reduced motion moves nothing', await p.evaluate(() => document.querySelector('#ins').getAnimations({ subtree: true }).length), 0); await p.done();
  p = await open({ now: '2027-03-17T20:00:00-04:00' }); await show(p, half, 30); for (const r of [7, 365, 90, 30]) await p.click(`[data-r="${r}"]`); await p.click('#iprev'); await p.click('#iprev'); await p.click('#inext'); await p.waitForTimeout(700);
  ok('quick taps leave no old bars behind', await p.evaluate(() => [document.querySelectorAll('#i-often .i-bars').length, document.querySelectorAll('.i-old').length, document.querySelector('#ins').getAnimations({ subtree: true }).length]), [1, 0, 0]); await p.done();

  /* 12. Speed: 1,500 entries over three years, script and layout for each change of range or page. */
  p = await open();
  const ms = await p.evaluate(() => {
    const r = random(4, 1100, 1.5).slice(0, 1500).map((x, i) => (i % 3 ? x : { ...x, n: ['Coffee first', 'long run', 'spicy food again', 'travel day'][i % 4] })); T.set(r); T.span(30); T.go('ins');
    const out = [], time = f => { const a = performance.now(); f(); void document.body.offsetHeight; out.push(performance.now() - a); };
    time(() => T.draw()); for (let i = 0; i < 5; i++) for (const k of [7, 30, 90, 365]) { time(() => document.querySelector(`[data-r="${k}"]`).click()); time(() => document.querySelector('#iprev').click()); }
    return { entries: r.length, first: out[0], worst: Math.max(...out.slice(1)), typical: out.slice(1).sort((a, b) => a - b)[20], slow: out.slice(1).sort((a, b) => a - b)[35] };
  });
  ok('nine in ten changes of range with 1,500 entries take under 50 ms', ms.slow, x => x < 50);
  console.log(`     ${ms.entries} entries: first draw ${ms.first.toFixed(1)} ms, typical change ${ms.typical.toFixed(1)} ms, slowest ${ms.worst.toFixed(1)} ms`);
  await p.done();

  await b.close(); server.close();
  console.log(`${checks} random windows compared. ${failed ? `${failed} FAILED, ${passed} passed` : `ALL ${passed} PASSED`}`); process.exit(failed ? 1 : 0);

  function log2(list) { return list.map(([d, t, k = 4, f, n], i) => ({ id: 'a' + i, d, t, k, ...(f ? { f } : {}), ...(n ? { n } : {}) })); }
})().catch(e => { console.error(e); process.exit(1); });
