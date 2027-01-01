// node tests/wrapped.js  Run tools/build.py first. Opens Wrapped on dist/ and checks it against its own arithmetic, then its controls.
const { chromium } = require('playwright'),
  http = require('http'),
  fs = require('fs'),
  path = require('path');
const root = path.join(__dirname, '../dist');
const type = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
const server = http.createServer((q, r) => {
  const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
});
let failed = 0,
  passed = 0;
const ok = (name, got, want) => {
  const a = JSON.stringify(got),
    b = JSON.stringify(want);
  if (want instanceof RegExp ? want.test(got) : a === b) return passed++;
  failed++;
  console.log('FAIL', name, '\n   got   ', a, '\n   wanted', want instanceof RegExp ? want : b);
};

/* A second opinion. Dates are day numbers, never local Date objects, so nothing here shares the app's date code. */
const num = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) / 864e5,
  str = n => new Date(n * 864e5).toISOString().slice(0, 10),
  dow = n => (((n + 4) % 7) + 7) % 7;
const K = ['Hard pellets', 'Lumpy', 'Cracked', 'Smooth', 'Soft blobs', 'Mushy', 'Liquid'],
  MON = 'January February March April May June July August September October November December'.split(' '),
  DAY = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const first = (y, m) => num(`${y}-${String(m).padStart(2, '0')}-01`),
  md = s => MON[+s.slice(5, 7) - 1].slice(0, 3) + ' ' + +s.slice(8),
  s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// New York: clocks go forward on the second Sunday of March and back on the first Sunday of November, at 2 AM.
const minutes = (d, t) => {
  const y = +d.slice(0, 4),
    n = num(d),
    h = +t.slice(0, 2),
    on = first(y, 3) + ((7 - dow(first(y, 3))) % 7) + 7,
    off = first(y, 11) + ((7 - dow(first(y, 11))) % 7);
  const summer = (n > on || (n === on && h >= 2)) && (n < off || (n === off && h < 2));
  return n * 1440 + h * 60 + +t.slice(3) + (summer ? 240 : 300);
};
function expect(all, kind, at, today, clock) {
  const n = num(at),
    y = +at.slice(0, 4),
    m = +at.slice(5, 7),
    a = kind === 'week' ? n - dow(n) : kind === 'month' ? first(y, m) : first(y, 1);
  const z =
    kind === 'week' ? a + 7 : kind === 'month' ? (m === 12 ? first(y + 1, 1) : first(y, m + 1)) : first(y + 1, 1);
  const L = all.filter(r => num(r.d) >= a && num(r.d) < z).sort((p, q) => minutes(p.d, p.t) - minutes(q.d, q.t)),
    T = num(today),
    open = z > T,
    E = { n: L.length, open };
  const start = Math.min(...all.map(r => num(r.d))),
    from = start > a && start < z ? start : a;
  E.days = (open ? T : z - 1) - from + 1;
  const per = new Map();
  L.forEach(r => per.set(num(r.d), (per.get(num(r.d)) || 0) + 1));
  E.logged = per.size;
  E.top = Math.max(0, ...per.values());
  E.best = [...per]
    .filter(x => x[1] === E.top)
    .map(x => str(x[0]))
    .sort();
  E.streak = 0;
  for (let i = a, c = 0; i < z; i++) {
    c = per.has(i) ? c + 1 : 0;
    E.streak = Math.max(E.streak, c);
  }
  E.kinds = K.map((_, i) => L.filter(r => r.k === i + 1).length);
  E.sig = K.filter((_, i) => E.kinds[i] === Math.max(...E.kinds));
  const mins = r => +r.t.slice(0, 2) * 60 + +r.t.slice(3);
  E.part = [
    [300, 720],
    [720, 1020],
    [1020, 1320],
  ].map(([p, q]) => L.filter(r => mins(r) >= p && mins(r) < q).length);
  E.part.push(L.length - E.part[0] - E.part[1] - E.part[2]);
  let g = 0;
  for (let i = 1; i < L.length; i++) g = Math.max(g, minutes(L[i].d, L[i].t) - minutes(L[i - 1].d, L[i - 1].t));
  const h = Math.round(g / 60);
  E.wait =
    g < 60
      ? g + ' min'
      : g < 1440
        ? `${(g - (g % 60)) / 60} hr` + (g % 60 ? ` ${g % 60} min` : '')
        : s1(Math.floor(h / 24), 'day') + (h % 24 ? ` ${h % 24} hr` : '');
  E.bars =
    kind === 'year'
      ? MON.map((_, i) => L.filter(r => +r.d.slice(5, 7) === i + 1).length)
      : DAY.map((_, i) => L.filter(r => dow(num(r.d)) === i).length);
  // the period before, up to the same weekday, date or day of the year and time
  const pa =
      kind === 'week' ? a - 7 : kind === 'month' ? (m === 1 ? first(y - 1, 12) : first(y, m - 1)) : first(y - 1, 1),
    key = s => (kind === 'week' ? dow(num(s)) : kind === 'month' ? +s.slice(8) : +s.slice(5, 7) * 100 + +s.slice(8));
  E.prev = all.filter(
    r =>
      num(r.d) >= pa && num(r.d) < a && (!open || key(r.d) < key(today) || (key(r.d) === key(today) && r.t <= clock)),
  ).length;
  return E;
}
const make = rows => Object.fromEntries(rows.map(([d, t, k, n], i) => ['e' + i, { d, t, k, ...(n ? { n } : {}) }]));
const random = (from, to, seed, skip = 0.12) => {
  let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647,
    o = [];
  for (let i = num(from); i <= num(to); i++)
    for (let c = R() < skip ? 0 : 1 + Math.floor(R() * R() * 4); c > 0; c--)
      o.push([
        str(i),
        `${String(Math.floor(R() * 24)).padStart(2, '0')}:${String(Math.floor(R() * 60)).padStart(2, '0')}`,
        1 + Math.floor(R() * 7),
      ]);
  return o;
};
const CASES = [
  [
    'three years',
    '2027-03-17',
    '20:00',
    random('2024-06-20', '2027-03-17', 11),
    [
      ['week', '2027-03-17'],
      ['week', '2027-03-08'],
      ['week', '2026-12-30'],
      ['week', '2025-12-31'],
      ['month', '2027-03-01'],
      ['month', '2027-02-10'],
      ['month', '2026-12-31'],
      ['year', '2027-01-01'],
      ['year', '2026-07-04'],
      ['year', '2025-01-01'],
      ['year', '2024-12-31'],
    ],
  ],
  [
    'leap year',
    '2028-03-01',
    '09:30',
    random('2026-11-01', '2028-03-01', 5),
    [
      ['month', '2028-02-29'],
      ['week', '2028-02-29'],
      ['year', '2028-02-29'],
      ['month', '2028-03-01'],
      ['year', '2027-06-01'],
    ],
  ],
  [
    'a full leap year',
    '2029-01-02',
    '09:30',
    random('2027-12-20', '2029-01-02', 8, 0),
    [
      ['year', '2028-02-29'],
      ['week', '2029-01-01'],
      ['week', '2028-12-30'],
    ],
  ],
  [
    'clocks forward',
    '2027-03-20',
    '23:59',
    [
      ['2027-03-13', '20:00', 4],
      ['2027-03-14', '20:00', 3],
      ['2027-03-15', '08:00', 3],
      ['2027-03-16', '20:00', 2],
    ],
    [
      ['week', '2027-03-14'],
      ['month', '2027-03-14'],
    ],
  ],
  [
    'clocks back',
    '2027-11-20',
    '12:00',
    [
      ['2027-11-06', '08:00', 4],
      ['2027-11-07', '20:00', 4],
      ['2027-11-08', '20:00', 5],
      ['2027-11-10', '07:00', 4],
    ],
    [
      ['week', '2027-11-07'],
      ['month', '2027-11-07'],
    ],
  ],
  [
    'ties',
    '2027-04-30',
    '12:00',
    [
      ['2027-04-05', '08:00', 4],
      ['2027-04-05', '13:00', 2],
      ['2027-04-06', '18:00', 4],
      ['2027-04-06', '23:00', 2],
      ['2027-04-09', '09:00', 1],
      ['2027-04-10', '12:00', 1],
    ],
    [
      ['week', '2027-04-05'],
      ['month', '2027-04-05'],
      ['year', '2027-04-05'],
    ],
  ],
  [
    'one entry',
    '2027-01-01',
    '09:00',
    [['2027-01-01', '08:05', 4]],
    [
      ['week', '2027-01-01'],
      ['month', '2027-01-01'],
      ['year', '2027-01-01'],
    ],
  ],
  [
    'over New Year',
    '2027-01-04',
    '09:00',
    [
      ['2026-12-27', '00:00', 4],
      ['2026-12-31', '23:59', 4],
      ['2027-01-01', '00:00', 4],
      ['2027-01-02', '23:59', 1],
      ['2027-01-03', '00:00', 2],
    ],
    [
      ['week', '2027-01-01'],
      ['week', '2027-01-03'],
      ['month', '2026-12-27'],
      ['month', '2027-01-04'],
      ['year', '2026-12-31'],
      ['year', '2027-01-01'],
    ],
  ],
];
(async () => {
  await new Promise(f => server.listen(0, f));
  const U = `http://localhost:${server.address().port}/`,
    b = await chromium.launch();
  const page = async (now, rows, opt = {}) => {
    const c = await b.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
      locale: 'en-US',
      timezoneId: 'America/New_York',
      ...opt,
    });
    await c.addInitScript(
      m => {
        localStorage.setItem('pl-welcomed', '1');
        if (!localStorage.getItem('poop-log-v1')) localStorage.setItem('poop-log-v1', m);
      },
      JSON.stringify(make(rows)),
    );
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => ok('page error', e.message, ''));
    p.on('console', m => m.type() === 'error' && ok('console error', m.text(), ''));
    await p.clock.install({ time: new Date(now) });
    await p.goto(U);
    await p.waitForTimeout(300);
    await p.click('[data-t=wrap]');
    await p.waitForTimeout(300);
    return p;
  };
  const open = (p, kind, at) =>
    p.evaluate(
      ([k, a]) => {
        const x = document.createElement('button');
        x.dataset.pw = k;
        x.dataset.at = a;
        document.getElementById('past').append(x);
        x.click();
        x.remove();
      },
      [kind, at],
    );
  const shut = async p => {
    await p.evaluate(() => document.getElementById('close').click());
    await p.waitForFunction(() => !document.getElementById('wrap').open);
  };

  for (const [label, today, clock, list, periods] of CASES) {
    const utc = new Date(minutes(today, clock) * 6e4).toISOString(),
      p = await page(utc, list, { reducedMotion: 'reduce' }),
      all = list.map(([d, t, k]) => ({ d, t, k }));
    for (const [kind, at] of periods) {
      const E = expect(all, kind, at, today, clock),
        at2 = `${label}, ${kind} of ${at}:`;
      await open(p, kind, at);
      await p.waitForFunction(() => document.getElementById('wrap').open);
      const S = await p.evaluate(() => {
        const q = s => document.querySelector('#deck ' + s),
          t = s => q(s)?.textContent.replace(/\s+/g, ' ').trim(),
          l = s => q(s)?.getAttribute('aria-label');
        return {
          total: t('.w-num'),
          word: t('.w-total h3'),
          sum: Object.fromEntries(
            [...document.querySelectorAll('.w-slip dl div')].map(x => [...x.children].map(y => y.textContent)),
          ),
          sub: t('.w-slip .w-k'),
          kinds: l('.w-seven'),
          part: l('.w-day'),
          bars: l('.w-rolls'),
          cal: t('.w-wall h3'),
          tiles: t('.w-mosaic h3'),
          on: document.querySelectorAll('.w-cal i[data-c]:not([data-c="0"])').length,
          lit: document.querySelectorAll('.w-tiles :is(.c1,.c2,.c3)').length,
          off: document.querySelectorAll('.w-tiles i').length,
          scale: t('.w-plate text'),
          vs: t('.w-scale .w-p'),
          pile: t('.w-pile h3'),
          heap: document.querySelectorAll('.w-heap>div').length,
          ducks: document.querySelectorAll('.w-pond use').length,
          wait: t('.w-door h3'),
          like: t('.w-tub .w-p'),
        };
      });
      if (!E.n) {
        ok(at2 + ' quiet', await p.textContent('.w-none h3'), E.open ? 'All quiet so far' : /^All quiet that/);
        await shut(p);
        continue;
      }
      ok(at2 + ' total', S.total, String(E.n));
      ok(at2 + ' plural', S.word, E.n === 1 ? 'poop' : 'poops');
      ok(at2 + ' so far', /so far/.test(S.sub), E.open);
      const R = S.sum;
      if (E.n === 1) ok(at2 + ' lone entry', R.Style, E.sig[0]);
      else {
        ok(at2 + ' days logged', R['Days logged'], `${E.logged} of ${E.days}`);
        ok(
          at2 + ' biggest day',
          R['Biggest day'],
          E.top < 2
            ? undefined
            : E.best.length === 1
              ? `${md(E.best[0])}, with ${E.top}`
              : new RegExp(`^${E.top}, on \\S+ days$`),
        );
        if (E.n > 2) ok(at2 + ' signature', R.Signature, E.sig.length > 2 ? 'Anything goes' : E.sig.join(' and '));
        if ('Longest streak' in R) ok(at2 + ' streak', R['Longest streak'], s1(E.streak, 'day'));
        if ('Longest wait' in R) ok(at2 + ' wait', R['Longest wait'], E.wait);
        if (kind === 'week' && Object.keys(R).some(x => /^(Last week|Week before)/.test(x)))
          ok(at2 + ' week before', R[E.open ? 'Last week by now' : 'Week before'], String(E.prev));
      }
      if (S.kinds) ok(at2 + ' kinds', S.kinds, K.map((x, i) => `${x} ${E.kinds[i]}`).join(', '));
      if (S.part)
        ok(
          at2 + ' times',
          S.part,
          ['Morning', 'Afternoon', 'Evening', 'Night'].map((x, i) => `${x} ${E.part[i]}`).join(', '),
        );
      if (S.bars)
        ok(
          at2 + ' bars',
          S.bars,
          E.bars
            .map((v, i) => [v, i])
            .filter(x => !E.open || x[1] <= (kind === 'year' ? +today.slice(5, 7) - 1 : dow(num(today))))
            .map(([v, i]) => `${(kind === 'year' ? MON : DAY)[i]} ${v}`)
            .join(', '),
        );
      if (S.cal)
        ok(
          at2 + ' wall',
          [S.cal, S.on],
          [E.logged === E.days && E.days > 2 ? 'Every single day' : `${E.logged} of ${E.days}`, E.logged],
        );
      if (S.tiles)
        ok(
          at2 + ' tiles',
          [S.tiles, S.lit, S.off],
          [`${E.logged} of ${E.days}`, E.logged, +at.slice(0, 4) % 4 ? 365 : 366],
        );
      if (S.scale) {
        const x = E.n - E.prev;
        ok(at2 + ' compared', S.scale, x ? (x > 0 ? '+' : '−') + Math.abs(x) : 'Even');
        ok(at2 + ' compared with', new RegExp(`\\b${E.prev}( in \\w+)?\\.$`).test(S.vs), true);
      }
      if (S.pile)
        ok(
          at2 + ' pile',
          [S.heap, E.best.length === 1 ? S.pile : ''],
          [E.top, E.best.length === 1 ? `${DAY[dow(num(E.best[0]))]} ${md(E.best[0])}` : ''],
        );
      if (S.ducks) ok(at2 + ' ducks', S.ducks, E.streak);
      if (S.wait) ok(at2 + ' vacancy', S.wait, E.wait);
      // "One for every x, with r to spare" has to add up
      const spare = /with (\d+) to spare/.exec(S.like);
      if (E.n > 1) ok(at2 + ' likeness', spare ? +spare[1] < E.n : /exactly|gross/.test(S.like), true);
      await shut(p);
    }
    await p.context().close();
  }

  /* controls */
  const NOW = '2027-03-17T20:00:00-04:00',
    LIST = [...random('2025-01-01', '2027-03-17', 3)];
  LIST[5][3] = 'SECRET NOTE';
  const p = await page(NOW, LIST),
    cdp = await p.context().newCDPSession(p),
    at = () =>
      p.evaluate(() => {
        const d = document.getElementById('deck');
        return {
          i: [...d.children].findIndex(c => !c.inert),
          n: d.children.length,
          x: Math.round(d.getBoundingClientRect().left),
          open: document.getElementById('wrap').open,
        };
      });
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }],
    });
  const swipe = async (x0, y0, x1, y1, steps = 5, gap = 12, end = 'touchEnd') => {
    await touch('touchStart', x0, y0);
    for (let i = 1; i <= steps; i++) {
      await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
      await p.waitForTimeout(gap);
    }
    await touch(end);
  };
  const rest = () => p.waitForTimeout(600);
  const settled = async (name, i) => {
    await rest();
    const s = await at();
    ok(name, [s.i, s.x], [i, -390 * i]);
  };
  await p.click('[data-w=year]');
  await settled('opens on the first card', 0);
  const n = (await at()).n;
  await p.touchscreen.tap(300, 450);
  await settled('tap right', 1);
  await p.touchscreen.tap(40, 450);
  await settled('tap left', 0);
  await p.touchscreen.tap(40, 450);
  await settled('tap left on the first card stays', 0);
  await swipe(320, 400, 120, 410);
  await settled('swipe on', 1);
  await swipe(80, 400, 300, 390);
  await settled('swipe back', 0);
  await swipe(80, 400, 300, 390);
  await settled('swipe back on the first card stays', 0);
  await swipe(300, 400, 260, 402, 4, 60);
  await settled('a small slow drag springs back', 0);
  await swipe(320, 400, 100, 400, 6, 12, 'touchCancel');
  await settled('an interrupted swipe springs back', 0);
  for (let i = 0; i < 4; i++) await swipe(330, 400, 180, 400, 2, 4);
  await settled('four quick flicks are four cards', 4);
  for (let i = 0; i < 3; i++) {
    await swipe(330, 400, 180, 400, 2, 4);
    await swipe(60, 400, 220, 400, 2, 4);
  }
  await settled('flicking both ways ends where it began', 4);
  for (let i = 0; i < 30; i++) await p.touchscreen.tap(300, 250);
  await settled('mashing stops at the last card', n - 1);
  ok('still open after mashing', (await at()).open, true);
  await swipe(320, 300, 80, 300);
  await settled('swiping past the end stays', n - 1);
  for (let i = 0; i < 30; i++) await p.touchscreen.tap(20, 250);
  await settled('and back to the first', 0);
  await touch('touchStart', 300, 400);
  await p.waitForTimeout(700);
  await touch('touchEnd');
  await settled('a long press does not turn the card', 0);
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowLeft');
  await settled('arrow keys', 1);
  for (let i = 0; i < n; i++) await p.keyboard.press('ArrowRight');
  await settled('arrow keys to the end', n - 1);
  await p.click('#wprev');
  await settled('an earlier one starts from the top', 0);
  ok('earlier', await p.textContent('#wname'), '2026');
  await p.click('#wnext');
  await rest();
  ok('later', [await p.textContent('#wname'), await p.isDisabled('#wnext')], ['2027', true]);
  await swipe(200, 300, 205, 360, 4, 50);
  await rest();
  ok('a short pull springs back', (await at()).open, true);
  ok('and sits still', await p.$eval('#wst', e => Math.round(e.getBoundingClientRect().top)), 0);
  await swipe(200, 300, 205, 620);
  await rest();
  ok('pulling down closes', (await at()).open, false);
  ok('page scrolls again', await p.$eval('html', e => e.className), '');
  await p.click('[data-w=month]');
  await rest();
  await p.keyboard.press('Escape');
  await rest();
  ok('Escape closes', (await at()).open, false);
  // remembering what has been opened
  ok('finished periods wait on top', await p.$$eval('#wready b', x => x.map(e => e.textContent)), [
    'February',
    'Last week',
  ]);
  await p.click('#wready button');
  await rest();
  ok('opens it', await p.textContent('#wname'), 'February 2027');
  await p.click('#close');
  await rest();
  ok('and it is put away', await p.$$eval('#wready b', x => x.map(e => e.textContent)), ['Last week']);
  await p.reload();
  await p.waitForTimeout(300);
  await p.click('[data-t=wrap]');
  ok('even after a restart', await p.$$eval('#wready b', x => x.map(e => e.textContent)), ['Last week']);
  // sharing
  await p.evaluate(() => {
    navigator.canShare = d => d.files.length === 1;
    navigator.share = async d => {
      window.sent = {
        live: navigator.userActivation.isActive,
        keys: Object.keys(d),
        name: d.files[0].name,
        type: d.files[0].type,
      };
      const i = await createImageBitmap(d.files[0]);
      window.sent.size = [i.width, i.height];
      window.bytes = new TextDecoder('latin1').decode(await d.files[0].arrayBuffer());
    };
  });
  const drawn = p.evaluate(
    () =>
      new Promise(f => {
        const T = [],
          o = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t) {
          T.push(t);
          return o.apply(this, arguments);
        };
        setTimeout(() => f(T), 4500);
      }),
  );
  await p.click('[data-w=month]');
  await rest();
  for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(2500);
  const lines = await p.$$eval('.w-slip dt,.w-slip dd', x => x.map(e => e.textContent));
  await p.tap('#wshare');
  await p.waitForTimeout(600);
  ok('the share sheet gets one image', await p.evaluate(() => window.sent), {
    live: true,
    keys: ['files'],
    name: 'poop-wrapped-2027-03.png',
    type: 'image/png',
    size: [1080, 1920],
  });
  const T = await drawn;
  ok(
    'the image holds the summary and nothing else',
    T.slice(3).filter(x => !lines.includes(x)),
    ['Poop Log Wrapped'],
  );
  ok('no note in the file', await p.evaluate(() => /SECRET/.test(window.bytes)), false);
  await p.evaluate(() => {
    navigator.canShare = () => false;
  });
  const [d] = await Promise.all([p.waitForEvent('download'), p.tap('#wshare')]);
  ok('or downloads it', d.suggestedFilename(), 'poop-wrapped-2027-03.png');
  await p.tap('#wdone');
  await rest();
  ok('Done closes', (await at()).open, false);
  await p.context().close();

  /* every card fits every screen */
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 800],
    [768, 1024],
  ]) {
    const q = await page(
      NOW,
      [...LIST, ...Array.from({ length: 9 }, (_, i) => ['2026-09-30', `1${i}:30`, 1 + (i % 2) * 4])],
      { viewport: { width, height }, reducedMotion: 'reduce' },
    );
    for (const [kind, when] of [
      ['week', '2027-03-17'],
      ['month', '2026-09-01'],
      ['year', '2026-01-01'],
      ['year', '2027-01-01'],
    ]) {
      await open(q, kind, when);
      await q.waitForTimeout(250);
      ok(
        `${kind} of ${when} fits ${width}x${height}`,
        await q.evaluate(() =>
          [...document.querySelectorAll('.w-c')].flatMap((c, i) => {
            const r = c.getBoundingClientRect();
            return [
              ...c.querySelectorAll(
                'h3 span,p,.w-num span,dt,dd,.w-paper span,button,.w-day em,.w-seven b,.w-n2,.w-heap span,.w-tiles b',
              ),
            ]
              .filter(e => {
                const z = e.getBoundingClientRect();
                return (
                  z.width &&
                  (z.left < r.left ||
                    z.right > r.right + 0.5 ||
                    z.bottom > r.bottom + 0.5 ||
                    z.top < r.top + (e.closest('.w-heap') ? 0 : 50))
                );
              })
              .map(e => `${i + 1} ${c.className.split(' ')[1]}: ${e.textContent.slice(0, 24)}`);
          }),
        ),
        [],
      );
      await shut(q);
    }
    await q.context().close();
  }
  await b.close();
  server.close();
  console.log(`${passed} checks passed`, failed ? `, ${failed} FAILED` : '');
  process.exit(failed ? 1 : 0);
})();
