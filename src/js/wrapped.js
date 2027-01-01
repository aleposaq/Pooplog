/* wrapped */
const W = { type: 'week', at: new Date() },
  wrap = $('wrap'),
  deck = $('deck');
function stats(type, at) {
  const g = range(type, at),
    L = within(g),
    by = {},
    now = new Date(),
    last = g[1] > now ? now : add(g[1], -1);
  L.forEach(r => (by[r.d] = (by[r.d] || 0) + 1));
  const ds = Object.keys(by).sort(),
    top = Math.max(0, ...Object.values(by)),
    best = ds.filter(d => by[d] === top);
  let run = 0,
    streak = 0,
    p = '';
  ds.forEach(d => {
    run = p && day(add(D(p), 1)) === d ? run + 1 : 1;
    streak = Math.max(streak, run);
    p = d;
  });
  const kinds = K.map((_, i) => L.filter(r => r.k === i + 1).length),
    part = [0, 0, 0, 0];
  L.forEach(r => {
    const h = +r.t.slice(0, 2);
    part[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3]++;
  });
  const bars =
    type === 'year'
      ? [...'JFMAMJJASOND'].map((l, i) => [l, L.filter(r => +r.d.slice(5, 7) === i + 1).length])
      : [...'SMTWTFS'].map((l, i) => [l, L.filter(r => D(r.d).getDay() === i).length]);
  return {
    g,
    n: L.length,
    ds,
    top,
    best,
    streak,
    kinds,
    part,
    bars,
    days: Math.round((D(day(last)) - D(day(g[0]))) / 864e5) + 1,
    open: g[1] > now,
    prev: within(range(type, add(g[0], -1))).length,
  };
}
const rowsOf = (names, v) =>
  names
    .map(
      (x, i) =>
        `<div class="hb"><span>${x}</span><i style="width:${(v[i] / Math.max(...v)) * 100}%"></i><span>${v[i]}</span></div>`,
    )
    .join('');
function openWrap() {
  const { type } = W,
    s = stats(type, W.at),
    [a, b] = s.g,
    o = { month: 'short', day: 'numeric' };
  $('wname').textContent =
    type === 'week'
      ? fmt(a, o) + ' – ' + fmt(add(b, -1), o)
      : type === 'month'
        ? fmt(a, { month: 'long', year: 'numeric' })
        : String(a.getFullYear());
  $('wnext').disabled = s.open;
  $('wprev').disabled = !rows.some(r => r.d < day(a));
  const sl = (c, h) => `<section class="sl" style="background:${c}"><div>${h}</div></section>`;
  let H;
  W.n = s.n;
  if (!s.n)
    H = sl(
      '#f6a9bb',
      `<h3>Nothing to wrap yet</h3><p>Log a poop in this ${type} and its Wrapped will appear here.</p>`,
    );
  else {
    const k = lead(s.kinds),
      q = lead(s.part),
      m = lead(s.bars.map(x => x[1])),
      mx = Math.max(...s.bars.map(x => x[1]));
    const bd =
      s.best.length === 1
        ? fmt(D(s.best[0]), { weekday: 'long', month: 'short', day: 'numeric' })
        : many(s.best.length, 'day') + ' tied';
    const kn = k.map(i => K[i]).join(' and '),
      qn = q.length === 1 ? PN[q[0]] : 'All-hours pro';
    const gap = s.n - s.prev,
      cmp = !s.prev
        ? ''
        : `The ${type} before had ${s.prev}${s.open ? '.' : gap ? `, so that’s ${Math.abs(gap)} ${gap > 0 ? 'more' : 'fewer'}.` : ', so it’s dead even.'}`;
    H =
      sl(
        '#f6a9bb',
        `<p>${s.open ? `So far this ${type}, you logged` : `That ${type}, you logged`}</p><div class="huge" data-n="${s.n}">${s.n}</div><h3>${s.n === 1 ? 'poop' : 'poops'}</h3><p>${cmp}</p>`,
      ) +
      sl(
        '#ffc93d',
        `<p>Your biggest day</p><h3>${bd}</h3><p>${many(s.top, 'poop')}${s.best.length > 1 ? ' each' : ' in one day'}. Here’s the ${type} by ${type === 'year' ? 'month' : 'day of the week'}.</p><div class="cols">${s.bars.map(([l, v], i) => `<div class="${m.includes(i) ? 'hi' : ''}">${v || ''}<i style="height:${(v / mx) * 75}%"></i>${l}</div>`).join('')}</div>`,
      ) +
      sl(
        '#7fd8cf',
        `<p>${k.length > 1 ? 'Your signature styles, tied' : 'Your signature style'}</p><h3>${kn}</h3>${k.length === 1 ? `<div class="pic">${icon(k[0])}</div>` : ''}${rowsOf(K, s.kinds)}`,
      ) +
      sl(
        '#c9b1ff',
        `<p>Your poop personality</p><h3>${qn}</h3><p>${q.length === 1 ? `Most happened in the ${P[q[0]].toLowerCase()}, ${PT[q[0]]}.` : 'No single time of day wins.'}</p>${rowsOf(P, s.part)}`,
      ) +
      sl(
        '#ff9f6b',
        `<p>Longest streak</p><div class="huge" data-n="${s.streak}">${s.streak}</div><h3>${s.streak === 1 ? 'day' : 'days in a row'}</h3><p>You logged on ${s.ds.length} of ${many(s.days, 'day')}${s.open ? ' so far' : ''}.</p>`,
      ) +
      sl(
        '#f6a9bb',
        `<div class="sum"><p>${type === 'week' ? 'Weekly' : type === 'month' ? 'Monthly' : 'Yearly'} Wrapped</p><h3>${many(s.n, 'poop')}</h3><dl>${[
          ['Biggest day', bd],
          ['Style', kn],
          ['Personality', qn],
          ['Best streak', many(s.streak, 'day')],
          ['Days logged', `${s.ds.length} of ${s.days}`],
        ]
          .map(([x, y]) => `<div><dt>${x}</dt><dd>${y}</dd></div>`)
          .join('')}</dl></div>`,
      );
  }
  deck.innerHTML = H;
  $('dots').innerHTML = '<i></i>'.repeat(deck.children.length);
  if (!wrap.open) {
    wrap.showModal();
    document.documentElement.classList.add('lock');
  }
  deck.scrollLeft = 0;
  spot();
}
const pos = () => Math.round(deck.scrollLeft / (deck.clientWidth || 1));
function spot() {
  const i = pos();
  [...$('dots').children].forEach((x, j) => x.classList.toggle('on', j <= i));
  const c = deck.children[i];
  if (c && !c.classList.contains('live')) {
    c.classList.add('live');
    const h = c.querySelector('[data-n]');
    if (h) count(h, +h.dataset.n);
    if (W.n && i === deck.children.length - 1) confetti(wrap);
  }
  $('sback').disabled = i === 0;
  $('sgo').textContent = i >= deck.children.length - 1 ? 'Done' : 'Next';
}
function move(n) {
  deck.scrollTo({
    left: (pos() + n) * deck.clientWidth,
    behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
  });
}
deck.onscroll = spot;
deck.onclick = e => {
  if (e.clientX < deck.clientWidth * 0.3) move(-1);
  else if (pos() < deck.children.length - 1) move(1);
};
$('sback').onclick = () => move(-1);
$('sgo').onclick = () => (pos() >= deck.children.length - 1 ? wrap.close() : move(1));
wrap.onkeydown = ev => {
  if (ev.key === 'ArrowRight') {
    ev.preventDefault();
    move(1);
  }
  if (ev.key === 'ArrowLeft') {
    ev.preventDefault();
    move(-1);
  }
};
$('close').onclick = () => wrap.close();
wrap.onclose = () => document.documentElement.classList.remove('lock');
$('wprev').onclick = () => {
  W.at = add(range(W.type, W.at)[0], -1);
  openWrap();
};
$('wnext').onclick = () => {
  W.at = range(W.type, W.at)[1];
  openWrap();
};
document.querySelectorAll('[data-w]').forEach(
  b =>
    (b.onclick = () => {
      W.type = b.dataset.w;
      W.at = new Date();
      openWrap();
    }),
);
function drawWrap() {
  document.querySelectorAll('[data-w]').forEach(b => {
    const g = range(b.dataset.w, new Date()),
      c = within(g).length,
      t = b.dataset.w;
    b.innerHTML = `<span><b>This ${t}</b><small>${t === 'week' ? fmt(g[0], { month: 'short', day: 'numeric' }) + ' to ' + fmt(add(g[1], -1), { month: 'short', day: 'numeric' }) : t === 'month' ? fmt(g[0], { month: 'long' }) : g[0].getFullYear()}, so far</small></span><span class="num">${c}</span>`;
  });
  const now = day(new Date()),
    ms = [...new Set(rows.map(r => r.d.slice(0, 7)))]
      .filter(m => m < now.slice(0, 7))
      .sort()
      .reverse(),
    ys = [...new Set(rows.map(r => r.d.slice(0, 4)))]
      .filter(y => y < now.slice(0, 4))
      .sort()
      .reverse(),
    ws = [];
  for (let i = 1; i <= 4; i++) {
    const g = range('week', add(new Date(), -7 * i)),
      c = within(g).length;
    if (c) ws.push([g, c]);
  }
  const sec = (t, x) =>
      x.length
        ? `<h3 class="dh">${t}</h3><div class="cd" style="padding-block:4px"><ul class="rows pl">${x.join('')}</ul></div>`
        : '',
    li = (w, d, l, c) =>
      `<li><button class="chev" data-pw="${w}" data-at="${d}"><span>${l}</span><small>${many(c, 'poop')}</small></button></li>`,
    o = { month: 'short', day: 'numeric' };
  $('past').innerHTML =
    sec(
      'Recent weeks',
      ws.map(([g, c]) => li('week', day(g[0]), fmt(g[0], o) + ' to ' + fmt(add(g[1], -1), o), c)),
    ) +
      sec(
        'Past months',
        ms.map(m =>
          li(
            'month',
            m + '-01',
            nice(m + '-01', { month: 'long', year: 'numeric' }),
            rows.filter(r => r.d.startsWith(m)).length,
          ),
        ),
      ) +
      sec(
        'Past years',
        ys.map(y => li('year', y + '-01-01', y, rows.filter(r => r.d.startsWith(y)).length)),
      ) || '<p class="note">Finished weeks, months and years will collect here.</p>';
}
$('past').onclick = e => {
  const b = e.target.closest('[data-pw]');
  if (b) {
    W.type = b.dataset.pw;
    W.at = D(b.dataset.at);
    openWrap();
  }
};
