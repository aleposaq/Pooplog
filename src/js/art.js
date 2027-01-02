const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches,
  wait = ms => new Promise(f => setTimeout(f, ms));
// Plays a one-shot animation class. Asking again restarts it, and the newest request decides when the class goes.
const onceOn = new WeakMap();
function once(el, c, ms = 600) {
  const was = onceOn.get(el);
  if (was) {
    clearTimeout(was.t);
    el.classList.remove(was.c);
  }
  el.classList.remove(c);
  void el.offsetWidth;
  el.classList.add(c);
  onceOn.set(el, { c, t: setTimeout(() => el.classList.remove(c), ms) });
}
function count(el, to) {
  if (calm() || !to) {
    el.textContent = to;
    return;
  }
  const a = performance.now(),
    run = t => {
      const p = Math.min(1, Math.max(0, (t - a) / 800));
      el.textContent = Math.round(to * (1 - (1 - p) ** 4));
      if (p < 1 && el.isConnected) requestAnimationFrame(run);
    };
  requestAnimationFrame(run);
}
// iOS only shows :active styles on a page that listens for touches
document.addEventListener('touchstart', () => {}, { passive: true });

const { icon, flush, confetti } = (() => {
  /* ---- Drawing ----
     One light, top left. Every form is the same layers: its outline in --shade, the body pulled in and nudged
     towards the light in --poo, then an arc and a dot of --shine. Outlines grow from a few points, once, at load. */
  const r1 = n => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, '$1.');
  // A smooth closed outline through points, in relative numbers to keep the markup short. t is the roundness.
  const loop = (p, t = 0.2) => {
    const q = i => p[(i + p.length) % p.length];
    let [X, Y] = p[0].map(v => +r1(v)),
      s = `M${r1(X)} ${r1(Y)}c`;
    p.forEach((a, i) => {
      const b = q(i + 1),
        z = q(i - 1),
        c = q(i + 2);
      s += [
        a[0] + (b[0] - z[0]) * t,
        a[1] + (b[1] - z[1]) * t,
        b[0] - (c[0] - a[0]) * t,
        b[1] - (c[1] - a[1]) * t,
        ...b,
      ]
        .map((n, j) => {
          const o = r1(n - (j % 2 ? Y : X));
          return (i || j) && o[0] !== '-' ? ' ' + o : o;
        })
        .join('');
      X += +r1(b[0] - X);
      Y += +r1(b[1] - Y);
    });
    return s + 'z';
  };
  // The same outline made of bumps
  const fluff = p =>
    p.reduce(
      (s, a, i) => {
        const b = p[(i + 1) % p.length],
          r = r1(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.62);
        return s + `a${r} ${r} 0 0 1 ${r1(b[0] - a[0])} ${r1(b[1] - a[1])}`;
      },
      `M${r1(p[0][0])} ${r1(p[0][1])}`,
    ) + 'z';
  // An outline pulled in by d and moved towards the light
  const lit = (p, d) =>
    p.map(([a, b], i) => {
      const u = p[(i + 1) % p.length],
        v = p.at(i - 1),
        g = Math.hypot(u[0] - v[0], u[1] - v[1]) || 1;
      return [a - ((u[1] - v[1]) / g) * d - 0.8, b + ((u[0] - v[0]) / g) * d - 1.2];
    });
  // A rounded roll along a line of points; w(0 to 1) is half its thickness
  const tube = (l, w) => {
    const n = l.length - 1,
      at = (i, a) => {
        const b = l[Math.max(0, i - 1)],
          c = l[Math.min(n, i + 1)],
          t = Math.atan2(c[1] - b[1], c[0] - b[0]) + (a * Math.PI) / 4;
        return [l[i][0] + Math.cos(t) * w(i / n), l[i][1] + Math.sin(t) * w(i / n)];
      };
    return [
      ...l.map((_, i) => at(i, -2)),
      ...[-1, 0, 1].map(a => at(n, a)),
      ...l.map((_, i) => at(n - i, 2)),
      ...[3, 4, 5].map(a => at(0, a)),
    ];
  };
  const along = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const fill = (d, c = 'poo') => `<path fill="var(--${c})" d="${d}"/>`,
    line = (d, w, c = 'shine') =>
      `<path fill="none" stroke="var(--${c})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`,
    form = (p, d = 1.1, t) => fill(loop(p, t), 'shade') + fill(loop(lit(p, d), t)),
    bumpy = p => fill(fluff(p), 'shade') + fill(fluff(lit(p, 0.9)));
  // A ball with a little character, so no two in a pile match: [x, y, width, height, variation]
  const ball = ([x, y, a, b, s]) =>
    form(
      along(5, i => {
        const t = i * 5 * (Math.PI / 3) + s,
          k = 1 + 0.05 * Math.sin(i * 13 + s * 5);
        return [x + a * k * Math.cos(t), y + b * k * Math.sin(t)];
      }),
      Math.min(1, a * 0.12),
    ) +
    line(
      `M${r1(x - 0.6 - a * 0.62)} ${r1(y - 0.8 - b * 0.08)}q0 ${r1(b * -0.44)} ${r1(a * 0.4)} ${r1(b * -0.56)}m${r1(a * 0.34)} 0h.1`,
      a > 5 ? 2 : 1,
    );
  const drip = ([x, y, r]) => {
    const d = (k, o) => {
      const s = r * k;
      return `M${r1(x - o)} ${r1(y - 2.1 * s - o)}c${r1(s * 0.3)} ${r1(s * 0.9)} ${r1(s)} ${r1(s * 1.3)} ${r1(s)} ${r1(s * 2.1)}a${r1(s)} ${r1(s)} 0 0 1 ${r1(-2 * s)} 0c0 ${r1(s * -0.8)} ${r1(s * 0.7)} ${r1(s * -1.2)} ${r1(s)} ${r1(s * -2.1)}`;
    };
    return `<g>${fill(d(1, 0), 'shade')}${fill(d(0.8, 0.35))}${line(`M${r1(x - r * 0.35)} ${r1(y - r * 0.1)}v.1`, r1(r * 0.45))}</g>`;
  };
  const PELLETS = [
      [31, 24.5, 7.6, 7.3, 0.2],
      [49.5, 22.5, 8.1, 7.8, 0.9],
      [20, 38.3, 8.2, 7.9, 0.5],
      [40.5, 38, 8.8, 8.5, 1.2],
      [60, 38, 8.2, 7.9, 0.3],
      [74.5, 42.6, 3.8, 3.6, 0.6],
    ],
    LUMPS = [
      [68, 35, 8, 8.6, 0.2],
      [57.5, 32, 10.2, 11, 0.8],
      [44, 33, 11.2, 12, 0.4],
      [29.5, 31.5, 11.4, 12.2, 1],
      [15.5, 35, 9.2, 9.8, 0.3],
    ],
    blob = p => form(p, 1, 0.21),
    // Each soft blob is its own piece, so the flush can drop them one at a time
    BLOBS = [
      blob([
        [29, 28],
        [33, 20.5],
        [43, 18],
        [52.5, 21],
        [55.5, 29],
        [46, 35],
        [35, 34.5],
      ]) + line('M34.5 25.5q1.5-4 7-4.3m4.5.5h.1', 2),
      blob([
        [5, 40],
        [8.5, 32],
        [18, 28.5],
        [28.5, 30.5],
        [35.5, 38],
        [32, 45.3],
        [20, 47.3],
        [8.5, 46],
      ]) +
        line('M10.5 38q1.5-5 7.5-5.5m4.7.6h.1', 2) +
        line('M24 42.5q4 .5 6.5-2', 1.8, 'shade'),
      blob([
        [36, 41.5],
        [39, 33],
        [50.5, 29.5],
        [63, 31],
        [73.5, 37],
        [74, 44.5],
        [61, 48.5],
        [44, 48],
      ]) +
        line('M41.5 40q2-5.3 10-6.3m5.2.2h.1', 2) +
        line('M61 43.5q5 0 7.5-2.8', 1.8, 'shade'),
    ];
  const ART = [
    PELLETS.map(p => `<g>${ball(p)}</g>`).join(''),
    LUMPS.map(ball).join(''),
    form(
      tube(
        along(7, t => [14 + t * 51.8, 36 - t * 8 - 0.9 * Math.sin(t * 6.3)]),
        t => 10.2 - 1.8 * t,
      ),
      1.1,
      0.18,
    ) +
      fill(
        'M25.5 24.3l4.5-.4-2 5.6 3.5 3.5-3.5 7.5.5-6.5-3.7-3.5zM41.5 22.8l4.7-.2-2.7 4.7 4 3.7-4.3 6 1-5.4-4-3.7zM57 21.3l4-.4-1.5 4.6 2.5 3-4 4.5 1-4-2.8-3z',
        'deep',
      ) +
      line('M11.5 32q2.5-4.5 9-5.5m13-1.8h3m13-1h2.5', 2),
    form(
      tube(
        along(8, t => [13 + t * 57 - 2 * t * t, 35 - 6.3 * Math.sin(t * 6.3 - 0.2) - t * 5 - 7 * t ** 4]),
        t => 8.6 - 5 * t ** 3,
      ),
      1.1,
      0.168,
    ) + line('M10.5 34q2.5-7 10-7.5m6 1.3h.1M57.5 32.5q5-2.8 7.8-8.3', 2.2),
    BLOBS.join(''),
    bumpy([
      [8, 46],
      [5, 40.5],
      [10, 34.5],
      [17, 33.5],
      [24, 29],
      [36, 28],
      [46, 29.5],
      [56, 28.5],
      [64, 32.5],
      [72, 35.5],
      [75.5, 42],
      [70, 47.5],
      [60, 47],
      [50, 49],
      [38, 48],
      [27, 49],
      [17, 47],
    ]) +
      bumpy([
        [18, 35],
        [15, 28],
        [20, 21],
        [29, 19.5],
        [36, 16],
        [45, 18],
        [50, 24],
        [50, 31],
        [43, 35.5],
        [33, 34.5],
        [25, 37],
      ]) +
      bumpy([
        [46, 33],
        [46, 26],
        [53, 22.5],
        [60, 25.5],
        [62, 31.5],
        [56, 36],
      ]) +
      line('M19 28q0-5 5.5-5.7m5-.3h.1M9.5 41q0-3.5 4-4.5M50 29.5q0-3 3-3.7', 2),
    form([
      [3, 41.5],
      [12, 35.5],
      [26, 35.8],
      [41, 32.5],
      [56, 35],
      [69, 35],
      [77.5, 40.5],
      [70, 46],
      [55, 46],
      [42, 49.3],
      [27, 46.8],
      [12, 47.5],
    ]) +
      line('M10.5 40.5q6-2.8 15-2.3', 2) +
      line('M36.5 42.8c-3-1.8-.5-4.3 5-4.5M50.5 39.3c4 1.3 2.5 3.7-1.5 4.4', 1.4) +
      [
        [25, 24, 3],
        [43, 17.5, 4.6],
        [59, 25.5, 2.6],
      ]
        .map(drip)
        .join(''),
  ];
  const shadow = (a, b) => `<ellipse cx="42" cy="46" rx="${a}" ry="${b}" fill="var(--cast)"/>`,
    ICON = ART.map(
      a => `<svg viewBox="0 0 80 56" aria-hidden="true">${shadow(37, 6)}${shadow(31, 4.2)}<g>${a}</g></svg>`,
    );

  /* ---- The flush ----
     Every moving part is a function of time in ms, sampled into one Web Animation per element, so the whole scene
     runs on the browser's clock with nothing to keep in step. Scene units: the toilet is 200 by 240. */
  const DROP = 540, // the (first) thing lands
    PULL = 860, // lever
    SWIRL = 940,
    GONE = 1540,
    END = 1700, // the promise resolves and the scene fades for 180 ms
    CX = 100,
    CY = 146; // middle of the water
  const at = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a))),
    soft = p => 1 - (1 - p) ** 3,
    rnd = (a, b) => a + Math.random() * (b - a),
    pick = a => a[Math.floor(Math.random() * a.length)],
    // A knock p seconds ago: swings out, rings and dies away
    ring = (p, decay, speed) => (p < 0 ? 0 : Math.exp(-decay * p) * Math.sin(speed * p)),
    move = (x, y, sx = 1, sy = sx, r = 0) =>
      `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${sx.toFixed(3)},${sy.toFixed(3)}) rotate(${r.toFixed(1)}deg)`;
  const film = (el, f, a = 0, b = END) =>
    el.animate(
      along(Math.ceil((b - a) / 20), p => f(a + (b - a) * p)),
      { duration: b - a, delay: a, fill: 'both' },
    );
  // Things that live on the tank. Someone new to spot now and then.
  const SHELF = [
    '<path d="M-10-15v11a10 4 0 0 0 20 0v-11z" fill="var(--por2)"/><path d="M-10-15v11a10 4 0 0 0 13 3.8v-15z" fill="var(--por)"/><ellipse cy="-15" rx="10" ry="4" fill="var(--hi)"/><ellipse cy="-15" rx="3.5" ry="1.5" fill="var(--shade)"/>',
    '<path d="M-1-9q-10-4-9-15q9 3 9 15M0-9q-3-12 4-19q6 9-2 19M1-9q3-9 12-9q-2 9-12 9" fill="#3f9a6a"/><path d="M-8-10h16l-2.5 10h-11z" fill="var(--c1)"/><path d="M3-10h5l-2.5 10h-4z" fill="#0003"/>',
    '<path d="M-13-9q0 9 11 9q13 0 13-12q-4 3-8 1q3-4 1-8q-2-4-7-4q-7 0-7 7q0 3 2 5q-5-2-5 2z" fill="#ffc93d"/><path d="M-12-6q2 6 10 6q13 0 13-12q-2 7-10 8.5q-7 1.5-13-2.5z" fill="#e39a1c"/><path d="M-10-18q-6 0-6 2.5q3 1.5 7 .5z" fill="#ee6c2f"/><circle cx="-5" cy="-18" r="1.3" fill="#3a1d14"/>',
  ];
  // Water thrown up in a crown: the far side goes behind the thing, the near side in front
  const CROWN =
      fill(
        loop(
          [
            [-26, 5],
            [-34, -8],
            [-43, -23],
            [-34, -18],
            [-27, -31],
            [-17, -22],
            [-8, -38],
            [1, -24],
            [11, -34],
            [18, -22],
            [29, -30],
            [34, -17],
            [44, -21],
            [34, -7],
            [26, 5],
          ],
          0.19,
        ),
        'water2',
      ) +
      line('M-48-31h.1M-31-41h.1M13-45h.1M50-29h.1', 5, 'water') +
      line('M-8-46h.1M33-39h.1', 3.5, 'foam'),
    LIP =
      fill(
        loop(
          [
            [-22, 8],
            [-32, -1],
            [-41, -14],
            [-30, -8],
            [-23, -17],
            [-13, -6],
            [-4, -12],
            [5, -5],
            [15, -15],
            [22, -7],
            [33, -16],
            [34, -3],
            [22, 8],
            [0, 12],
          ],
          0.19,
        ),
        'water',
      ) + line('M-38-10.5q3 4 6 6.5M-22-12.5q2 5 5 7M15-10.5q0 4 3 6M32-11q0 4-1 6', 1.8, 'foam');
  const scene = (things, [cw, ch]) =>
    `<svg viewBox="0 0 200 240"><path d="M-900 206h2000v1400h-2000z" fill="var(--floor)"/><path d="M-900 200h2000v8h-2000z" fill="var(--grout)"/><ellipse cx="101" cy="238" rx="97" ry="23" fill="var(--rug2)"/><ellipse cx="99.5" cy="235" rx="96" ry="22" fill="var(--rug)"/><ellipse cx="99.5" cy="235" rx="85" ry="17.5" fill="none" stroke="var(--rug2)" stroke-width="2.5" stroke-dasharray="7 6" stroke-linecap="round"/><g class="loo"><ellipse cx="106" cy="226" rx="62" ry="9" fill="var(--cast)"/><ellipse cx="106" cy="226" rx="50" ry="6" fill="var(--cast)"/>` +
    // tank, lid, shelf, lever
    `<path d="M46 32h108l-5 62q-1 12-12 12H63q-11 0-12-12z" fill="var(--por2)"/><path d="M46 32h98l-5 58q-1 11-12 11H62q-10 0-11-9z" fill="var(--por)"/><path d="M57 72l1.5 15" stroke="var(--hi)" stroke-width="4" stroke-linecap="round"/><g transform="translate(130 22)"><g class="shelf">${pick(SHELF)}</g></g><rect x="40" y="20" width="120" height="16" rx="8" fill="var(--por2)"/><rect x="40" y="20" width="117" height="12" rx="6" fill="var(--por)"/><path d="M49 25h34" stroke="var(--hi)" stroke-width="3" stroke-linecap="round"/><g transform="translate(66 50)"><g class="lever"><path d="M0 0h22" stroke="var(--deepteal)" stroke-width="9" stroke-linecap="round"/><path d="M0-1h21" stroke="var(--lev)" stroke-width="6.5" stroke-linecap="round"/></g><circle r="6" fill="var(--deepteal)"/><circle cx="-.7" cy="-1" r="4.6" fill="var(--lev)"/></g>` +
    // stand, bowl, rim
    `<path d="M64 168q9 30 2 42-10 3-10 11 0 5 6 5h76q6 0 6-5 0-8-10-11-7-12 2-42z" fill="var(--por2)"/><path d="M64 168q9 30 2 42-10 3-10 9 0 3 6 3h52q-8-26 0-54z" fill="var(--por)"/><path d="M25 138c0 38 32 58 75 58s75-20 75-58z" fill="var(--por2)"/><path d="M25 138c0 36 28 54 66 54 33-2 58-22 62-54z" fill="var(--por)"/><path d="M36 158q5 15 20 22" fill="none" stroke="var(--hi)" stroke-width="4" stroke-linecap="round"/><ellipse cx="100" cy="141" rx="77" ry="35" fill="var(--por2)"/><ellipse cx="100" cy="136" rx="77" ry="34" fill="var(--por)"/><path d="M30 131q10-20 46-25" fill="none" stroke="var(--hi)" stroke-width="4" stroke-linecap="round"/><ellipse cx="100" cy="138" rx="58" ry="24" fill="var(--por3)"/><ellipse cx="100" cy="143" rx="55" ry="19" fill="var(--por2)"/><ellipse cx="100" cy="149" rx="15" ry="5" fill="var(--deep)" opacity=".55"/>` +
    `<clipPath id="flb"><ellipse cx="100" cy="138" rx="58" ry="24"/></clipPath><g clip-path="url(#flb)"><g class="rush"><path d="M44 136c4-13 28-20 56-20s52 7 56 20q-5 7-9 2-5-5-9 1-5 5-10-1-5-5-10 0-4 5-9 0-5-4-10 0-5 4-10 0-4-4-9 0-5 5-10 0-4-5-9 1-4 5-8-1-5-6-9-1-6 5-10-1z" fill="var(--water)"/><path d="M60 126l-3 7M78 120.5l-2 8M100 119v8M121 120.5l2 8M140 126l3 7" fill="none" stroke="var(--foam)" stroke-width="2.5" stroke-linecap="round"/></g></g>` +
    // water, in perspective: drawn as a circle and flattened
    `<g transform="translate(${CX} ${CY})"><g class="water"><g transform="scale(1 .32)"><circle r="46" fill="var(--water2)"/><circle cx="-1" cy="-3" r="43.5" fill="var(--water)"/><circle class="tint" r="40" fill="var(--poo)"/><g class="eddy" fill="none" stroke="var(--foam)" stroke-width="5" stroke-linecap="round"><path d="M-36 0a36 36 0 0 1 30-35.5M36 0a36 36 0 0 1-30 35.5M-4-24a24 24 0 0 1 28 20M4 24a24 24 0 0 1-28-20M-11 3a11 11 0 0 1 11-14"/></g></g></g><g transform="scale(1 .32)" fill="none" stroke="var(--foam)">${'<circle class="wave" r="42" stroke-width="5"/>'.repeat(2)}</g></g>` +
    `<g transform="translate(${CX} ${CY})"><g class="crown">${CROWN}</g></g><clipPath id="flc"><path d="M-900-2000h2000v${2000 + CY}h${cw - 1000}a${cw} ${ch} 0 0 1 ${-2 * cw} 0h${cw - 1000}z"/></clipPath><g clip-path="url(#flc)">${things.map(x => `<g class="thing">${x}</g>`).join('')}<g transform="translate(${CX} ${CY + 8})"><g class="crown">${LIP}</g></g></g><g class="wet"></g></g></svg>`;
  // Falls from above the screen after a moment's hesitation, lands, bobs, then goes round and down
  const fall = (o, top, turn) => {
    const a0 = Math.atan2((o.y - CY) / 0.32, o.x - CX),
      d0 = Math.hypot(o.x - CX, (o.y - CY) / 0.32),
      from = o.F - 260,
      hang = o.hang ?? 1,
      peek = hang ? top + 16 : top - 50;
    return t => {
      let x = o.x,
        y,
        k = o.k,
        sx = 1,
        sy = 1,
        r = o.r,
        opacity = 1;
      if (t < o.F) {
        const p = at(t, from, o.F),
          w = hang * Math.sin(Math.PI * at(t, from - 90, from + 30));
        y = top - 50 + (peek - top + 50) * soft(at(t, from - 220, from - 60)) - 9 * w;
        y += (o.y - y) * p * p;
        sx = 1 + 0.1 * w - 0.16 * p;
        sy = 1 - 0.12 * w + 0.24 * p;
        k *= 1.16 - 0.16 * p;
        r *= 1 - 0.4 * p;
      } else {
        const q = (t - o.F) / 1000,
          s = 1.35 * o.squash * ring(q, 8, 24),
          stretch = Math.exp(-45 * q);
        y = o.y + o.sink * ring(q, 5, 15);
        sx = 1 + s - 0.16 * stretch;
        sy = 1 - s * 0.9 + 0.24 * stretch;
        r = o.r * (o.dive ? Math.max(0, 0.6 - q * 3.4) : 0.6 * Math.exp(-6 * q) * Math.cos(11 * q));
      }
      const s = at(t, SWIRL, GONE);
      if (s) {
        const d = s < 0.25 ? d0 + (25 - d0) * soft(s * 4) : 25 * (1 - ((s - 0.25) / 0.75) ** 1.6),
          a = a0 + turn * 14 * s ** 1.6;
        x = CX + d * Math.cos(a);
        y = CY + d * 0.32 * Math.sin(a) + 5 * s + (y - o.y);
        k *= 1 - 0.85 * s ** 2.2;
        r += turn * 220 * s ** 1.5;
        opacity = 1 - at(s, 0.93, 1);
      }
      return { transform: move(x, y, k * sx, k * sy, r), opacity };
    };
  };
  let stop = null; // ends the flush that is playing, if there is one
  async function flush(k) {
    if (stop) stop(true);
    document.querySelectorAll('#flush').forEach(x => x.remove()); // one still fading out
    if (calm() || document.hidden) return;
    const box = document.createElement('div');
    box.id = 'flush';
    box.setAttribute('aria-hidden', 'true');
    await new Promise(done => {
      // Every way out comes through here, once: the clock, a tap, a key, another flush, leaving the app
      const end = now => {
        if (stop !== end) return;
        stop = null;
        clearTimeout(timer);
        box.removeEventListener('click', tap);
        removeEventListener('keydown', tap);
        document.removeEventListener('visibilitychange', gone);
        removeEventListener('pagehide', gone);
        if (now) box.remove();
        else {
          box.classList.add('bye');
          setTimeout(() => box.remove(), 180);
        }
        done();
      };
      const tap = () => end(),
        gone = () => end(true),
        timer = setTimeout(tap, END);
      stop = end;
      box.addEventListener('click', tap);
      addEventListener('keydown', tap);
      document.addEventListener('visibilitychange', gone);
      addEventListener('pagehide', gone);
      try {
        play(box, k - 1);
      } catch {
        end(true);
      }
    });
  }
  function play(box, i) {
    const W = Math.min(innerWidth * 0.9, 380, innerHeight * 0.56),
      u = W / 200,
      pour = i === 6,
      turn = Math.random() < 0.5 ? 1 : -1,
      whole = `<g transform="translate(-41 -33)">${ART[i]}</g>`,
      // the top edge of the screen (below the notch) in scene units
      top =
        120 -
        (innerHeight * 0.54 - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st')) || 0)) /
          u;
    // What comes down, and how
    const one = { F: DROP, x: CX + rnd(-7, 7), y: CY - 3, k: 0.76, r: rnd(-14, 14), squash: 0.3, sink: 16 };
    const plan = [
      () =>
        PELLETS.map(([, , a, b, s], j) => [
          ball([0, 0, a, b, s]),
          {
            ...one,
            F: DROP - 70 + j * 46,
            hang: j ? 0 : 1,
            x: CX + [-4, 17, -21, 6, -9, 27][j] + rnd(-3, 3),
            y: CY + [-5, -1, 0, 3, 4, 1][j],
            k: 1,
            r: 0,
            squash: 0.18,
            sink: 9,
          },
        ]),
      () => [[whole, { ...one, squash: 0.36, sink: 20 }]],
      () => [[whole, { ...one, squash: 0.16, sink: 18 }]],
      // Smooth goes in nose first, disappears, and pops back up
      () => [[whole, { ...one, r: turn * 78, dive: 1, squash: 0.12, sink: 54 }]],
      () =>
        BLOBS.map((b, j) => [
          `<g transform="translate(${[-42, -20, -55][j]} ${[-27, -38, -39][j]})">${b}</g>`,
          {
            ...one,
            F: DROP - 50 + j * 95,
            hang: j ? 0 : 1,
            x: CX + [3, -19, 17][j] + rnd(-3, 3),
            y: CY + [-6, 1, 2][j],
            k: 0.8,
            r: rnd(-20, 20),
            squash: 0.34,
            sink: 12,
          },
        ]),
      () => [[whole, { ...one, k: 0.8, squash: 0.46, sink: 9 }]],
      () => {
        // A pour: one long wobbling ribbon that runs through the scene
        const len = CY - top + 20;
        return [
          [
            form(
              tube(
                along(14, t => [1.5 * Math.sin(t * 19), t * len]),
                t => 7 + 2 * Math.sin(t * 23) - 4 * (1 - t) ** 3,
              ),
              1,
            ) + line(`M-3 ${r1(len * 0.3)}v${r1(len * 0.22)}m.5 24v${r1(len * 0.2)}`, 2.2),
            { pour: len },
          ],
        ];
      },
    ][i]();
    box.innerHTML = scene(
      plan.map(x => x[0]),
      pour ? [11, 4] : [46, 14.5],
    );
    box.firstChild.style.width = W + 'px';
    document.body.append(box);
    const all = s => [...box.querySelectorAll(s)],
      get = s => box.querySelector(s),
      hits = pour ? [[430, 0.25]] : plan.map(([, o]) => [o.F, [0.3, 1.25, 1, 0.7, 0.6, 1.1][i]]);

    all('.thing').forEach((el, j) => {
      const o = plan[j][1];
      film(
        el,
        pour
          ? t => ({ transform: move(CX, top - o.pour - 20 + (o.pour * 2 + 60) * at(t, 170, 900) ** 1.15) })
          : fall(o, top, turn),
      );
    });
    const first = hits[0][0];
    film(get('.loo'), t => {
      const p = at(t, 0, 320),
        rise = Math.exp(-6 * p) * Math.cos(8 * p) * (1 - p);
      let s = 0.06 * rise - 0.03 * ring((t - PULL) / 1000, 9, 28) + 0.05 * ring((t - GONE + 20) / 1000, 9, 25);
      hits.forEach(([F, m]) => (s -= 0.06 * m * ring((t - F) / 1000, 9, 27)));
      const shake = Math.sin(t * 0.11) * Math.sin(Math.PI * at(t, SWIRL, GONE));
      return {
        transform: `translate(${shake.toFixed(2)}px,${(226 + 46 * rise).toFixed(2)}px) scale(${(1 - s * 0.6).toFixed(4)},${(1 + s).toFixed(4)}) translate(0,-226px)`,
      };
    });
    film(get('.shelf'), t => {
      const a = (t - first - 30) / 1000,
        b = (t - PULL - 60) / 1000,
        hop = p => (p > 0 && p < 0.3 ? Math.sin((p / 0.3) * Math.PI) : 0);
      return { transform: move(0, -4 * hop(a) - 3 * hop(b), 1, 1, 7 * ring(a, 7, 20) + 5 * ring(b, 7, 24)) };
    });
    film(get('.lever'), t => {
      const q = (t - PULL - 170) / 1000;
      return {
        transform: move(0, 0, 1, 1, 34 * (q < 0 ? soft(at(t, PULL, PULL + 90)) : Math.exp(-10 * q) * Math.cos(22 * q))),
      };
    });
    film(get('.rush'), t => {
      const p = at(t, PULL + 40, 1420);
      return {
        transform: `translate(0,113px) scale(1,${(soft(Math.min(1, p * 5)) * (1 - at(p, 0.72, 1) ** 1.5)).toFixed(3)}) translate(0,-113px)`,
      };
    });
    // The level drops with the swirl and springs back
    film(get('.water'), t => {
      const s = at(t, SWIRL + 90, GONE) ** 1.7,
        b = at(t, GONE - 20, END),
        k = t < GONE - 20 ? 1 - 0.68 * s : 0.32 + 0.68 * (1 - Math.exp(-5 * b) * Math.cos(9 * b) * (1 - b));
      return { transform: move(0, 5 * (t < GONE - 20 ? s : 1 - soft(b)), k) };
    });
    film(get('.eddy'), t => {
      const s = at(t, SWIRL - 60, GONE);
      return {
        transform: `rotate(${(turn * 900 * s ** 1.5).toFixed(1)}deg) scale(${turn},1)`,
        opacity: Math.min(1, s * 5, (1 - s) * 6),
      };
    });
    film(get('.tint'), t => {
      const s = at(t, SWIRL, GONE);
      return {
        transform: `scale(${((pour ? soft(at(t, 400, 880)) : 0) * (1 - 0.75 * s)).toFixed(3)})`,
        opacity: pour ? 1 - at(s, 0.6, 1) : 0,
      };
    });
    all('.wave').forEach((el, j) =>
      film(
        el,
        t => {
          const p = at(t, first + j * 130, first + 420 + j * 130);
          return { transform: `scale(${(0.25 + 0.75 * soft(p)).toFixed(3)})`, opacity: p && 0.9 * (1 - p) };
        },
        first,
        first + 560,
      ),
    );
    // Smooth slips in with barely a ripple; heavier things throw up a crown
    const size = [0.4, 1.1, 1, 0.5, 0.75, 1.05, 0.42][i];
    all('.crown').forEach(el =>
      film(
        el,
        t => {
          const p = at(t, first - 10, first + 190 + 160 * size);
          return {
            transform: move(
              (plan[0][1].x ?? CX) - CX,
              0,
              size * (0.78 + 0.36 * p),
              size * 1.1 * Math.sin(Math.PI * p ** 0.6),
            ),
            opacity: p < 1 ? 1 : 0,
          };
        },
        first - 10,
        first + 360,
      ),
    );
    // Loose drops, thrown and pulled back down by gravity
    const wet = get('.wet'),
      spray = (F, n, v, x, brown) => {
        for (let j = 0; j < n; j++) {
          const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle'),
            side = n > 1 ? (2 * j) / (n - 1) - 1 : 0, // fan them out evenly, then muddle
            x0 = x + side * 20 * v,
            vx = (side * 85 + rnd(-25, 25)) * v,
            vy = rnd(110, 360) * v * (1 - 0.25 * Math.abs(side)),
            life = (2 * vy) / 1050 + 0.05;
          el.setAttribute('r', r1(rnd(1.8, 4.6) * (0.7 + 0.3 * v)));
          el.setAttribute('fill', `var(--${brown && j % 3 ? 'poo' : j % 3 ? 'water' : 'foam'})`);
          wet.append(el);
          film(
            el,
            t => {
              const q = (t - F) / 1000,
                p = Math.min(1, q / life);
              return {
                transform: move(x0 + vx * q, CY - 4 - vy * q + 525 * q * q, 1 - 0.45 * p),
                opacity: p > 0 && p < 0.97 ? 1 : 0,
              };
            },
            F,
            F + life * 1000,
          );
        }
      };
    if (pour) for (let j = 0; j < 7; j++) spray(430 + j * 62, 3, 0.62, CX + rnd(-6, 6), true);
    else plan.forEach(([, o], j) => spray(o.F, [3, 15, 13, 7, 6, 14][i], [0.55, 1.1, 1, 0.75, 0.8, 0.95][i], o.x));
    // The last gulp
    spray(GONE, 3, 0.5, CX);
  }

  /* ---- Confetti: toilet paper. Each sheet rocks like a pendulum as it falls, and turns its dark side on the way ---- */
  function confetti(box) {
    if (calm() || document.hidden) return;
    box.querySelectorAll(':scope > .conf').forEach(x => x.remove());
    const d = document.createElement('div');
    d.className = 'conf';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = along(27, p => {
      const z = rnd(0.62, 1.15),
        time = rnd(2.1, 2.9) / z ** 0.5,
        beat = rnd(0.62, 0.95);
      return `<i style="left:${(p * 100 + rnd(-4, 4) - 3).toFixed(1)}%;--z:${z.toFixed(2)};--t:${time.toFixed(2)}s;--d:${rnd(0, 0.75).toFixed(2)}s;--x:${rnd(-50, 50).toFixed(0)}px;--b:${beat.toFixed(2)}s;--a:${rnd(18, 38).toFixed(0)}deg;--o:${rnd(-beat * 2, 0).toFixed(2)}s;--y:${rnd(-35, 35).toFixed(0)}deg"><b${Math.random() < 0.25 ? ' class="two"' : ''}></b></i>`;
    }).join('');
    const end = () => {
      clearTimeout(timer);
      d.remove();
      document.removeEventListener('visibilitychange', end);
      box.removeEventListener('close', end);
    };
    const timer = setTimeout(end, 4700);
    document.addEventListener('visibilitychange', end);
    box.addEventListener('close', end); // when the box is a dialog
    box.append(d);
  }

  return { icon: i => ICON[i], flush, confetti };
})();
const YAY = [
    'Nicely done.',
    'One for the books.',
    'Mission accomplished.',
    'Lighter already.',
    'Smooth operation.',
    'The paperwork is done.',
    'Right on schedule.',
    'A job well done.',
    'Wash your hands.',
    'All clear.',
    'Another one down.',
    'Duty fulfilled.',
    'You may be seated. Or not.',
    'Off it goes.',
  ],
  BIG = [1, 10, 25, 50, 75, 100, 150, 200, 250, 300, 365, 400, 500, 750, 1000];
