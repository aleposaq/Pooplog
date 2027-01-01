const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`,
  e = (x, y, a, b) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}"/>`;
const shape = [
  c(18, 34, 8) + c(38, 38, 9) + c(59, 33, 8) + c(29, 20, 7) + c(49, 19, 8),
  c(17, 31, 10) + c(29, 27, 11) + c(41, 31, 12) + c(53, 27, 11) + c(64, 31, 9),
  '<rect x="8" y="19" width="64" height="21" rx="10.5"/>',
  '<path d="M14 38C22 12 38 46 48 28S62 18 68 18" fill="none" stroke="var(--poo)" stroke-width="15" stroke-linecap="round"/>',
  e(20, 34, 12, 9) + e(44, 38, 13, 8) + e(62, 26, 10, 8) + e(38, 19, 11, 7),
  '<path d="M8 40q-3-9 6-11-1-10 10-9 4-10 14-5 11-6 15 5 12-1 10 9 11 2 7 11-7 7-15 3-7 6-15 1-8 5-15 0-10 4-17-4z"/>',
  '<path d="M6 38q4-9 18-7 8-6 20-3 16-4 22 5 12 4 5 10-14 6-34 5-28 1-31-10z"/>' + e(56, 16, 4, 5) + e(30, 17, 3, 4),
];
const extra = [
  '',
  '',
  '<path d="M24 20l4 7-3 5M42 19l-3 8 4 6M57 20l3 7" fill="none" stroke="var(--shade)" stroke-width="3" stroke-linecap="round"/>',
  '<path d="M18 32q5-9 10-4" fill="none" stroke="var(--shine)" stroke-width="3.5" stroke-linecap="round"/>',
  '',
  '<path d="M20 34q6 4 12 0M44 30q6 4 11 0" fill="none" stroke="var(--shade)" stroke-width="3" stroke-linecap="round"/>',
  '<path d="M22 37q12-4 24-1" fill="none" stroke="var(--shine)" stroke-width="3" stroke-linecap="round"/>',
];
const icon = i =>
  `<svg viewBox="0 0 80 56" aria-hidden="true"><ellipse cx="40" cy="48" rx="32" ry="4" fill="var(--line)"/><g fill="var(--poo)" ${i == 1 || i == 0 || i == 4 ? 'stroke="var(--shade)" stroke-width="2"' : ''}>${shape[i]}</g>${extra[i]}</svg>`;
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches,
  wait = ms => new Promise(f => setTimeout(f, ms));
function once(el, c, ms = 600) {
  el.classList.remove(c);
  void el.offsetWidth;
  el.classList.add(c);
  setTimeout(() => el.classList.remove(c), ms);
}
function count(el, to) {
  if (calm() || !to) {
    el.textContent = to;
    return;
  }
  const a = performance.now(),
    run = t => {
      const p = Math.min(1, Math.max(0, (t - a) / 700));
      el.textContent = Math.round(to * (1 - (1 - p) ** 3));
      if (p < 1 && el.isConnected) requestAnimationFrame(run);
    };
  requestAnimationFrame(run);
}
function confetti(box) {
  if (calm()) return;
  const d = document.createElement('div');
  d.className = 'conf';
  d.innerHTML = Array.from(
    { length: 36 },
    () =>
      `<i style="left:${Math.random() * 100}%;--x:${Math.random() * 120 - 60}px;--r:${Math.random() * 900 - 450}deg;animation-delay:${Math.random() * 0.7}s"></i>`,
  ).join('');
  box.append(d);
  setTimeout(() => d.remove(), 3300);
}
async function flush(k) {
  if (calm()) return;
  const d = document.createElement('div');
  d.id = 'flush';
  d.setAttribute('aria-hidden', 'true');
  d.innerHTML = `<svg viewBox="0 0 200 240"><path d="M62 150q4 44 14 62-10 6-10 18h68q0-12-10-18 10-18 14-62z" fill="#f3e6ea"/><path d="M108 150h30q-4 44-14 62 10 6 10 18h-20z" fill="#dcc3cb"/><rect x="44" y="20" width="112" height="84" rx="14" fill="#fff"/><path d="M132 20h10q14 0 14 14v56q0 14-14 14h-10z" fill="#ead7dd"/><rect x="38" y="12" width="124" height="18" rx="9" fill="#fff"/><rect class="lev" x="84" y="4" width="32" height="10" rx="5" fill="#08696f"/><ellipse cx="100" cy="134" rx="74" ry="36" fill="#fff"/><path d="M26 134a74 36 0 0 0 148 0v8a74 40 0 0 1-148 0z" fill="#dcc3cb"/><ellipse cx="100" cy="132" rx="54" ry="23" fill="#e3ced5"/><ellipse cx="100" cy="137" rx="46" ry="17" fill="#7fd8cf"/><ellipse class="ring" cx="100" cy="137" rx="42" ry="15" fill="none" stroke="#fff" stroke-width="4"/><path class="swirl" d="M100 97a40 40 0 1 1-40 40a30 30 0 1 1 30 30a20 20 0 1 1 20-20" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><g class="drop"><svg x="60" y="106" width="80" height="56">${icon(
    k - 1,
  )
    .replace(/^<svg[^>]*>|<\/svg>$/g, '')
    .replace(/<ellipse cx="40" cy="48"[^>]*>/, '')}</svg></g><g class="spl" fill="#7fd8cf">${[
    [-50, -60],
    [-26, -84],
    [4, -94],
    [32, -80],
    [54, -56],
  ]
    .map(([x, y], i) => `<circle cx="${80 + i * 10}" cy="130" r="${i % 2 ? 5 : 7}" style="--x:${x}px;--y:${y}px"/>`)
    .join('')}</g></svg>`;
  document.body.append(d);
  await Promise.race([wait(1950), new Promise(f => (d.onclick = f))]);
  d.classList.add('bye');
  setTimeout(() => d.remove(), 240);
}
const YAY = [
    'Logged. Nicely done.',
    'Logged. Another one for the books.',
    'Logged. Mission accomplished.',
    'Logged. Lighter already.',
  ],
  BIG = [1, 10, 25, 50, 75, 100, 150, 200, 250, 300, 365, 400, 500, 750, 1000];
