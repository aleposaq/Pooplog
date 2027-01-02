/* wrapped: a shelf of recaps and the story viewer that opens them. Other files see only drawWrap, openWrap and stats. */
const { drawWrap, openWrap, stats } = (() => {
  const box = $('wrap'),
    stage = $('wst'),
    deck = $('deck'),
    MD = { month: 'short', day: 'numeric' },
    WMD = { weekday: 'long', month: 'short', day: 'numeric' },
    TYPES = ['week', 'month', 'year'],
    WORD = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
  const word = n => WORD[n] || String(n),
    cap = s => s[0].toUpperCase() + s.slice(1),
    times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : word(n) + ' times'),
    list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1)),
    poops = n => many(n, 'poop'),
    clampd = (x, a, b) => Math.min(b, Math.max(a, x)),
    at = d => hm(d.d, d.t);

  /* numbers */
  function stats(type, when) {
    const g = range(type, when),
      a = day(g[0]),
      z = day(g[1]),
      now = new Date(),
      td = day(now),
      open = g[1] > now,
      all = sorted(),
      first = all[0]?.d || td,
      L = all.filter(r => r.d >= a && r.d < z),
      by = {};
    L.forEach(r => (by[r.d] = (by[r.d] || 0) + 1));
    const ds = Object.keys(by).sort(),
      top = Math.max(0, ...Object.values(by)),
      // Days before the very first entry are not counted as misses.
      from = first > a && first < z ? first : a,
      end = open ? [td, ds.at(-1) || td].sort()[1] : day(add(g[1], -1));
    const runs = [];
    ds.forEach(d => {
      const r = runs.at(-1);
      if (r && dd(r.to, d) === 1) {
        r.to = d;
        r.n++;
      } else runs.push({ n: 1, from: d, to: d });
    });
    const streak = Math.max(0, ...runs.map(r => r.n)),
      long = runs.filter(r => r.n === streak),
      hours = Array(24).fill(0),
      part = [0, 0, 0, 0];
    L.forEach(r => {
      const h = +r.t.slice(0, 2);
      hours[h]++;
      part[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3]++;
    });
    let gap = null;
    for (let i = 1; i < L.length; i++) {
      const ms = D(L[i].d, L[i].t) - D(L[i - 1].d, L[i - 1].t);
      if (!gap || ms > gap.ms) gap = { ms, a: L[i - 1], b: L[i] };
    }
    // The period before, and how much of it had happened by this same point.
    const pg = range(type, add(g[0], -1)),
      pa = day(pg[0]),
      key = d => (type === 'year' ? d.slice(5) : type === 'month' ? d.slice(8) : D(d).getDay()),
      before = all.filter(r => r.d >= pa && r.d < a),
      t = clock(now),
      same = open ? before.filter(r => key(r.d) < key(td) || (key(r.d) === key(td) && r.t <= t)).length : before.length;
    return {
      type,
      g,
      L,
      n: L.length,
      by,
      ds,
      top,
      best: ds.filter(d => by[d] === top),
      streak,
      long,
      kinds: K.map((_, i) => L.filter(r => r.k === i + 1).length),
      part,
      hours,
      bars:
        type === 'year'
          ? [...'JFMAMJJASOND'].map((l, i) => [l, L.filter(r => +r.d.slice(5, 7) === i + 1).length])
          : [...'SMTWTFS'].map((l, i) => [l, L.filter(r => D(r.d).getDay() === i).length]),
      from,
      late: from !== a,
      days: L.length || open ? dd(from, end) + 1 : 0,
      open,
      gap,
      pg,
      first,
      prev: before.length,
      same,
      fair: before.length > 0 && first <= day(add(pg[0], { week: 0, month: 2, year: 14 }[type])),
    };
  }
  const lasting = ms => {
    const m = Math.round(ms / 6e4),
      h = Math.round(m / 60);
    if (m < 60) return [`${m} min`];
    if (m < 1440) return [`${Math.floor(m / 60)} hr`, ...(m % 60 ? [`${m % 60} min`] : [])];
    return [many(Math.floor(h / 24), 'day'), ...(h % 24 ? [`${h % 24} hr`] : [])];
  };
  function title(type, g) {
    const y = new Date().getFullYear(),
      e = add(g[1], -1);
    if (type === 'year') return String(g[0].getFullYear());
    if (type === 'month') return fmt(g[0], { month: 'long', year: 'numeric' });
    const s =
      g[0].getMonth() === e.getMonth() ? fmt(g[0], MD) + ' – ' + e.getDate() : fmt(g[0], MD) + ' – ' + fmt(e, MD);
    return e.getFullYear() === y ? s : `${s}, ${e.getFullYear()}`;
  }
  const name = (type, g) =>
    type === 'week' ? 'the week before' : type === 'month' ? fmt(g[0], { month: 'long' }) : String(g[0].getFullYear());

  /* Each of these is exact: the largest that fits is used, and the remainder is said out loud. */
  const ONE = [
    [2, 'sock in a pair'],
    [3, 'wheel on a tricycle'],
    [4, 'suit in a deck of cards'],
    [5, 'ring on the Olympic flag'],
    [6, 'side of a die'],
    [7, 'dwarf in Snow White'],
    [8, 'leg on a spider'],
    [9, 'life a cat claims to have'],
    [10, 'pin in a bowling lane'],
    [11, 'player on a soccer team'],
    [12, 'egg in a dozen'],
    [15, 'ball in a rack of pool'],
    [18, 'hole on a golf course'],
    [20, 'number around a dartboard'],
    [24, 'hour in a day'],
    [26, 'letter of the alphabet'],
    [32, 'piece in a chess set'],
    [36, 'black key on a piano'],
    [50, 'star on the US flag'],
    [52, 'card in a deck'],
    [64, 'square on a chessboard'],
    [81, 'square in a sudoku'],
    [88, 'key on a piano'],
    [100, 'tile in a Scrabble bag'],
    [101, 'Dalmatian in the movie'],
    [118, 'element in the periodic table'],
    [144, ''],
    [180, 'degree in a U-turn'],
    [206, 'bone in an adult body'],
    [225, 'square on a Scrabble board'],
    [361, 'crossing on a Go board'],
    [365, 'day in a year'],
    [500, 'sheet in a ream of paper'],
    [720, 'minute from noon to midnight'],
    [1000, 'word a picture is worth'],
    [1440, 'minute in a day'],
  ];
  function likeness(n) {
    if (n < 2) return 'One is a start.';
    const [m, w] = ONE.filter(x => x[0] <= n).at(-1),
      x = n - m;
    return m === 144
      ? `A dozen dozen is called a gross. That’s ${x ? `one gross and ${x} more` : 'exactly one'}.`
      : `One for every ${w}${x ? `, with ${x} to spare` : ', exactly'}.`;
  }

  /* drawing */
  const big = (lines, max = 92) =>
      `<h3 class="w-h" data-fit="${max}">${lines.map(l => `<span>${l}</span>`).join(' ')}</h3>`,
    k = t => `<p class="w-k">${t}</p>`,
    p = t => `<p class="w-p">${t}</p>`,
    pic = (i, x, y, w) => icon(i).replace('<svg', `<svg x="${x}" y="${y}" width="${w}" height="${w * 0.7}"`);

  const curtain = side =>
    `<svg class="w-cur ${side}" viewBox="0 0 200 400" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h200v392q-20 14-40 0-20 14-40 0-20 14-40 0-20 14-40 0-20 14-40 0z" fill="var(--c)"/>${[0, 1, 2, 3, 4].map(i => `<path d="M${i * 40 + 26} 0h14v392q-6 5-14 6z" fill="var(--c2)"/><path d="M${i * 40 + 5} 0h6v397h-6z" fill="var(--c3)"/>`).join('')}</svg>`;
  const shower =
    '<svg class="w-shower" viewBox="0 0 120 150" aria-hidden="true"><path d="M60 4v14" stroke="#dcc3cb" stroke-width="14"/><path d="M57 4v14" stroke="#fff" stroke-width="8"/><path d="M18 46q0-34 42-34t42 34z" fill="#fff"/><path d="M78 15q24 6 24 31H84q0-20-6-31z" fill="#dcc3cb"/><rect x="12" y="44" width="96" height="10" rx="5" fill="#ead7dd"/><g fill="#fff">' +
    [24, 42, 60, 78, 96]
      .map(
        (x, i) =>
          `<rect x="${x - 3}" y="${64 + (i % 2) * 16}" width="6" height="18" rx="3"/><rect x="${x - 3}" y="${104 + (i % 2) * 18}" width="6" height="18" rx="3"/>`,
      )
      .join('') +
    '</g></svg>';
  const foam = `<svg class="w-foam" viewBox="0 0 390 60" aria-hidden="true"><g fill="#ead7dd">${[
    [60, 40, 20],
    [132, 42, 18],
    [214, 40, 21],
    [286, 41, 19],
    [338, 44, 15],
  ]
    .map(([x, y, r]) => `<circle cx="${x + 3}" cy="${y + 3}" r="${r}"/>`)
    .join('')}</g><g fill="#fff">${[
    [34, 46, 14],
    [60, 40, 20],
    [92, 46, 15],
    [132, 42, 18],
    [172, 47, 14],
    [214, 40, 21],
    [252, 47, 14],
    [286, 41, 19],
    [318, 48, 12],
    [338, 44, 15],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`)
    .join('')}</g></svg>`;

  function cards(s) {
    const { type, n, open, g, kinds, bars } = s,
      C = [],
      so = open ? ' so far' : '',
      inn = open ? `So far this ${type}` : type === 'week' ? 'In one week' : 'In ' + name(type, g),
      few = { week: 3, month: 4, year: 5 }[type],
      // bg, tile line, text on dark?
      card = (cls, [bg, grout, dark], say, html) => C.push({ cls, bg, grout, dark, say, html }),
      PINK = ['#f6a9bb', '#fbc8d3'],
      MINT = ['#7fd8cf', '#a3e4dd'],
      TEAL = ['#08696f', '#1b797e', 1],
      PLUM = ['#4a2231', '#5a2c3d', 1],
      BUTTER = ['#ffc93d', '#ffc93d'],
      used = kinds.filter(Boolean).length;

    if (!n) {
      card(
        'w-none',
        PINK,
        `Nothing logged ${open ? 'this ' + type + ' yet' : 'in this ' + type}.`,
        `<svg class="w-art" viewBox="0 0 300 320" aria-hidden="true"><path d="M30 60h240" stroke="#b56a7d" stroke-width="14" stroke-linecap="round"/><path d="M30 56h240" stroke="#fff" stroke-width="10" stroke-linecap="round"/><rect x="66" y="26" width="168" height="62" rx="12" fill="#b9825a"/><path d="M66 66h168v10q0 12-12 12H78q-12 0-12-12z" fill="#8a5230"/><path d="M96 30v54M130 30v54M164 30v54M198 30v54" stroke="#a66f47" stroke-width="3"/><path d="M196 88h34v32l-8 7-8-7-9 7-9-7z" fill="#fff"/></svg>${big(['All quiet', open ? 'so far' : 'that ' + type])}${p(open ? `Log one and your ${type} starts to take shape here.` : 'Nothing was logged, so there is nothing to tell.')}`,
      );
      return C;
    }

    const sig = lead(kinds),
      when = lead(s.part),
      sole = sig.length === 1,
      months = bars.filter(x => x[1]).length;

    if (type === 'year')
      card(
        'w-cover',
        PINK,
        `Your year on the throne${so}. ${g[0].getFullYear()}.`,
        `${k(`Your year on the throne${open ? ',<br>so far' : ''}`)}<div class="w-yr" aria-hidden="true"><span>${String(g[0].getFullYear()).slice(0, 2)}</span><span>${String(g[0].getFullYear()).slice(2)}</span></div><svg class="w-throne" viewBox="0 0 260 300" aria-hidden="true"><ellipse cx="136" cy="288" rx="96" ry="10" fill="#d98a9f"/><path d="M78 196q6 54 20 72-12 8-12 22h88q0-14-12-22 14-18 20-72z" fill="#f3e6ea"/><path d="M140 196h42q-6 54-20 72 12 8 12 22h-26q-2-60-8-94z" fill="#dcc3cb"/><rect x="62" y="62" width="136" height="98" rx="16" fill="#fff"/><path d="M168 62h14q16 0 16 16v66q0 16-16 16h-14z" fill="#ead7dd"/><rect x="54" y="52" width="152" height="22" rx="11" fill="#fff"/><path d="M180 52h15a11 11 0 0 1 0 22h-15z" fill="#ead7dd"/><rect x="76" y="86" width="26" height="9" rx="4.500" fill="#08696f"/><path d="M40 178a90 42 0 0 0 180 0v10a90 47 0 0 1-180 0z" fill="#dcc3cb"/><ellipse cx="130" cy="176" rx="90" ry="40" fill="#fff"/><ellipse cx="130" cy="174" rx="66" ry="26" fill="#e3ced5"/><ellipse cx="130" cy="180" rx="57" ry="19" fill="#7fd8cf"/><path d="M84 176q12-12 34-14" fill="none" stroke="#c9f0ec" stroke-width="5" stroke-linecap="round"/><g class="w-crown"><path d="M92 52L84 8l24 18L130 0l22 26 24-18-8 44z" fill="#ffc93d"/><path d="M140 12l12 14 24-18-8 44h-26z" fill="#f0ad1c"/><rect x="90" y="42" width="80" height="12" rx="6" fill="#ffdc7d"/><circle cx="130" cy="34" r="5.500" fill="#c2255c"/></g></svg>`,
      );

    card(
      `w-total ${type === 'week' ? 'dip' : 'drape'}`,
      type === 'year' ? MINT : PINK,
      `${inn}: ${poops(n)}. ${likeness(n)}`,
      `${k(inn)}<div class="w-room" style="${type === 'year' ? '--c:#f6a9bb;--c2:#e48ba1;--c3:#fbc8d3' : '--c:#7fd8cf;--c2:#5cc0b6;--c3:#a9e7e0'}"><i class="w-rod"></i><div class="w-num" data-fit="${n < 10 ? 390 : 330}"><span>${n}</span></div>${shower}${type === 'week' ? '' : curtain('l') + curtain('r')}${foam}</div><div class="w-tub">${big([n === 1 ? 'poop' : 'poops'], 74)}${p(likeness(n))}</div>`,
    );

    const hanging = () => {
      const year = type === 'year',
        v = bars.map(x => x[1]),
        mx = Math.max(...v),
        m = lead(v),
        nm = i =>
          year ? fmt(new Date(2027, i, 1), { month: 'long' }) : fmt(new Date(2027, 7, 1 + i), { weekday: 'long' }),
        now = new Date(),
        last = open ? (year ? now.getMonth() : now.getDay()) : 99,
        even = m.length > 2,
        h =
          m.length === 1
            ? [nm(m[0]), open ? 'leads so far' : year ? 'took the crown' : 'led the week']
            : m.length === 2
              ? [nm(m[0]), 'and ' + nm(m[1])]
              : mx === 1
                ? ['One at', 'a time']
                : [cap(word(m.length)) + (WORD[m.length] ? '-way' : ' way'), 'tie'];
      card(
        'w-hang ask' + (year ? ' yr' : ''),
        TEAL,
        `${h.join(' ')}, with ${poops(mx)}${m.length > 1 ? ' each' : ''}.`,
        `${k(year ? 'Month by month' : 'Day by day')}${big(h, 64)}${p(mx === 1 && even ? 'Never more than one a day. Very tidy.' : `${poops(mx)}${even ? ' each on ' + list(m.map(nm)) : m.length > 1 ? ' each' : ''}.`)}<div class="w-rolls" role="img" aria-label="${v
          .map((x, i) => (i > last ? '' : `${nm(i)} ${x}`))
          .filter(Boolean)
          .join(', ')}">${bars
          .map(
            ([l, x], i) =>
              `<div class="${m.includes(i) ? 'hi' : ''} ${i > last ? 'later' : ''}" style="--v:${x / mx};--d:${(0.15 + (m.includes(i) ? v.length * 0.05 + 0.25 : i * 0.05)).toFixed(2)}s"><b>${l}</b>${x ? `<div class="w-clip"><div class="w-paper"><span>${x}</span></div></div>` : ''}</div>`,
          )
          .join('')}</div>`,
      );
    };
    const wall = () => {
      const lead0 = D(day(g[0])).getDay(),
        len = dd(day(g[0]), day(g[1])),
        td = day(new Date()),
        all = s.ds.length === s.days && s.days > 2,
        cells = Array.from({ length: len }, (_, i) => day(add(g[0], i)));
      card(
        'w-wall',
        MINT,
        `You logged on ${s.ds.length} of ${many(s.days, 'day')}${so}.`,
        `${k(`Days with a visit${open ? ', so far' : ''}`)}${all ? big(['Every', 'single day'], 76) : big([`${s.ds.length} of ${s.days}`], 120)}<div class="w-cal" role="img" aria-label="A wall with one tile for each day. Darker tiles had more.">${'SMTWTFS'.replace(/./g, '<em>$&</em>')}${cells
          .map(
            (d, i) =>
              `<i class="${d > td ? 'later' : d < s.from ? 'later' : ''}" data-c="${Math.min(3, s.by[d] || 0)}" style="${i ? '' : `grid-column:${lead0 + 1};`}--d:${(0.15 + ((i + lead0) % 7) * 0.03 + Math.floor((i + lead0) / 7) * 0.09).toFixed(2)}s">${s.by[d] ? `<b>${s.by[d]}</b>` : ''}</i>`,
          )
          .join(
            '',
          )}</div>${p(s.late ? `Counted from ${nice(s.from, MD)}, when your log began.` : 'One tile a day. The number is how many.')}`,
      );
    };
    const pile = () => {
      const d = s.best.at(-1),
        one = s.best.length === 1,
        E = s.L.filter(r => r.d === d),
        N = Math.min(E.length, 12),
        w = Math.min(225, 370 / (0.4 * N + 0.3)),
        lean = [0, 0.07, -0.05, 0.05, -0.08, 0.03];
      card(
        'w-pile',
        BUTTER,
        one ? `Your biggest day was ${nice(d, WMD)}, with ${s.top}.` : `${s.best.length} days tied at ${s.top}.`,
        `${k(`Your biggest day${so}`)}${big(one ? [nice(d, { weekday: 'long' }), nice(d, MD)] : [cap(word(s.best.length)) + '-way', 'tie'], 88)}${p(one ? `${cap(word(s.top))} in one day.` : `${cap(word(s.top))} each on ${list(s.best.map(x => nice(x, MD)))}.`)}<div class="w-heap" style="--s:${w.toFixed(0)}">${E.slice(
          0,
          N,
        )
          .map(
            (r, i) =>
              `<div style="--i:${i};--x:${lean[i % 6]};--d:${(0.15 + i * 0.16).toFixed(2)}s">${icon(r.k - 1)}<span>${at(r)}</span></div>`,
          )
          .join(
            '',
          )}</div><p class="w-floor">${E.length > N ? `The first ${N} of ${E.length}` : one ? '' : 'Pictured: ' + nice(d, MD)}</p>`,
      );
    };
    const style = () => {
      const c = kinds[sig[0]],
        two = sig.length === 2,
        h = sole ? K[sig[0]].split(' ') : two ? [K[sig[0]], '& ' + K[sig[1]]] : ['Anything', 'goes'],
        line =
          used === 1
            ? `All ${n} of them.`
            : sole
              ? `${c} of ${n}, more than ${c * 2 > n && used > 2 ? 'all the rest put together' : 'any other kind'}.`
              : two
                ? `Tied at ${c} each.`
                : `${cap(word(sig.length))} kinds tied at ${c} each.`;
      card(
        'w-sig ask n' + Math.min(3, sig.length),
        PINK,
        `Your signature${so}: ${list(sig.map(i => K[i]))}. ${line}`,
        `${k(sole ? `Your signature${so}` : `Your signature${so} is a tie`)}<div class="w-star" aria-hidden="true">${sig.map(i => `<div><div class="w-sil">${icon(i)}</div><div class="w-real">${icon(i)}</div></div>`).join('')}</div><div class="w-shelf">${big(h, 84)}${p(line)}<div class="w-seven" role="img" aria-label="${K.map((x, i) => `${x} ${kinds[i]}`).join(', ')}">${K.map((_, i) => `<div class="${kinds[i] ? '' : 'nil'} ${sig.includes(i) ? 'hi' : ''}">${icon(i)}<b>${kinds[i]}</b></div>`).join('')}</div></div>`,
      );
    };
    const clockCard = () => {
      const tie = when.length > 1,
        q = when[0],
        c = s.part[q],
        h = tie ? ['All-hours', 'pro'] : PN[q].split(' '),
        mx = Math.max(...s.hours),
        sky = tie ? 4 : q;
      const scene = [
        ['#c9f0ec', '<circle class="w-sun" cx="96" cy="196" r="54" fill="#ffc93d"/>'],
        ['#a5e3ee', '<circle class="w-sun" cx="206" cy="84" r="46" fill="#ffc93d"/>'],
        ['#ff9f6b', '<circle class="w-sun" cx="150" cy="226" r="66" fill="#ffd98a"/>'],
        ['#2a1320', ''],
        ['#a5e3ee', '<circle class="w-sun" cx="84" cy="96" r="42" fill="#ffc93d"/>'],
      ][sky];
      const cloud = (x, y, f) =>
          `<path d="M${x} ${y}h74a15 15 0 0 0-2-30 22 22 0 0 0-40-6 17 17 0 0 0-28 11 13 13 0 0 0-4 25z" fill="${f}"/>`,
        moon = (x, y) =>
          `<g class="w-sun"><circle cx="${x}" cy="${y}" r="42" fill="#ffeec2"/><circle cx="${x - 12}" cy="${y - 10}" r="8" fill="#f0d695"/><circle cx="${x + 14}" cy="${y + 12}" r="11" fill="#f0d695"/><circle cx="${x + 12}" cy="${y - 18}" r="5" fill="#f0d695"/></g>`,
        star = a => a.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffeec2"/>`).join('');
      const sights = [
        cloud(180, 110, '#fff') + cloud(60, 82, '#fff'),
        cloud(50, 128, '#fff') + cloud(170, 190, '#fff'),
        cloud(36, 104, '#ffc39f') + cloud(190, 146, '#ffc39f'),
        moon(196, 104) +
          star([
            [58, 60, 4],
            [96, 128, 3],
            [66, 196, 4.5],
            [128, 70, 3],
            [238, 196, 4],
            [178, 214, 3],
            [120, 178, 3.5],
          ]),
        cloud(36, 190, '#fff') +
          `<path d="M150 20h136v260H150z" fill="#2a1320"/>` +
          moon(218, 96) +
          star([
            [176, 60, 3],
            [256, 168, 4],
            [186, 180, 4],
            [222, 214, 3],
          ]),
      ][sky];
      card(
        'w-time ask',
        [MINT, PINK, TEAL, PLUM, MINT][sky],
        `Your bathroom personality${so}: ${h.join(' ')}. ${tie ? 'No single time of day wins.' : `${c} of ${n} in the ${P[q].toLowerCase()}.`}`,
        k('Your bathroom personality' + so) +
          `<svg class="w-window" viewBox="0 0 300 330" aria-hidden="true"><defs><clipPath id="wpane"><rect x="20" y="20" width="260" height="260" rx="6"/></clipPath></defs><path d="M12 14h288v282H12z" fill="#0002"/><rect x="4" y="4" width="292" height="292" rx="16" fill="#fff"/><g clip-path="url(#wpane)"><path d="M20 20h260v260H20z" fill="${scene[0]}"/>${scene[1]}${sights}</g><path d="M144 20h12v260h-12zM20 140h260v12H20z" fill="#fff"/><path d="M156 20h4v120h-4zM156 152h4v128h-4zM20 152h124v4H20zM160 152h120v4H160z" fill="#ead7dd"/><rect x="-14" y="290" width="328" height="24" rx="12" fill="#fff"/><path d="M-6 310h312a12 12 0 0 1-8 4H2a12 12 0 0 1-8-4z" fill="#ead7dd"/><use href="#w-duck" x="214" y="234" width="72" height="60"/></svg>${big(h, 76)}${p(tie ? `${cap(list(when.map(i => P[i].toLowerCase())))} tie at ${c} each.` : `${c} of ${n} ${q === 3 ? 'at night' : 'in the ' + P[q].toLowerCase()}, ${q === 2 ? 'between ' : ''}${PT[q].replace(' to ', q === 2 ? ' and ' : ' to ')}.`)}<div class="w-day" role="img" aria-label="${P.map((x, i) => `${x} ${s.part[i]}`).join(', ')}">${Array.from(
            { length: 24 },
            (_, i) => (i + 5) % 24,
          )
            .map(
              (x, i) =>
                `<i class="${when.includes(i < 7 ? 0 : i < 12 ? 1 : i < 17 ? 2 : 3) ? 'hi' : ''}" style="--v:${s.hours[x] / mx}"></i>`,
            )
            .join('')}${[
            [0, 5],
            [7, 12],
            [12, 17],
            [17, 22],
          ]
            .map(([x, h2]) => `<em style="left:${(x / 24) * 100}%">${hr(h2)}</em>`)
            .join('')}</div>`,
      );
    };
    const ducks = () => {
      const N = s.streak,
        r = s.long.at(-1),
        has = new Set(rows.map(x => x.d));
      let real = N;
      for (let d = D(r.from); has.has(day((d = add(d, -1)))); ) real++;
      for (let d = D(r.to); has.has(day((d = add(d, 1)))); ) real++;
      let per = N,
        size = 0;
      // the biggest ducks that fit, without leaving one or two behind on the last row
      for (let c = 3; c <= N; c++) {
        const w = Math.min(128, 356 / c, 320 / Math.ceil(N / c) / 0.84);
        if (w > size && (N % c || c) * 2 >= c) [size, per] = [w, c];
      }
      const lines = Array.from({ length: Math.ceil(N / per) }, (_, i) => Math.min(per, N - i * per)),
        // the water darkens from the surface down to the colour of the caption
        deep = i => `color-mix(in srgb,#08696f ${Math.round(((i + 1) / lines.length) * 100)}%,#4dbdb3)`,
        line =
          real > N
            ? `Part of a longer run of ${real}.`
            : s.long.length > 1
              ? `You did it ${times(s.long.length)}. Latest: ${nice(r.from, MD)} to ${nice(r.to, MD)}.`
              : `${nice(r.from, MD)} to ${nice(r.to, MD)}.`;
      card(
        'w-ducks',
        type === 'week' ? MINT : PINK,
        `Longest streak${so}: ${N} days in a row. ${line}`,
        `${k(`Longest streak${so}`)}<div class="w-row1"><b class="w-n2">${N}</b>${big(['days', 'in a row'], 58)}</div><div class="w-pond" aria-hidden="true" style="--s:${size.toFixed(1)}">${lines.map((c, i) => `<div style="--d:${(0.1 + i * 0.07).toFixed(2)}s;--w:${deep(i)};--b:${i ? deep(i - 1) : 'transparent'}"><div>${'<svg><use href="#w-duck"/></svg>'.repeat(c)}</div></div>`).join('')}</div><div class="w-deep">${p('All your ducks in a row.')}${p(line)}</div>`,
      );
    };
    const wait = () => {
      const f = r => `${nice(r.d, { weekday: 'short', ...MD })}, ${at(r)}`;
      card(
        'w-door',
        ['#8a5230', '#8a5230', 1],
        `Longest vacancy${so}: ${lasting(s.gap.ms).join(' ')}, from ${f(s.gap.a)} to ${f(s.gap.b)}.`,
        `<svg class="w-planks" viewBox="0 0 390 844" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h390v844H0z" fill="#9c6038"/><path d="M0 0h390v844H0z" fill="#8a5230"/><path d="M34 98h322v364H34zM34 500h322v300H34z" fill="#6f3f22"/><path d="M40 106h316v356H40zM40 508h316v292H40z" fill="#a66b42"/><path d="M40 106h308v348H40zM40 508h308v284H40z" fill="#955b36"/></svg>${k(`Longest vacancy${so}`)}<svg class="w-lock" viewBox="0 0 260 260" aria-hidden="true"><circle cx="137" cy="138" r="120" fill="#5f351c"/><circle cx="130" cy="130" r="120" fill="#fff"/><path d="M130 250a120 120 0 0 0 104-180q10 124-104 180z" fill="#ead7dd"/><g clip-path="url(#wslot)"><g class="w-disc"><path d="M0 130a130 130 0 0 1 260 0z" fill="#c2255c"/><path d="M0 130a130 130 0 0 0 260 0z" fill="#08696f"/><path id="warc" d="M56 130a74 74 0 0 1 148 0" fill="none"/><text text-anchor="middle"><textPath href="#warc" startOffset="50%">OCCUPIED</textPath></text><text text-anchor="middle" transform="rotate(180 130 130)"><textPath href="#warc" startOffset="50%">VACANT</textPath></text></g></g><clipPath id="wslot"><path d="M26 130a104 104 0 0 1 208 0h-52a52 52 0 0 0-104 0z"/></clipPath><circle cx="134" cy="136" r="40" fill="#dcc3cb"/><circle cx="130" cy="131" r="40" fill="#fff"/><g class="w-turn"><rect x="119" y="96" width="22" height="70" rx="11" fill="#ead7dd"/><rect x="119" y="96" width="14" height="70" rx="7" fill="#fbf2f4"/></g></svg>${big(lasting(s.gap.ms), 92)}${p(`${f(s.gap.a)} to<br>${f(s.gap.b)}`)}`,
      );
    };
    const rare = () => {
      const c = Math.min(...kinds.filter(Boolean)),
        w = kinds.map((v, i) => (v === c ? i : -1)).filter(i => i >= 0),
        two = w.length > 1;
      card(
        'w-rare',
        TEAL,
        `Rarest sighting${so}: ${list(w.map(i => K[i]))}, ${times(c)}${two ? ' each' : ''}.`,
        `${k(`Rarest sighting${so}`)}<svg class="w-frame" viewBox="0 0 320 330" aria-hidden="true"><g class="w-swing"><path d="M160 14L64 92M160 14l96 78" stroke="#8a5230" stroke-width="4"/><rect x="20" y="92" width="292" height="232" rx="10" fill="#064f54"/><rect x="12" y="84" width="292" height="232" rx="10" fill="#ffc93d"/><path d="M304 94v212q0 10-10 10H22q-10 0-10-10l18-14h256V102l18-18z" fill="#e09f12"/><path d="M34 106h248v188H34z" fill="#c98a0b"/><path d="M38 110h244v184H38z" fill="#fff7f3"/><path d="M38 256h244v38H38z" fill="#f3e0da"/>${two ? pic(w[0], 48, 166, 112) + pic(w[1], 160, 166, 112) : pic(w[0], 62, 140, 196)}</g><circle cx="160" cy="14" r="8" fill="#6a3b20"/><circle cx="158" cy="12" r="4" fill="#b9825a"/></svg><div class="w-plaque">${big(two ? [K[w[0]], '& ' + K[w[1]]] : [K[w[0]]], 56)}${p(`Spotted ${times(c)}${two ? ' each' : ''} in ${n}.`)}</div>`,
      );
    };
    const scale = () => {
      const diff = n - s.same,
        was = name(type, s.pg),
        here = name(type, g),
        deg = (diff / Math.max(n, s.same, 1)) * 78,
        h = diff ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)}` : 'Even',
        line = open
          ? `${n} so far. By this point in ${was} you had ${s.same}.`
          : `${n} in ${here}, ${s.prev} in ${was}.`,
        ticks = Array.from(
          { length: 13 },
          (_, i) =>
            `<path d="M165 70v${i % 3 ? 8 : 15}" transform="rotate(${(i - 6) * 13} 165 176)" stroke="#3a1d14" stroke-width="${i % 3 ? 3 : 5}" stroke-linecap="round"/>`,
        ).join('');
      card(
        'w-scale ask',
        PLUM,
        `Compared with ${was}: ${diff ? `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'}` : 'even'}. ${line}`,
        `${k(`Weighed against ${was}`)}<svg class="w-plate" viewBox="0 0 340 340" aria-hidden="true"><rect x="10" y="12" width="330" height="328" rx="60" fill="#351722"/><rect width="330" height="328" rx="60" fill="#e48ba1"/><path d="M60 0h210a60 60 0 0 1 52 30v200q0 84-84 84H30A60 60 0 0 1 0 268V60A60 60 0 0 1 60 0z" fill="#f6a9bb"/><path d="M53 176a112 112 0 0 1 224 0z" fill="#e48ba1" transform="translate(5 5)"/><path d="M49 176a116 116 0 0 1 232 0z" fill="#fff"/>${ticks}<g class="w-needle" style="--r:${deg.toFixed(1)}deg"><path d="M159 176l6-96 6 96z" fill="#c2255c"/></g><path d="M145 176a20 20 0 0 1 40 0z" fill="#3a1d14"/><path d="M38 206v70M60 206v88M270 206v88M292 206v70" stroke="#e48ba1" stroke-width="6" stroke-linecap="round"/><text x="165" y="272" font-size="${{ 1: 96, 2: 96, 3: 84, 4: 66 }[h.length] || 54}">${h}</text></svg>${big([diff ? `A ${diff > 0 ? 'busier' : 'quieter'}` : 'A dead-even', type], 76)}${p(line)}`,
      );
    };
    const mosaic = () => {
      const td = day(new Date()),
        y = g[0].getFullYear(),
        month = (l, m) =>
          `<div><b>${l}</b>${Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => {
            const d = `${y}-${p2(m + 1)}-${p2(i + 1)}`;
            return `<i class="${d > td || d < s.from ? 'later' : 'c' + Math.min(3, s.by[d] || 0)}"></i>`;
          }).join('')}</div>`;
      card(
        'w-mosaic',
        ['#f8c9d5', '#f8c9d5'],
        `You logged on ${s.ds.length} of ${many(s.days, 'day')}${so}.`,
        `${k(`Your year in tiles${open ? ', so far' : ''}`)}${big([`${s.ds.length} of ${s.days}`], 84)}${p(s.late ? `days, counted from ${nice(s.from, MD)}` : 'days with a visit')}<div class="w-tiles" role="img" aria-label="One tile for each day of the year. Darker tiles had more.">${[...'JFMAMJJASOND'].map(month).join('')}</div><p class="w-key"><i class="c0"></i>None<i class="c1"></i>1<i class="c2"></i>2<i class="c3"></i>3 or more</p>`,
      );
    };

    const compare = s.fair && s.same > 0 && (!open || dd(day(g[0]), day(new Date())) >= { month: 4, year: 13 }[type]),
      shy = Math.min(...kinds.filter(Boolean)),
      odd = used > 2 && shy * 2 <= Math.max(...kinds) && kinds.filter(v => v === shy).length < 3,
      waited = s.gap && n >= 3 && s.gap.ms >= 1296e5;
    if (type === 'week') {
      if (s.ds.length > 1) hanging();
      else if (s.top > 1) pile();
      if (n >= few) style();
      if (s.streak === 7) ducks();
    } else if (type === 'month') {
      if (n > 1) wall();
      if (s.top > 1 && s.best.length < 5) pile();
      if (n >= few) style();
      if (n >= 5) clockCard();
      if (s.streak >= 7 || (s.streak > 2 && !waited)) ducks();
      else if (waited) wait();
      if (odd && shy === 1 && n >= 15) rare();
      if (compare) scale();
    } else {
      if (months > 1) hanging();
      if (s.top > 1 && s.best.length < 5) pile();
      if (n >= few) style();
      if (n >= 5) clockCard();
      if (s.streak > 2) ducks();
      if (waited) wait();
      if (odd && n >= 15) rare();
      if (compare) scale();
      if (n > 1) mosaic();
    }

    const R = summary(s);
    card(
      'w-sum',
      PINK,
      `${title(type, g)} Wrapped. ${poops(n)}${so}. ${R.map(x => x.join(': ')).join('. ')}.`,
      `<div class="w-till"><div class="w-holder" aria-hidden="true"><i></i><b></b></div><div class="w-clip"><div class="w-slip" style="--n:${R.length}"><p class="w-k">${title(type, g)}${so}</p><div class="w-tot"><b class="n${String(n).length}">${n}</b><span><i aria-hidden="true">${icon(sig[0])}</i>${n === 1 ? 'poop' : 'poops'}</span></div><dl>${R.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div></div></div><div class="w-end"><button id="wshare">${SHARE}</button><button id="wdone">Done</button></div>`,
    );
    return C;
  }
  const SHARE = matchMedia('(pointer:coarse)').matches ? 'Share' : 'Save image';
  /* The same lines go on the last card and in the shared image, so nothing leaves the phone that was not on screen. */
  function summary(s) {
    const { type, n, kinds, bars } = s,
      sig = lead(kinds),
      q = lead(s.part),
      m = lead(bars.map(x => x[1])),
      R = [['Days logged', `${s.ds.length} of ${s.days}`]];
    if (n === 1)
      return [
        ['Day', nice(s.ds[0], { weekday: 'short', ...MD })],
        ['Time', at(s.L[0])],
        ['Style', K[sig[0]]],
      ];
    if (type === 'year' && m.length === 1 && bars.filter(x => x[1]).length > 1)
      R.push(['Busiest month', fmt(new Date(2027, m[0], 1), { month: 'long' })]);
    if (s.top > 1)
      R.push([
        'Biggest day',
        s.best.length === 1 ? `${nice(s.best[0], MD)}, with ${s.top}` : `${s.top}, on ${word(s.best.length)} days`,
      ]);
    if (n > 2) R.push(['Signature', sig.length < 3 ? list(sig.map(i => K[i])) : 'Anything goes']);
    if (n >= 5) R.push(['Personality', q.length === 1 ? PN[q[0]] : 'All-hours pro']);
    if (s.streak > 1) R.push(['Longest streak', many(s.streak, 'day')]);
    if (s.gap && n > 2) R.push(['Longest wait', lasting(s.gap.ms).join(' ')]);
    if (type === 'week' && s.fair) R.push([s.open ? 'Last week by now' : 'Week before', String(s.same)]);
    return R.slice(0, 6);
  }

  /* the shared image */
  // Icons are drawn from the page's own markup, with computed colours written in so they survive outside the page.
  async function still(i) {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;--line:#d98a9f';
    d.innerHTML = icon(i);
    stage.append(d);
    const svg = d.firstElementChild;
    svg.querySelectorAll('*').forEach(el => {
      const c = getComputedStyle(el);
      for (const a of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity'])
        el.setAttribute(a, c.getPropertyValue(a));
      for (const a of ['class', 'style']) el.removeAttribute(a);
    });
    svg.setAttribute('width', 800);
    svg.setAttribute('height', 560);
    svg.style.cssText = '';
    const src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    d.remove();
    const im = new Image();
    im.src = src;
    await im.decode();
    return im;
  }
  async function poster(s) {
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      F = (size, w = 700) => (x.font = `${w} ${size}px Fredoka, system-ui, sans-serif`),
      INK = '#3a1d14';
    c.width = 1080;
    c.height = 1920;
    await Promise.all([700, 600, 500].map(w => document.fonts.load(`${w} 100px Fredoka`, 'Poop 0123')));
    const art = await still(lead(s.kinds)[0]);
    const shape = (f, ...a) => {
        x.fillStyle = f;
        x.beginPath();
        x.roundRect(...a);
        x.fill();
      },
      say = (t, px, y, size, f = INK, w = 700, al = 'center', max = 760) => {
        F(size, w);
        const wide = x.measureText(t).width;
        if (wide > max) F((size * max) / wide, w);
        x.fillStyle = f;
        x.textAlign = al;
        x.fillText(t, px, y);
      },
      perf = y => {
        x.strokeStyle = '#e3ced5';
        x.lineWidth = 5;
        x.lineCap = 'round';
        x.setLineDash([2, 17]);
        x.beginPath();
        x.moveTo(190, y);
        x.lineTo(890, y);
        x.stroke();
        x.setLineDash([]);
      };
    x.fillStyle = '#f6a9bb';
    x.fillRect(0, 0, 1080, 1920);
    x.fillStyle = '#fbc8d3';
    for (let i = 0; i <= 8; i++) x.fillRect(i * 135 - 3, 0, 6, 1920);
    for (let i = 0; i <= 14; i++) x.fillRect(0, i * 135 + 12, 1080, 6);
    const R = summary(s),
      top = 250 + (6 - R.length) * 50,
      bottom = top + 820 + R.length * 102;
    // the sheet, then the rail and the roll it hangs from
    const sheet = (f, ox, oy) => {
      x.fillStyle = f;
      x.beginPath();
      x.moveTo(140 + ox, top + 20 + oy);
      x.lineTo(940 + ox, top + 20 + oy);
      x.lineTo(940 + ox, bottom + oy);
      for (let i = 20; i > 0; i--) {
        x.lineTo(120 + ox + i * 40, bottom + oy + 22);
        x.lineTo(100 + ox + i * 40, bottom + oy);
      }
      x.closePath();
      x.fill();
    };
    shape('#d98a9f', 134, top - 146, 840, 214, 66);
    sheet('#d98a9f', 24, 22);
    sheet('#fff', 0, 0);
    shape('#f3e6ea', 140, top + 30, 800, 32, 0);
    shape('#d98a9f', 20, top - 62, 1060, 34, 17);
    shape('#fff', -40, top - 76, 1160, 34, 17);
    shape('#ead7dd', -40, top - 54, 1160, 12, 6);
    shape('#fff', 110, top - 168, 860, 214, 66);
    x.save();
    x.beginPath();
    x.roundRect(110, top - 168, 860, 214, 66);
    x.clip();
    shape('#ead7dd', 110, top - 6, 860, 60, 0);
    shape('#dcc3cb', 898, top - 168, 72, 214, 0);
    x.restore();
    say(title(s.type, s.g) + (s.open ? ', so far' : ''), 540, top + 148, 66, INK, 600);
    perf(top + 204);
    const num = String(s.n);
    say(num, 540, top + 548, 430, INK, 700, 'center', 700);
    say(s.n === 1 ? 'poop' : 'poops', 540, top + 664, 110, '#8a5230');
    perf(top + 726);
    R.forEach(([a, b], i) => {
      const y = top + 826 + i * 102;
      say(a, 200, y, 44, '#74503f', 500, 'left', 300);
      say(b, 880, y, 48, INK, 600, 'right', 390);
    });
    x.save();
    x.translate(860, bottom + 30);
    x.rotate(-0.12);
    x.drawImage(art, -210, -170, 420, 294);
    x.restore();
    say('Poop log Wrapped', 90, 1838, 54, INK, 700, 'left');
    return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(Error('no image'))), 'image/png'));
  }
  const slug = s =>
    `poop-wrapped-${s.type === 'year' ? s.g[0].getFullYear() : s.type === 'month' ? day(s.g[0]).slice(0, 7) : day(s.g[0])}.png`;
  // Drawn ahead of time: the share sheet only opens straight from a tap.
  const ready2 = () =>
    (W.art ??= poster(W.s).then(
      b => (W.file = new File([b], slug(W.s), { type: 'image/png' })),
      () => (W.art = null),
    ));
  async function share() {
    const b = $('wshare'),
      me = W;
    feedback.tap();
    if (!me.file) {
      b.textContent = 'One second…';
      await ready2();
      if (W !== me || !b.isConnected) return;
      b.textContent = SHARE;
      if (!me.file) return void (b.textContent = 'Couldn’t draw it. Try again');
    }
    const f = me.file;
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches)
      try {
        return await navigator.share({ files: [f] });
      } catch (x) {
        if (x.name === 'AbortError' || x.name === 'InvalidStateError') return;
      }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    b.textContent = 'Saved';
    setTimeout(() => (b.textContent = SHARE), 2200);
  }

  /* the viewer: W is the story on screen, W.i the card it is on or moving to */
  let W = { i: 0, C: [] };
  const near = (type, g, way) => {
    // the closest period with something in it, so stepping never lands on an empty one
    const a = day(g[0]),
      z = day(g[1]),
      L = sorted(),
      r = way < 0 ? L.filter(x => x.d < a).at(-1) : L.find(x => x.d >= z);
    return r && D(r.d);
  };
  function fit() {
    const u = parseFloat(getComputedStyle(deck.firstElementChild).fontSize) / 20,
      E = [...deck.querySelectorAll('[data-fit]')];
    E.forEach(e => (e.style.fontSize = '100px'));
    const size = E.map(e =>
      Math.min(+e.dataset.fit * u, (99 * e.clientWidth) / Math.max(1, ...[...e.children].map(x => x.offsetWidth))),
    );
    E.forEach((e, i) => (e.style.fontSize = size[i].toFixed(1) + 'px'));
  }
  function build(type, when) {
    const s = stats(type, when),
      C = cards(s);
    W = { type, at: when, s, C, i: 0 };
    $('wname').textContent = title(type, s.g);
    $('wprev').disabled = !near(type, s.g, -1);
    $('wnext').disabled = !near(type, s.g, 1);
    deck.innerHTML = C.map(
      (c, i) =>
        `<section class="w-c ${c.cls} ${c.dark ? 'dk' : ''}" style="left:${i * 100}%;--bg:${c.bg};--grout:${c.grout}" role="group" aria-label="Card ${i + 1} of ${C.length}">${c.html}</section>`,
    ).join('');
    $('dots').innerHTML = '<i><b></b></i>'.repeat(C.length);
    if (!s.open && s.n) opened(type, s.g);
    if (box.open) fit();
  }
  function openWrap(type, when = new Date(), from) {
    const first = !box.open;
    build(type, when);
    if (first) {
      const r = from && from.getBoundingClientRect();
      stage.style.transformOrigin = r ? `${r.left + r.width / 2}px ${r.top + r.height / 2}px` : '';
      stage.style.transform = '';
      box.classList.remove('bye');
      box.style.setProperty('--dim', 1);
      metas = [...document.querySelectorAll('meta[name=theme-color]')].map(m => [m, m.content]);
      $('sgo').disabled = false; // it takes the first focus
      box.showModal();
      document.documentElement.classList.add('lock');
      fit();
    }
    place(0, false);
    show(0, first ? 260 : 60);
    if (!first) once(stage, 'swap', 320);
    // Until someone has turned a card once, the first one leans aside to show there is another.
    if (W.C.length > 1 && !pref.get('wrapped-hint') && !calm()) {
      const me = W;
      setTimeout(() => W === me && box.open && !G1 && !W.i && move(0), 2800);
    }
  }
  // Browser chrome and the status bar take the colour of the card.
  let metas = [];
  const paint = () => metas.forEach(([m]) => (m.content = W.C[W.i].bg));
  function place(x, glide) {
    deck.style.transition = glide ? 'transform .42s cubic-bezier(.22,1,.36,1)' : 'none';
    deck.style.transform = `translate3d(calc(${-100 * W.i}% + ${x}px),0,0)`;
  }
  let liveT = 0;
  function show(i, delay = 0) {
    W.i = i;
    [...deck.children].forEach((c, j) => {
      c.inert = j !== i;
      c.classList.toggle('far', Math.abs(j - i) > 1);
    });
    [...$('dots').children].forEach((d, j) => d.classList.toggle('on', j <= i));
    stage.classList.toggle('dk', !!W.C[i].dark);
    paint();
    const on = document.activeElement,
      last = i === W.C.length - 1;
    $('sback').disabled = i === 0;
    $('sgo').disabled = last;
    if (on === $('sgo') && last) ($('wshare') || $('close')).focus();
    if (on === $('sback') && !i) $('sgo').focus();
    clearTimeout(liveT);
    const c = deck.children[i];
    liveT = setTimeout(() => {
      $('wsay').textContent = W.C[i].say;
      if (c.classList.contains('live')) return;
      c.classList.add('live');
      if (last && W.s.n && !W.s.open) confetti(stage);
    }, delay);
    if (i >= W.C.length - 2 && W.s.n) setTimeout(() => box.open && ready2(), 900);
  }
  function move(n) {
    const i = clampd(W.i + n, 0, W.C.length - 1);
    if (i === W.i) {
      // nowhere to go: a small nudge says so
      place(n < 0 ? 26 : n ? -26 : -64, true);
      setTimeout(() => !G1 && place(0, true), n ? 110 : 320);
      return;
    }
    show(i, 120);
    place(0, true);
    if (i > 0) pref.set('wrapped-hint', '1');
  }
  async function closeWrap(how = 'bye') {
    if (!box.open || box.classList.contains('bye')) return;
    G1 = null;
    clearTimeout(liveT);
    box.classList.add('bye');
    if (!calm()) {
      if (how === 'drop') {
        stage.style.transition = 'transform .24s ease-in';
        stage.style.transform = `translateY(${innerHeight}px) scale(.9)`;
      } else {
        stage.style.transition = 'transform .24s ease-in,opacity .2s .04s';
        stage.style.transform = 'scale(.3)';
        stage.style.opacity = 0;
      }
      box.style.setProperty('--dim', 0);
      await new Promise(f => setTimeout(f, 240));
    }
    box.close();
    tidyUp();
  }
  // Runs at once after our own close, and from the event if the browser closes the dialog by itself.
  function tidyUp() {
    if (box.open || !deck.firstChild) return;
    document.documentElement.classList.remove('lock');
    box.classList.remove('bye');
    stage.style.cssText = '';
    deck.innerHTML = '';
    $('wsay').textContent = '';
    metas.forEach(([m, was]) => (m.content = was));
    metas = [];
    const key = `${W.type}:${day(W.s.g[0])}`;
    if (cur === 'wrap') {
      drawWrap();
      const b = document.querySelector(`#t-wrap [data-key="${key}"]`) || document.querySelector(`[data-w=${W.type}]`);
      b?.focus({ preventScroll: true });
      if (b) once(b, 'just', 700);
    }
  }
  box.onclose = tidyUp;
  box.oncancel = e => {
    e.preventDefault();
    closeWrap();
  };

  /* One finger does it all: tap a side, drag across, or pull down to put it away. */
  let G1 = null;
  const offset = el => new DOMMatrixReadOnly(getComputedStyle(el).transform);
  stage.onpointerdown = e => {
    if (!e.isPrimary || e.button || e.target.closest('button') || box.classList.contains('bye')) return;
    const w = stage.clientWidth;
    G1 = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      base: offset(deck).m41 + W.i * w,
      w,
      way: '',
      log: [],
    };
    place(G1.base, false); // catch it mid-slide
  };
  stage.onpointermove = e => {
    const g = G1;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.way) {
      if (Math.hypot(dx, dy) < 8) return;
      g.way = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 ? 'y' : 'no';
      try {
        stage.setPointerCapture(g.id);
      } catch {}
    }
    g.log.push([e.timeStamp, e.clientX, e.clientY]);
    while (g.log.length > 2 && e.timeStamp - g.log[0][0] > 90) g.log.shift();
    if (g.way === 'x') {
      let x = g.base + dx;
      if ((W.i === 0 && x > 0) || (W.i === W.C.length - 1 && x < 0)) x *= 0.3;
      place(x, false);
    } else if (g.way === 'y') {
      const y = Math.max(0, dy);
      stage.style.transition = 'none';
      stage.style.transformOrigin = '50% 0';
      stage.style.transform = `translateY(${y}px) scale(${1 - Math.min(0.12, y / 2600)})`;
      stage.classList.add('held');
      box.style.setProperty('--dim', Math.max(0, 1 - y / 500));
    }
  };
  const release = (e, ok) => {
    const g = G1;
    if (!g || e.pointerId !== g.id) return;
    G1 = null;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y,
      [a, b] = [g.log[0], g.log.at(-1)],
      dt = a && b && e.timeStamp - b[0] < 80 ? Math.max(1, b[0] - a[0]) : 0,
      vx = dt ? (b[1] - a[1]) / dt : 0,
      vy = dt ? (b[2] - a[2]) / dt : 0;
    if (g.way === 'y') {
      stage.classList.remove('held');
      if (ok && (dy > 130 || (vy > 0.5 && dy > 24))) return closeWrap('drop');
      stage.style.transition = 'transform .35s cubic-bezier(.2,.9,.3,1)';
      stage.style.transform = '';
      box.style.setProperty('--dim', 1);
      return place(0, true);
    }
    if (g.way === 'x') {
      const go1 =
          ok &&
          (Math.abs(vx) > 0.35 ? -Math.sign(vx) : Math.abs(g.base + dx) > g.w * 0.32 ? -Math.sign(g.base + dx) : 0),
        i = clampd(W.i + (go1 || 0), 0, W.C.length - 1);
      if (i !== W.i) {
        // keep the finger's position as the index changes underneath it
        const x = offset(deck).m41;
        W.i = i;
        place(x + i * g.w, false);
        void deck.offsetWidth;
        show(i, 90);
        pref.set('wrapped-hint', '1');
      }
      return place(0, true);
    }
    // A long press is someone reading or saving the card, not a tap.
    if (ok && !g.way && e.timeStamp - g.t < 450)
      return move(e.clientX - stage.getBoundingClientRect().left < g.w * 0.3 ? -1 : 1);
    place(0, true);
  };
  stage.onpointerup = e => release(e, true);
  stage.onpointercancel = e => release(e, false);
  stage.oncontextmenu = e => e.preventDefault();
  stage.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'wshare') share();
    else if (b.id === 'wdone' || b.id === 'close') {
      feedback.tap();
      closeWrap();
    } else if (b.id === 'wprev' || b.id === 'wnext') {
      const to = near(W.type, W.s.g, b.id === 'wprev' ? -1 : 1);
      if (!to) return;
      feedback.tap();
      openWrap(W.type, to);
    }
  };
  $('sback').onclick = () => move(-1);
  $('sgo').onclick = () => move(1);
  addEventListener('keydown', e => {
    if (!box.open) return;
    const n = { ArrowRight: 1, ArrowLeft: -1, ' ': 1 }[e.key];
    if (!n || (e.key === ' ' && e.target.closest('button'))) return;
    e.preventDefault();
    move(n);
  });
  addEventListener('resize', () => {
    if (!box.open) return;
    fit();
    place(0, false);
  });

  /* the shelf */
  const tag = (type, g) => type[0] + day(g[0]),
    seen = () => new Set(pref.get('wrapped-seen', '').split(' ')),
    opened = (type, g) => pref.set('wrapped-seen', [...seen().add(tag(type, g))].filter(Boolean).slice(-400).join(' '));
  const WRAPS = [
    ['#f6a9bb', '#e48ba1'],
    ['#7fd8cf', '#5cc0b6'],
    ['#ffc93d', '#f0ad1c'],
    ['#ff9f6b', '#e9834c'],
  ];
  const roll = (type, g, label, c, i, was) =>
    `<button class="w-roll ${was ? 'was' : ''}" data-pw="${type}" data-at="${day(g[0])}" data-key="${type}:${day(g[0])}" style="--w:${WRAPS[i % 4][0]};--w2:${WRAPS[i % 4][1]}" aria-label="${title(type, g)}, ${poops(c)}${was ? '' : ', not opened yet'}"><svg viewBox="0 0 72 88" aria-hidden="true"><use href="#${was ? 'w-bare' : 'w-wrapd'}"/></svg><b>${label}</b><small>${c}</small></button>`;
  function drawWrap() {
    const now = new Date(),
      td = day(now),
      saw = seen(),
      per = {};
    rows.forEach(r => (per[r.d] = (per[r.d] || 0) + 1));
    const days = Object.keys(per).sort(),
      sum = ([a, z]) => {
        a = day(a);
        z = day(z);
        return days.reduce((t, d) => t + (d >= a && d < z ? per[d] : 0), 0);
      };
    document.querySelectorAll('[data-w]').forEach(b => {
      const t = b.dataset.w,
        g = range(t, now),
        c = sum(g),
        len = dd(day(g[0]), day(g[1])),
        i = dd(day(g[0]), td) + 1;
      b.setAttribute('aria-label', `This ${t}: ${poops(c)} so far. Day ${i} of ${len}.`);
      b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" class="bed"/><circle cx="50" cy="50" r="41" class="run" pathLength="100" stroke-dasharray="${((i / len) * 100).toFixed(1)} 100" transform="rotate(-90 50 50)"/><text x="50" y="50" dy=".35em" ${c > 99 ? `class="${c > 999 ? 'sm' : 'md'}"` : ''}>${c}</text></svg><b>This ${t}</b><small>Day ${i} of ${len}</small>`;
    });
    const soon = `<h2 class="w-t">Your shelf</h2><div class="w-case w-soon"><span class="w-roll" aria-hidden="true" style="--w:${WRAPS[1][0]};--w2:${WRAPS[1][1]}"><svg viewBox="0 0 72 88"><use href="#w-wrapd"/></svg></span><p>Your first one lands on Sunday.</p></div>`;
    if (!days.length) {
      $('wready').innerHTML = '';
      $('past').innerHTML =
        soon +
        '<p class="note">Every finished week, month and year gets its own Wrapped. They collect on this shelf.</p>';
      return;
    }
    const fresh1 = ['year', 'month', 'week']
      .map(t => [t, range(t, add(range(t, now)[0], -1))])
      .filter(([t, g]) => sum(g) && !saw.has(tag(t, g)));
    $('wready').innerHTML = fresh1
      .map(
        ([t, g], i) =>
          `<button class="w-new ${i ? 'sm' : ''}" data-pw="${t}" data-at="${day(g[0])}" style="--w:${WRAPS[t === 'year' ? 2 : t === 'month' ? 0 : 1][0]};--w2:${WRAPS[t === 'year' ? 2 : t === 'month' ? 0 : 1][1]}"><span><small>${i ? 'New' : 'Ready to open'}</small><b>${t === 'week' ? 'Last week' : name(t, g)}</b><em>Unwrap it</em></span><svg viewBox="0 0 72 88" aria-hidden="true"><use href="#w-wrapd"/></svg></button>`,
      )
      .join('');
    const thisWeek = day(range('week', now)[0]),
      weeks = [...new Set(days.map(d => day(range('week', D(d))[0])))].filter(w => w < thisWeek).reverse(),
      months = [...new Set(days.map(d => d.slice(0, 7)))].filter(m => m < td.slice(0, 7)).reverse(),
      years = [...new Set([...months.map(m => m.slice(0, 4))])],
      kept = document.querySelector('.w-weeks')?.scrollLeft || 0;
    const wk = weeks.slice(0, 26).map(w => {
      const g = range('week', D(w));
      return roll('week', g, fmt(g[0], MD), sum(g), 1, saw.has(tag('week', g)));
    });
    $('past').innerHTML =
      (wk.length ? `<h2 class="w-t">Weeks</h2><div class="w-weeks" tabindex="-1">${wk.join('')}</div>` : '') +
        years
          .map(y => {
            const g = range('year', D(y + '-01-01')),
              c = sum(g),
              done = y < td.slice(0, 4);
            return `<div class="w-t"><h2>${y}</h2>${done ? `<button class="w-year" data-pw="year" data-at="${y}-01-01" data-key="year:${y}-01-01" aria-label="${y} Wrapped, ${poops(c)}${saw.has(tag('year', g)) ? '' : ', not opened yet'}">${poops(c)}<span>${saw.has(tag('year', g)) ? 'Open again' : 'Open'}</span></button>` : ''}</div><div class="w-case">${months
              .filter(m => m.startsWith(y))
              .map(m => {
                const g1 = range('month', D(m + '-01'));
                return roll(
                  'month',
                  g1,
                  nice(m + '-01', { month: 'short' }),
                  sum(g1),
                  +m.slice(5),
                  saw.has(tag('month', g1)),
                );
              })
              .join('')}</div>`;
          })
          .join('') || soon + '<p class="note">Until then, tap a ring to see how it’s going.</p>';
    const sc = document.querySelector('.w-weeks');
    if (sc) sc.scrollLeft = kept;
  }
  $('t-wrap').addEventListener('click', e => {
    const b = e.target.closest('[data-pw],[data-w]');
    if (!b) return;
    feedback.tap();
    openWrap(b.dataset.pw || b.dataset.w, b.dataset.at ? D(b.dataset.at) : new Date(), b);
  });
  return { drawWrap, openWrap, stats };
})();
