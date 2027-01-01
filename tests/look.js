// node tests/look.js shotsDir: saves a tour of the main screens at 2x for reviewing by eye
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { seed } = require('./smoke.js');
const root = path.join(__dirname, '../dist'), out = process.argv[2] || 'shots'; fs.mkdirSync(out, { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain' }).end(fs.readFileSync(f)); });
s.listen(0, async () => {
  const b = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, locale: 'en-US', timezoneId: 'America/New_York', serviceWorkers: 'block' });
    await c.addInitScript(() => localStorage.setItem('pl-welcomed', '1')); const p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.clock.install({ time: new Date('2027-03-17T20:00:00-04:00') }); const U = `http://localhost:${s.address().port}/`; await p.goto(U);
    await p.waitForTimeout(700); const shot = n => p.screenshot({ path: path.join(out, `look-${scheme}-${n}.png`) });
    await shot('0empty'); await p.evaluate(seed); await p.reload(); await p.waitForTimeout(900); await shot('1today');
    await p.click('#plus'); await p.waitForTimeout(900); await shot('2tray'); await p.click('#qmore'); await p.waitForTimeout(900); await shot('3form'); await p.click('#log [data-x]'); await p.waitForTimeout(700);
    await p.click('[data-t=hist]'); await p.waitForTimeout(700); await shot('4history'); await p.click('[data-t=ins]'); await p.waitForTimeout(900); await shot('5insights');
    await p.click('[data-t=wrap]'); await p.waitForTimeout(900); await shot('6wrapped'); await p.click('[data-t=today]'); await p.waitForTimeout(500); await p.click('#gear'); await p.waitForTimeout(900); await shot('7settings'); await c.close();
  }
  const p = await b.newPage({ viewport: { width: 1600, height: 1740 } }), u = f => 'data:image/png;base64,' + fs.readFileSync(path.join(out, f)).toString('base64');
  for (const k of ['light', 'dark']) { await p.setContent('<body style="margin:0;background:#777;display:grid;grid-template-columns:repeat(4,390px);gap:10px">' + fs.readdirSync(out).filter(f => f.startsWith(`look-${k}-`)).sort().map(f => `<img width=390 src="${u(f)}">`).join('')); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, `tour-${k}.png`) }); }
  await b.close(); s.close();
});
