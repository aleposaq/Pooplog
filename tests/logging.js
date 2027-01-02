// node tests/logging.js [outDir]  Gestures, sheets, the clock and odd data, with real touch events. Run tools/build.py first.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { seed } = require('./smoke.js');
const root = path.join(__dirname, '../dist'), out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
});
let failed = 0;
const ok = (name, got, want = true) => {
  const good = want instanceof RegExp ? want.test(got) : got === want;
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, wanted ${want}`);
};
// Three years, about 1,500 entries
const years = () => {
  const m = {}, n = new Date(); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1095; i++) for (let j = 0, c = R() < 0.1 ? 0 : R() < 0.55 ? 1 : 2; j < c; j++)
    m['y' + i + 'a' + j] = { d: new Date(n.getFullYear(), n.getMonth(), n.getDate() - i).toLocaleDateString('en-CA'), t: String(7 + Math.floor(R() * 12)).padStart(2, '0') + ':30', k: 1 + Math.floor(R() * 7) };
  localStorage.setItem('poop-log-v1', JSON.stringify(m));
};

(async () => {
  await new Promise(f => server.listen(0, f));
  const U = `http://localhost:${server.address().port}/`, b = await chromium.launch();
  // One fresh phone per scene: size, clock, time zone and what is already saved
  const scene = async (name, o, fn) => {
    console.log('-- ' + name);
    const c = await b.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, locale: 'en-US', timezoneId: o.tz || 'America/New_York', serviceWorkers: 'block', reducedMotion: o.calm ? 'reduce' : 'no-preference' });
    await c.addInitScript(([save, flush]) => {
      localStorage.setItem('pl-welcomed', '1');
      if (localStorage.getItem('pl-flush') === null) localStorage.setItem('pl-flush', flush ? '1' : '0');
      if (save && !localStorage.getItem('poop-log-v1')) localStorage.setItem('poop-log-v1', JSON.stringify(save));
      // A keyboard the test can raise: Safari keeps the page its size and shrinks only the visual viewport
      const v = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { value: v });
      window.keyboard = (h, top = 0) => { Object.assign(v, { height: h, offsetTop: top }); v.dispatchEvent(new Event('resize')); };
    }, [o.save, o.flush]);
    const p = await c.newPage(); p.setDefaultTimeout(6000);
    await p.clock.install({ time: new Date(o.at || '2027-03-17T20:00:00-04:00') });
    p.on('pageerror', e => ok('page error', e.message, '')); p.on('console', m => m.type() === 'error' && ok('console error', m.text(), ''));
    const cdp = await c.newCDPSession(p), sleep = ms => p.waitForTimeout(ms);
    const touch = (t, x, y) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: t === 'touchEnd' ? [] : [{ x, y }] });
    const h = {
      p, c, touch, sleep, up: () => touch('touchEnd'),
      T: s => p.$eval(s, e => e.innerText.replace(/\s+/g, ' ').trim()),
      saved: () => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('poop-log-v1') || '{}'))),
      mid: s => p.$eval(s, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }),
      top: s => p.$eval(s, e => Math.round(e.getBoundingClientRect().top)),
      isOpen: () => p.$eval('#log', e => e.open),
      drag: async (x0, y0, x1, y1, { steps = 10, ms = 10, hold } = {}) => {
        await touch('touchStart', x0, y0);
        for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await sleep(ms); }
        if (!hold) await touch('touchEnd');
      },
      form: async () => { await p.click('#plus'); await sleep(350); await p.click('#qmore'); await sleep(700); },
      shot: n => out && p.screenshot({ path: path.join(out, n + '.png') }),
    };
    await p.goto(U); await sleep(300);
    if (o.seed) { await p.evaluate(o.seed); await p.reload(); await sleep(400); }
    await fn(h); await c.close();
  };
  const one = { a1: { d: '2027-03-17', t: '08:00', k: 4 } };

  await scene('two taps', {}, async ({ p, T, saved, sleep, mid, touch, up, shot }) => {
    await p.click('#plus'); await sleep(350); await p.click('#q4'); await sleep(600);
    ok('plus, then a consistency, logs it now', JSON.stringify(await saved()), '[{"d":"2027-03-17","t":"20:00","k":4}]');
    ok('count and row land', `${await T('#today')} ${await T('#tlist')}`, /^1 Smooth 8:00 PM$/);
    ok('focus is back on plus', await p.evaluate(() => document.activeElement.id), 'plus');
    await p.click('#toast button'); await sleep(500); ok('undo takes it back', (await saved()).length, 0);
    await p.click('#plus'); await sleep(350); await p.evaluate(() => { for (let i = 0; i < 4; i++) document.getElementById('q2').click(); document.getElementById('q3').click(); }); await sleep(600);
    ok('a burst of taps is one entry', (await saved()).length, 1);
    await p.click('#plus'); await sleep(350); await p.touchscreen.tap(180, 60); await sleep(300); ok('tapping outside logs nothing', `${await p.$eval('#quick', e => e.hidden)} ${(await saved()).length}`, 'true 1');
    await p.click('#plus'); await sleep(350); await p.keyboard.press('Escape'); await sleep(300); ok('Escape closes the choices', await p.$eval('#quick', e => e.hidden));
    const [x, y] = await mid('#plus'); await p.touchscreen.tap(x, y); await sleep(60); await p.touchscreen.tap(x, y); await sleep(400); ok('double tap on plus logs nothing', `${await p.$eval('#quick', e => e.hidden)} ${(await saved()).length}`, 'true 1');
    // hold, slide, let go
    await touch('touchStart', x, y); await sleep(450); ok('holding plus opens the choices', await p.$eval('#quick', e => e.classList.contains('on')));
    const [a, c] = await mid('#q7'); for (let i = 1; i <= 6; i++) { await touch('touchMove', x + ((a - x) * i) / 6, y + ((c - y) * i) / 6); await sleep(16); }
    await sleep(60); ok('the one under the finger is marked', await p.$eval('.aim', e => e.id), 'q7'); await shot('hold'); await up(); await sleep(600);
    ok('letting go logs it', (await saved()).map(r => r.k).join(), '2,7');
    await touch('touchStart', x, y); await sleep(450); await up(); await sleep(350); ok('letting go on plus leaves them open', `${await p.$eval('#quick', e => e.classList.contains('on'))} ${(await saved()).length}`, 'true 2');
    await p.click('#q1'); await sleep(600); ok('then a tap logs', (await saved()).length, 3);
  });

  await scene('flush', { flush: 1 }, async ({ p, T, saved, sleep }) => {
    await p.click('#plus'); await sleep(350); await p.click('#q4'); await sleep(500);
    ok('saved before the flush', `${(await saved()).length} ${await p.$eval('body', e => !!e.querySelector('#flush'))}`, '1 true');
    await p.evaluate(() => document.querySelector('#flush').click()); await sleep(500); ok('a tap skips the flush', `${await p.$eval('body', e => !!e.querySelector('#flush'))} ${await T('#today')}`, 'false 1');
  });

  await scene('the form on a small phone', { save: one }, async ({ p, T, saved, sleep, form, shot, isOpen }) => {
    await form(); const box = () => p.$eval('#save', e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= visualViewport.height + visualViewport.offsetTop; });
    ok('save is on screen', await box());
    await p.click('#save'); ok('asks for a consistency', await T('#err'), /Pick a consistency/); await p.click('#k4'); ok('and stops asking', await T('#err'), '');
    await p.click('#nt'); await p.evaluate(() => keyboard(330)); await sleep(500); ok('save is above the keyboard', await box());
    await p.fill('#nt', 'Long flight home, two coffees and a very questionable airport burrito, then nothing at all for a day and a half'); await sleep(50);
    ok('so is the whole note', await p.evaluate(() => document.getElementById('nt').getBoundingClientRect().bottom <= document.querySelector('.lf').getBoundingClientRect().top && document.getElementById('nt').getBoundingClientRect().top >= 50)); await shot('keyboard');
    await p.evaluate(() => keyboard(330, 200)); await sleep(50); ok('and when Safari pans the page', await box());
    await p.evaluate(() => keyboard(330, 337)); await sleep(50); ok('all the way', await box());
    await p.evaluate(() => keyboard(667)); await sleep(500); ok('the sheet settles when it goes', await p.$eval('#log', e => Math.round(e.getBoundingClientRect().bottom)), 667);
    await p.click('[data-v="30"]'); ok('says when', await T('#wt'), 'Today, 7:30 PM'); await p.click('[data-v=pick]'); ok('picking starts from there', await p.$eval('#tm', e => e.value), '19:30');
    await p.fill('#tm', '23:00'); ok('later today is not yet', await T('#wt'), 'Not yet'); await p.click('#save'); ok('and is refused', await T('#err'), /hasn’t happened/);
    await p.fill('#dt', '2027-03-20'); await p.click('#save'); ok('so is a date ahead', await T('#err'), /hasn’t happened/); ok('nothing was saved', (await saved()).length, 1);
    await p.fill('#dt', '2027-03-16'); await p.click('[data-f=urgent]'); await p.evaluate(() => { for (let i = 0; i < 3; i++) document.getElementById('form').requestSubmit(); }); await sleep(800);
    ok('three submits, one entry', `${(await saved()).length} ${await isOpen()}`, '2 false'); ok('says which day it went to', await T('#tw'), /Logged for Tuesday, Mar 16/); ok('today is unchanged', await T('#today'), '1');
    await form(); await p.click('#k2'); await p.fill('#nt', 'half done'); await p.click('#log [data-x]'); await sleep(600); ok('closing by accident can be undone', await T('#tw'), /not saved/);
    await p.click('#toast button'); await sleep(600); ok('with everything still there', `${await p.$eval('#nt', e => e.value)} ${await p.$eval('#k2', e => e.ariaPressed)}`, 'half done true');
  });

  await scene('sheets', { seed }, async ({ p, sleep, drag, touch, up, top, isOpen, mid, shot }) => {
    await p.evaluate(() => scrollTo(0, 120)); await p.click('#tlist .rw'); await sleep(700); const y0 = await top('#log'), y = y0 + 45, at = () => p.evaluate(() => scrollY), was = await at();
    await drag(120, y, 120, y + 106, { hold: 1 }); await sleep(60); const d = (await top('#log')) - y0; ok('follows the finger one to one', d >= 98 && d <= 107); await shot('sheet-drag'); await sleep(150); await up(); await sleep(600); ok('a short pull springs back', `${await isOpen()} ${(await top('#log')) - y0}`, 'true 0');
    await drag(120, y, 120, y - 120, { hold: 1 }); await sleep(60); const r = y0 - (await top('#log')); ok('stretches upward', r > 15 && r < 70); await up(); await sleep(600); ok('and lets go', (await top('#log')) - y0, 0);
    await drag(190, y + 120, 190, y + 300, { steps: 5, ms: 8 }); await sleep(700); ok('a throw from the body closes it', await isOpen(), false);
    ok('focus returns to the row', await p.evaluate(() => document.activeElement.className), 'rw'); ok('the page did not move', await at(), was); ok('and is unlocked', await p.evaluate(() => document.documentElement.className), '');
    await p.click('#tlist .rw'); await sleep(700); await p.$eval('.lb', e => (e.scrollTop = 40)); const s0 = await p.$eval('.lb', e => e.scrollTop); await drag(190, 420, 190, 470, { steps: 8 }); await sleep(500);
    ok('scrolled content scrolls instead', `${await isOpen()} ${s0 > 0 && (await p.$eval('.lb', e => e.scrollTop)) < s0}`, 'true true');
    await p.$eval('.lb', e => (e.scrollTop = 0)); await drag(190, 30, 190, 300); await sleep(300); ok('dragging the backdrop moves nothing', `${await isOpen()} ${await at()}`, `true ${was}`);
    // catch it on the way out
    await p.click('#log [data-x]'); await sleep(60); await touch('touchStart', 120, 650); for (let i = 1; i <= 8; i++) { await touch('touchMove', 120, 650 - i * 60); await sleep(16); } await up(); await sleep(700);
    ok('can be caught while closing', `${await isOpen()} ${(await top('#log')) - y0}`, 'true 0');
    await p.keyboard.press('Escape'); await sleep(600); ok('Escape', await isOpen(), false);
    await p.click('#tlist .rw'); await sleep(700); await p.touchscreen.tap(190, 20); await sleep(600); ok('backdrop tap', await isOpen(), false);
    await p.click('#tlist .rw'); await sleep(90); await p.keyboard.press('Escape'); await sleep(40); await p.evaluate(() => document.querySelector('#tlist .rw').click()); await sleep(900); ok('reopened while closing, it stays', `${await isOpen()} ${(await top('#log')) - y0}`, 'true 0');
    await p.keyboard.press('Escape'); await sleep(500); await p.evaluate(() => scrollTo(0, 0)); await p.click('#gear'); await sleep(700); await drag(120, (await top('#sets')) + 30, 120, (await top('#sets')) + 420, { steps: 8 }); await sleep(700); ok('settings is the same kind of sheet', await p.$eval('#sets', e => e.open), false); ok('and returns focus', await p.evaluate(() => document.activeElement.id), 'gear');
  });

  await scene('rows', { save: { ...one, a2: { d: '2027-03-17', t: '12:00', k: 2, n: 'x' }, a3: { d: '2027-03-17', t: '18:00', k: 6 } } }, async ({ p, T, saved, sleep, drag, up, mid, isOpen, shot }) => {
    const row = n => mid(`#tlist li:nth-child(${n}) .rw`), x = n => p.$eval(`#tlist li:nth-child(${n}) .rw`, e => Math.round(new DOMMatrix(getComputedStyle(e).transform).e));
    const [cx, cy] = await row(1); await drag(cx + 60, cy, cx - 1, cy + 4, { hold: 1 }); await sleep(40); const d = await x(1); ok('the row follows the finger', d <= -50 && d >= -61); await up(); await sleep(500);
    ok('and rests open', await x(1), -88); await shot('row-open'); await p.touchscreen.tap(...(await row(2))); await sleep(500); ok('the next tap only closes it', `${await x(1)} ${await isOpen()}`, '0 false');
    await drag(cx + 60, cy, cx, cy); await sleep(500); await p.click('.rx span'); await sleep(900); ok('the button deletes', `${(await saved()).length} ${await T('#tw')}`, /^2 Entry deleted/);
    await p.click('#toast button'); await sleep(600); ok('undo brings it back in place', await T('#tlist'), /^Mushy 6:00 PM Lumpy 12:00 PM x Smooth 8:00 AM$/);
    await drag(cx + 150, cy, cx - 130, cy, { steps: 12 }); await sleep(1000); ok('a full swipe deletes at once', `${(await saved()).length} ${await T('#today')}`, '2 2');
    const [vx, vy] = await row(1); await drag(vx, vy, vx - 20, vy - 90, { steps: 8 }); await sleep(600); ok('up and down still scrolls', `${await p.evaluate(() => scrollY > 30)} ${await x(1)}`, 'true 0');
    await p.evaluate(() => scrollTo(0, 0)); await sleep(100); await p.evaluate(() => { const s = Storage.prototype.setItem; window.undo = () => (Storage.prototype.setItem = s); Storage.prototype.setItem = function (k, v) { if (k === 'poop-log-v1') throw Error('full'); return s.call(this, k, v); }; });
    await drag(cx + 150, cy, cx - 130, cy, { steps: 12 }); await sleep(1000); ok('if it cannot delete, the row returns', `${await x(1)} ${await T('#tw')}`, /^0 That entry couldn’t be deleted/);
    await p.click('#plus'); await sleep(350); await p.click('#q4'); await sleep(600); ok('if it cannot save, it says so', await T('#tw'), /didn’t save/); await p.evaluate(() => undo()); await p.click('#plus'); await sleep(350); await p.click('#q4'); await sleep(600); ok('and is not stuck', (await saved()).length, 3);
    await p.click('#tlist li:last-child .rw'); await sleep(700); await p.click('#del'); await sleep(700); ok('the edit sheet deletes too', `${(await saved()).length} ${await isOpen()}`, '2 false');
  });

  await scene('the clock', { at: '2027-03-17T23:50:00-04:00', save: { a1: { d: '2027-03-17', t: '14:50', k: 4 } } }, async ({ p, T, saved, sleep, form }) => {
    ok('hours ago', await T('#last'), 'Last one 9 hr ago'); await p.clock.fastForward('09:00'); await sleep(100); ok('one today before midnight', await T('#today'), '1');
    await p.clock.fastForward('01:30'); await sleep(200); ok('a new day at midnight, on its own', `${await T('#today')} ${await T('#date')}`, '0 Thursday, March 18'); ok('still hours ago', await T('#last'), 'Last one 9 hr ago');
    await form(); await p.click('#k4'); await p.click('[data-v="30"]'); ok('30 min ago was yesterday', await T('#wt'), /^Yesterday, 11:3\d PM$/); await p.click('#save'); await sleep(800);
    ok('and is saved as yesterday', (await saved()).at(-1).d, '2027-03-17'); ok('today is still empty', `${await T('#today')} ${await T('#last')}`, '0 Last one 30 min ago');
    await p.clock.fastForward('07:00:00'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(100); ok('fresh when the app comes back', await T('#last'), 'Last one 7 hr ago');
  });

  await scene('turning the phone while holding plus', { save: one }, async ({ p, T, touch, sleep, mid, up, saved }) => {
    const [x, y] = await mid('#plus'); await touch('touchStart', x, y); await sleep(450); await p.setViewportSize({ width: 667, height: 375 }); await sleep(200); await up(); await sleep(400); await p.setViewportSize({ width: 375, height: 667 }); await sleep(300);
    ok('nothing is left switched off', await p.evaluate(() => document.querySelector('main').inert || document.querySelector('.tb').inert), false); await p.click('[data-t=hist]'); await sleep(300); ok('and the tabs still work', await p.isVisible('#t-hist')); ok('nothing was logged', (await saved()).length, 1);
  });
  await scene('deleting one after another', { save: Object.fromEntries(Array.from({ length: 36 }, (_, i) => ['e' + i, { d: '2027-03-' + String(1 + (i % 16)).padStart(2, '0'), t: String(6 + (i % 15)).padStart(2, '0') + ':10', k: 1 + (i % 7) }])) }, async ({ p, sleep, saved }) => {
    await p.click('[data-t=hist]'); await sleep(500); const dead = [];
    for (let i = 0; i < 9; i++) {
      const id = await p.evaluate(i => { const a = [...document.querySelectorAll('#hlist .rw')], e = a[(i * 7) % a.length]; e.scrollIntoView({ block: 'center', behavior: 'instant' }); return e.dataset.id; }, i);
      await sleep(60); await p.click(`#hlist [data-id="${id}"]`); await sleep(600); await p.click('#del'); await sleep(900);
      for (const x of await p.$$eval('#hlist .rw', a => a.map(e => e.dataset.id))) { await p.evaluate(x => document.querySelector(`#hlist [data-id="${x}"]`).scrollIntoView({ block: 'center', behavior: 'instant' }), x); await sleep(15); if (!(await p.evaluate(x => { const e = document.querySelector(`#hlist [data-id="${x}"]`), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }, x))) dead.push(x); }
    }
    ok('every row left still takes a tap', `${dead.length} dead, ${(await saved()).length} left`, '0 dead, 27 left');
  });
  await scene('flying west', { at: '2027-03-18T00:40:00-04:00', tz: 'America/Los_Angeles', save: { a1: { d: '2027-03-17', t: '23:55', k: 4 }, a2: { d: '2027-03-18', t: '00:30', k: 5 } } }, async ({ p, T, sleep, saved }) => {
    ok('never a negative ago', await T('#last'), 'Last one Thu, Mar 18, 12:30 AM'); await p.click('[data-t=hist]'); await sleep(400); await p.click('[data-d="2027-03-18"]'); await sleep(300); ok('tomorrow’s entry can be reached', await T('#hlist'), /Soft blobs 12:30 AM/);
    await p.click('#hlist [data-id=a2]'); await sleep(700); await p.fill('#nt', 'On the plane'); await p.click('#save'); await sleep(800); ok('and edited, though its time is still to come here', (await saved()).find(x => x.n)?.n, 'On the plane');
  });
  await scene('clocks go forward', { at: '2027-03-14T12:00:00-04:00', save: { a1: { d: '2027-03-14', t: '01:30', k: 4 }, a2: { d: '2027-03-14', t: '02:30', k: 4 } } }, async ({ T }) => ok('an hour that does not exist is shown as saved', await T('#tlist'), /^Smooth 2:30 AM Smooth 1:30 AM$/));
  await scene('clocks go back', { at: '2027-11-07T01:31:00-05:00', save: { a1: { d: '2027-11-07', t: '01:30', k: 4 } } }, async ({ T }) => ok('the repeated hour is not an hour out', await T('#last'), 'Last one 1 min ago'));

  const long = '<img src=x onerror=alert(1)> & "quotes" ' + 'verylongword'.repeat(9);
  await scene('odd entries', { save: { mn2: { d: '2027-03-17', t: '08:00', k: 2 }, mn1: { d: '2027-03-17', t: '08:00', k: 1, n: long }, bad1: { d: '2027-02-31', t: '08:00', k: 1 }, bad2: { d: '2027-03-17', t: '25:00', k: 1 } } }, async ({ p, T, saved, sleep, form, shot }) => {
    ok('same minute, the later one on top; impossible dates left out', await T('#tlist'), /^Lumpy 8:00 AM Hard pellets 8:00 AM <img/); ok('a long note stays inside', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !document.querySelector('#tlist img'))); await shot('long-note');
    await form(); await p.click('#k4'); await p.fill('#nt', 'a'.repeat(139)); await p.evaluate(() => { nt.value += '🌯'; }); await p.click('#save'); await sleep(800); ok('an emoji is never cut in half', (await saved()).at(-1).n, 'a'.repeat(139));
    await form(); await p.click('#k4'); await p.fill('#nt', 'one\ntwo 💩'); await p.click('#save'); await sleep(800); ok('a note is one line', (await saved()).at(-1).n, 'one two 💩');
  });

  await scene('history', { seed: years }, async ({ p, T, saved, sleep, drag, up, mid, shot }) => {
    ok('about 1,500 entries', (await saved()).length > 1300); const t = await p.evaluate(() => { const a = performance.now(); document.querySelector('[data-t=hist]').click(); return performance.now() - a; }); await sleep(500); console.log(`     opens in ${Math.round(t)} ms, ${await p.evaluate(() => document.querySelectorAll('#t-hist *').length)} nodes`);
    ok('only one month is built', await p.evaluate(() => document.querySelectorAll('#t-hist *').length < 1500)); const [x, y] = await mid('#cal');
    await drag(x - 90, y, x + 60, y + 6, { hold: 1 }); await sleep(40); ok('the next page comes with the finger', await p.evaluate(() => document.querySelectorAll('#cal .cal').length), 2); await shot('month-drag'); await up(); await sleep(700); ok('and turns', `${await T('#month')} ${await p.evaluate(() => document.querySelectorAll('#cal .cal').length)}`, 'February 2027 1');
    await drag(x + 60, y, x - 20, y, { steps: 4, ms: 8 }); await sleep(700); ok('a flick is enough', await T('#month'), 'March 2027'); await drag(x + 90, y, x - 90, y); await sleep(700); ok('there is no April yet', await T('#month'), 'March 2027');
    await drag(x - 20, y - 60, x - 10, y - 200, { steps: 8 }); await sleep(600); ok('up and down scrolls the page', `${await p.evaluate(() => scrollY > 40)} ${await T('#month')}`, 'true March 2027'); await p.evaluate(() => scrollTo(0, 0));
    await p.evaluate(() => { for (let i = 0; i < 5; i++) document.getElementById('prev').click(); }); await sleep(900); ok('quick taps add up', await T('#month'), 'October 2026'); ok('the list goes with it', await T('#hlist'), /^Saturday, Oct 31/);
    await p.click('#month'); await sleep(400); ok('the year at a glance', await T('#month'), '2026'); await p.click('#prev'); await sleep(600); await shot('year'); await p.click('[data-m="24302"]'); await sleep(500); ok('jumps to any month', await T('#month'), 'March 2025');
    await p.click('#jump'); await sleep(700); ok('and back', `${await T('#month')} ${await p.$eval('#jump', e => e.hidden)}`, 'March 2027 true');
    await p.click('[data-d="2027-03-10"]'); await sleep(300); ok('one day', await T('#hlist'), /^Wednesday, Mar 10 Show month/); const n = (await saved()).length; await p.click('.addday'); await sleep(700); ok('the form knows the day', `${await T('#lt')} ${await p.isVisible('#when')} [${await p.inputValue('#tm')}]`, 'Log for Wed, Mar 10 false []'); await p.click('#k7'); await p.click('#save'); await sleep(300); ok('and wants a time', await T('#err'), /Add a time/); await p.fill('#tm', '20:00'); await p.click('#save'); await sleep(800); ok('logs for a past day', `${(await saved()).length - n} ${(await saved()).at(-1).d}`, '1 2027-03-10'); ok('and shows it there', await T('#hlist'), /Liquid 8:00 PM/);
    await p.click('#all'); await sleep(300); ok('back to the month', await p.evaluate(() => document.querySelectorAll('#hlist section').length > 5));
  });

  await scene('less motion', { calm: 1, flush: 1, save: one }, async ({ p, T, saved, sleep, form, isOpen, drag, mid }) => {
    await p.click('#plus'); await sleep(50); await p.click('#q4'); await sleep(150); ok('logs', (await saved()).length, 2); await form(); await p.keyboard.press('Escape'); await sleep(50); ok('closes', await isOpen(), false);
    const [x, y] = await mid('#tlist .rw'); await drag(x + 150, y, x - 130, y, { steps: 12 }); await sleep(200); ok('deletes', (await saved()).length, 1); await p.click('[data-t=hist]'); await sleep(50); await p.click('#prev'); await sleep(50); ok('turns', await T('#month'), 'February 2027');
  });

  await b.close(); server.close(); console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
})();
