// node tools/launch.js   Draws launch/*.png, the picture iOS shows while the app starts. Run it again when the drawing in
// src/js/art.js or the tile colours change, and add a line when Apple ships a new screen size.
// They are files because iOS stopped accepting pictures made in the page (data: and blob: links) in 17.6, WebKit bug 280262.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'launch');
// [width, height, scale, status bar height]
const SCREENS = [
  [440, 956, 3, 62], // 18 Pro Max, 17 Pro Max, 16 Pro Max
  [402, 874, 3, 62], // 18 Pro, 17, 17 Pro, 16 Pro
  [420, 912, 3, 68], // Air
  [430, 932, 3, 59], // 16 Plus, 15 Plus, 15 Pro Max, 14 Pro Max
  [393, 852, 3, 59], // 16, 15, 15 Pro, 14 Pro
  [390, 844, 3, 47], // 17e, 16e, 14, 13, 13 Pro, 12, 12 Pro
  [428, 926, 3, 47], // 14 Plus, 13 Pro Max, 12 Pro Max
  [375, 812, 3, 50], // 13 mini, 12 mini, 11 Pro, XS, X
  [414, 896, 3, 44], // 11 Pro Max, XS Max
  [414, 896, 2, 48], // 11, XR
  [375, 667, 2, 20], // SE
];
const src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out);
  const b = await chromium.launch();
  let total = 0;
  for (const [w, h, x, top] of SCREENS)
    for (const dark of [false, true]) {
      const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: x, colorScheme: dark ? 'dark' : 'light' });
      await p.setContent(`<style>${src('css/base.css')}
        html{height:100%;background:linear-gradient(var(--grout) 2px,transparent 2px) 50% ${top}px/52px 52px,linear-gradient(90deg,var(--grout) 2px,transparent 2px) 50% 0/52px 52px,var(--tile)}
        body{background:none;height:100%;display:grid;place-items:center}svg{width:${Math.round(w * 0.46)}px}svg>ellipse:first-child{fill:light-dark(#d97f97,#331620)}</style>`);
      await p.evaluate(code => {
        document.body.innerHTML = new Function(code + '\nreturn icon(3)')();
      }, src('js/art.js'));
      const f = path.join(out, `${w}x${h}x${x}${dark ? '-dark' : ''}.png`);
      await p.screenshot({ path: f });
      await p.close();
    }
  await b.close();
  // Flat drawings need few colours: a palette makes them about eight times smaller
  const squeeze = `import sys,glob
from PIL import Image
for f in glob.glob(sys.argv[1]+"/*.png"):
    Image.open(f).convert("RGB").quantize(32,dither=Image.Dither.NONE).save(f,optimize=True)`;
  if (spawnSync('python3', ['-c', squeeze, out], { stdio: 'inherit' }).status) console.log('Python with Pillow is needed to shrink these. They are too big to ship as they are.');
  for (const f of fs.readdirSync(out)) total += fs.statSync(path.join(out, f)).size;
  console.log(`${SCREENS.length * 2} launch screens, ${Math.round(total / 1024)} KB in all. Each phone downloads at most two.`);
})();
