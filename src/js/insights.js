/* Insights. Everything lives in one function scope; only the four names below are shared with the other files.

   Rules every number follows:
   - Days are whole numbers (days since 1970, in UTC), so daylight saving and leap years cannot bend a count. Only the time
     between two entries uses real clock time.
   - Averages and shares of days use finished days since the first entry. Today joins in once it is over: counting a
     morning as a whole day would report a drop every morning. If today is the only day there is, it counts.
   - Counts, consistency and time of day include today, because an unfinished day does not skew them. */
const { analyse, tips, drawIns, dur } = (() => {
  const DAY = 864e5,
    ymd = (y, m, d = 1) => Date.UTC(y, m, d) / DAY,
    num4 = d => ymd(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8)),
    parts = n => {
      const d = new Date(n * DAY);
      return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
    },
    iso = n => new Date(n * DAY).toISOString().slice(0, 10),
    dow = n => (((n + 4) % 7) + 7) % 7,
    now = () => {
      const d = new Date();
      return ymd(d.getFullYear(), d.getMonth(), d.getDate());
    },
    sum = a => a.reduce((x, y) => x + y, 0);

  /* Dates and hours are formatted from UTC values, so a phone that changes time zone while the app is open still shows the right day. */
  const SHAPE = {
      md: { month: 'short', day: 'numeric' },
      mdy: { month: 'short', day: 'numeric', year: 'numeric' },
      wmd: { weekday: 'short', month: 'short', day: 'numeric' },
      w: { weekday: 'short' },
      d: { day: 'numeric' },
      m: { month: 'short' },
      n: { month: 'narrow' },
      M: { month: 'long' },
      my: { month: 'short', year: 'numeric' },
      My: { month: 'long', year: 'numeric' },
      h: { hour: 'numeric' },
      hm: { hour: 'numeric', minute: '2-digit' },
    },
    made = {},
    shape = k => (made[k] ??= new Intl.DateTimeFormat(undefined, { ...SHAPE[k], timeZone: 'UTC' })),
    say = (n, k = 'md') => shape(k).format(n * DAY),
    /* A range with a day and month only stays that short across New Year, where the browser would add both years. */
    spell = (a, b, k = 'md') =>
      a === b
        ? say(a, k)
        : k === 'md' && parts(a)[0] !== parts(b)[0]
          ? `${say(a)} – ${say(b)}`
          : shape(k).formatRange(a * DAY, b * DAY),
    time = t => shape('hm').format(Date.UTC(2027, 0, 1, t.slice(0, 2), t.slice(3))),
    hour = h => shape('h').format(Date.UTC(2027, 0, 1, h % 24)),
    hours = (a, b) =>
      b > 23 ? `${hour(a)} – ${hour(b)}` : shape('h').formatRange(Date.UTC(2027, 0, 1, a), Date.UTC(2027, 0, 1, b));
  const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'],
    WAYS = Object.keys(FEEL);

  /* Under ten, "2 of 3" is honest and "67%" is not. A share that is not everything never rounds up to 100%. */
  const share = (v, n) => {
    const p = Math.round((v / n) * 100);
    return (v < n && p === 100 ? 99 : v && !p ? 1 : p) + '%';
  };
  const ratio = (v, n) => (n < 10 ? `${v} of ${n}` : share(v, n));
  /* Each share rounded on its own, so equal counts always read the same, even if three of them then add up to 99 or 101. */
  const split = g => {
    const n = sum(g);
    return g.map(v => (n ? parseInt(share(v, n)) : 0));
  };
  const dur = ms => {
    const m = Math.round(ms / 6e4),
      h = ms / 36e5;
    return m < 1
      ? 'under a minute'
      : m < 60
        ? m + ' min'
        : h < 9.95
          ? num(h) + ' hr'
          : h < 47.5
            ? Math.round(h) + ' hr'
            : num(h / 24) + ' days';
  };

  /* The whole log once, in order, with the parts every sum needs. Rebuilt only when the entries change. */
  let src = null,
    log = [];
  function load() {
    if (src !== rows || log.length !== rows.length) {
      src = rows;
      log = rows
        .map(r => ({ r, n: num4(r.d), h: +r.t.slice(0, 2), at: +D(r.d, r.t), k: r.k - 1, g: gi(+r.k) }))
        .sort((a, b) => a.n - b.n || (a.r.t < b.r.t ? -1 : a.r.t > b.r.t ? 1 : 0));
    }
    return log;
  }
  const below = (a, n) => {
      let lo = 0,
        hi = a.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (a[m].n < n) lo = m + 1;
        else hi = m;
      }
      return lo;
    },
    groups = x => {
      const g = [0, 0, 0];
      x.forEach(r => g[r.g]++);
      return g;
    },
    daily = (x, a, b) => {
      const c = Array(Math.max(0, b - a + 1)).fill(0);
      x.forEach(r => r.n >= a && r.n <= b && c[r.n - a]++);
      return c;
    };

  /* One window of `sp` days (365 means twelve calendar months), `page` windows back from now.
     `before` is the same length of time just before it. For a year it is the same dates a year earlier, so an unfinished
     year is never held against a finished one. It is null unless the log covers all of it. */
  function analyse(sp, page = 0) {
    const all = load(),
      td = now(),
      first = all.length ? Math.min(all[0].n, td) : td;
    let s, e, ps, pe;
    if (sp === 365) {
      const [y, m] = parts(td),
        back = n => {
          const [a, b, c] = parts(n);
          return Math.min(ymd(a - 1, b, c), ymd(a - 1, b + 1) - 1);
        };
      s = ymd(y, m - 11 - 12 * page);
      e = page ? ymd(y, m + 1 - 12 * page) - 1 : td;
      ps = back(s);
      pe = page ? s - 1 : back(e);
    } else {
      e = td - sp * page;
      s = e - sp + 1;
      ps = s - sp;
      pe = s - 1;
    }
    const i0 = below(all, s),
      L = all.slice(i0, below(all, e + 1)),
      from = Math.max(s, first),
      last = Math.min(e, td - 1),
      solo = last < from,
      end = solo ? from : last,
      days = end - from + 1,
      per = daily(L, from, end),
      B = all.length && first <= ps ? all.slice(below(all, ps), below(all, pe + 1)) : null,
      pper = B && daily(B, ps, pe);
    const hrs = Array(24).fill(0),
      grid = Array.from({ length: 7 }, () => Array(12).fill(0)),
      seen = Array(7).fill(0),
      wn = Array(7).fill(0),
      wd = Array(7).fill(0);
    L.forEach(r => {
      hrs[r.h]++;
      grid[dow(r.n)][r.h >> 1]++;
    });
    for (let n = from; n <= Math.min(e, td); n++) seen[dow(n)]++;
    per.forEach((v, i) => {
      wn[dow(from + i)]++;
      wd[dow(from + i)] += v;
    });
    /* Time between entries. A wait belongs to the window it ended in, so one that started earlier still counts. */
    const gaps = [];
    for (let i = Math.max(1, i0); i < i0 + L.length; i++)
      gaps.push([all[i].at - all[i - 1].at, all[i - 1].n, all[i].n]);
    const len = gaps.map(x => x[0]).sort((a, b) => a - b),
      long = gaps.reduce((a, b) => (a && a[0] > b[0] ? a : b), null);
    /* The busiest three hours in a row, round the clock, and the busiest three that do not overlap them. */
    const three = hrs.map((v, h) => ({ h, v: v + hrs[(h + 1) % 24] + hrs[(h + 2) % 24] })),
      most = (x, y) => (y.v > x.v ? y : x),
      win = three.reduce(most),
      next = three.filter(x => Math.min((x.h - win.h + 24) % 24, (win.h - x.h + 24) % 24) > 2).reduce(most);
    return {
      sp,
      page,
      td,
      s,
      e,
      from,
      first,
      days,
      L,
      n: L.length,
      per,
      avg: sum(per) / days,
      B,
      pper,
      pavg: B && B.length / (pe - ps + 1),
      g: groups(L),
      pg: B && groups(B),
      kinds: K.map((_, i) => L.filter(r => r.k === i).length),
      hrs,
      grid,
      seen,
      wn,
      wd: wd.map((v, i) => (wn[i] ? v / wn[i] : 0)),
      win,
      next,
      active: per.filter(Boolean).length,
      med: len.length ? (len[(len.length - 1) >> 1] + len[len.length >> 1]) / 2 : 0,
      gaps: len.length,
      long,
    };
  }

  /* How many standard errors apart two sets are: daily counts (pooled variance) and shares (pooled proportion). The floors stop a
     perfectly regular fortnight from making a tiny wobble look like a discovery. */
  const zMean = (x, y) => {
      const a = sum(x) / x.length,
        b = sum(y) / y.length,
        v = (sum(x.map(i => (i - a) ** 2)) + sum(y.map(i => (i - b) ** 2))) / Math.max(1, x.length + y.length - 2);
      return (a - b) / Math.sqrt(Math.max(v, 0.1) * (1 / x.length + 1 / y.length));
    },
    zShare = (a, n, b, m) => {
      const p = (a + b) / (n + m);
      return (a / n - b / m) / Math.sqrt(Math.max(p * (1 - p), 0.03) * (1 / n + 1 / m));
    };
  const prior = a => (a.sp === 365 ? 'a year earlier' : `the ${a.sp} days before`),
    inPrior = a => (a.sp === 365 ? '' : 'in ') + prior(a),
    /* "Up from 1.2 in the 30 days before." from the two printed values, so the words never disagree with the figures. */
    versus = (x, y, a, u = '') =>
      x === y ? `The same as ${prior(a)}.` : `${+x > +y ? 'Up' : 'Down'} from ${y}${u} ${inPrior(a)}.`;
  const enough = a => a.n >= 5 && a.days >= 5;

  /* What stands out, best first: {t: title, s: sentence, bar?: two values to compare, each [label, value, text]}.

     A finding must be big enough to care about and solid enough to believe:
     - Big enough: 0.2 a day and 15% for how often, 10 points for consistency, 15 for feelings, 0.3 a day and 25% for a weekday.
     - Solid enough: at least 2 standard errors, more where several things are compared and the winner is picked (2.4 for three
       consistency groups, 2.5 for three feelings and for weekends, 3.1 for seven weekdays) and more again when a week is all there is.
     - Never from a handful: 10 entries on each side for shares, 4 finished weeks for a weekday, 10 entries for a usual time.
     They rank by how solid they are (capped at 4, past that everything is certain) times how surprising that kind of thing is: a
     change beats a weekday habit, which beats a usual time, which you probably know already. tests/insights.js
     checks that random logs with no pattern in them rarely produce a change or a weekday finding. */
  function findings(a) {
    if (!enough(a)) return [];
    const o = [],
      past = a.page > 0,
      put = (id, w, z, t, s, bar) => o.push({ id, w: w * Math.min(4, Math.abs(z)), t, s, bar }),
      before = inPrior(a),
      here = past ? spell(a.from, a.e) : a.sp === 365 ? 'Last 12 months' : `Last ${a.sp} days`,
      there = a.sp === 365 ? 'A year earlier' : `${a.sp} days before`,
      B = a.B || [];
    if (a.n >= 5 && B.length >= 5) {
      const x = a.avg - a.pavg,
        z = zMean(a.per, a.pper);
      if (Math.abs(x) >= Math.max(0.2, a.pavg * 0.15) && Math.abs(z) >= 2 + 3 / a.days)
        put(
          'often',
          1,
          z,
          past ? `You went ${x > 0 ? 'more' : 'less'} often` : `You’re going ${x > 0 ? 'more' : 'less'} often`,
          `${num(a.avg)} a day, compared with ${num(a.pavg)} ${before}.`,
          [
            [here, a.avg, num(a.avg) + ' a day'],
            [there, a.pavg, num(a.pavg) + ' a day'],
          ],
        );
    }
    if (a.n >= 10 && B.length >= 10) {
      const p = split(a.g),
        q = split(a.pg),
        z = a.g.map((v, i) => zShare(v, a.n, a.pg[i], B.length)),
        up = lead(z)[0],
        i = z[up] >= 2.4 && p[up] - q[up] >= 10 ? up : z[1] <= -2.4 && q[1] - p[1] >= 10 ? 1 : -1;
      if (i >= 0)
        put(
          'kind',
          1,
          z[i],
          i === 1 ? `${z[1] > 0 ? 'More' : 'Fewer'} in the typical range` : `${i ? 'Looser' : 'Firmer'} than before`,
          `${p[i]}% were ${['hard pellets or lumpy', 'cracked or smooth', 'soft, mushy or liquid'][i]}, compared with ${q[i]}% ${before}.`,
          [
            [here, p[i], p[i] + '%'],
            [there, q[i], q[i] + '%'],
          ],
        );
    }
    const felt = x => WAYS.map(f => x.filter(r => r.r.f === f).length),
      F = felt(a.L),
      Fn = sum(F),
      Q = felt(B),
      Qn = sum(Q);
    if (Fn >= 10 && Qn >= 10) {
      const z = F.map((v, i) => zShare(v, Fn, Q[i], Qn)),
        i = lead(z.map(Math.abs))[0];
      if (Math.abs(z[i]) >= 2.5 && Math.abs(F[i] / Fn - Q[i] / Qn) >= 0.15)
        put(
          'felt',
          0.9,
          z[i],
          `${z[i] > 0 ? 'More' : 'Fewer'} felt ${WAYS[i]}`,
          `${share(F[i], Fn)} of the ones with a feeling noted, compared with ${share(Q[i], Qn)} ${before}.`,
          [
            [here, F[i] / Fn, share(F[i], Fn)],
            [there, Q[i] / Qn, share(Q[i], Qn)],
          ],
        );
    }
    /* Weekdays: the one furthest from the rest, or weekends as a whole, whichever is more solid. */
    const on = f => [a.per.filter((_, i) => f(dow(a.from + i))), a.per.filter((_, i) => !f(dow(a.from + i)))],
      mean = x => sum(x) / x.length,
      week = [];
    DAYS.forEach((d, i) => {
      if (a.wn[i] < 4) return;
      const [x, y] = on(j => j === i),
        u = mean(x),
        v = mean(y),
        z = zMean(x, y);
      if (Math.abs(z) >= 3.1 && Math.abs(u - v) >= Math.max(0.3, v * 0.25))
        week.push([z, `${d} ${past ? 'were' : 'are'} ${z > 0 ? 'busiest' : 'quietest'}`, d, u, 'Other days', v]);
    });
    if (a.wn[0] + a.wn[6] >= 8) {
      const [x, y] = on(j => j === 0 || j === 6),
        u = mean(x),
        v = mean(y),
        z = zMean(x, y);
      if (Math.abs(z) >= 2.5 && Math.abs(u - v) >= 0.25)
        week.push([z, `Weekends ${past ? 'ran' : 'run'} ${z > 0 ? 'higher' : 'lower'}`, 'Weekends', u, 'Weekdays', v]);
    }
    week.sort((x, y) => Math.abs(y[0]) - Math.abs(x[0]));
    if (week[0]) {
      const [z, t, l, u, m, v] = week[0];
      put(
        'week',
        0.8,
        z,
        t,
        `${num(u)} a day on ${l === 'Weekends' ? 'weekends' : l}, compared with ${num(v)} on ${m.toLowerCase()}.`,
        [
          [l, u, num(u) + ' a day'],
          [m, v, num(v) + ' a day'],
        ],
      );
    }
    const W = usual(a);
    if (W)
      put(
        'time',
        0.5,
        W.z,
        `${W.l} ${past ? 'was' : 'is'} your time`,
        `${share(W.v, a.n)} of entries ${past ? 'landed' : 'land'} in those three hours.`,
        [
          [W.l, W.v, share(W.v, a.n)],
          [`Next busiest, ${hours(a.next.h, a.next.h + 3)}`, a.next.v, share(a.next.v, a.n)],
        ].slice(0, a.next.v ? 2 : 0),
      );
    if (a.days >= 7 && a.active === a.days)
      put(
        'all',
        0.5,
        a.days / 8,
        'Not a day missed',
        `At least one on each of ${past ? `those ${a.days} days` : `the last ${a.days} finished days`}.`,
      );
    if (a.n >= 10 && a.long && a.long[0] >= Math.max(1728e5, 3 * a.med))
      put(
        'wait',
        0.35,
        a.long[0] / a.med / 3,
        `Longest wait: ${dur(a.long[0])}`,
        `${spell(a.long[1], a.long[2])}, unless a few went unlogged. Usually it’s about ${dur(a.med)}.`,
      );
    if (Fn >= 10 && Math.max(...F) / Fn >= 0.6) {
      const i = lead(F)[0],
        p = share(F[i], Fn);
      put(
        'feel',
        0.3,
        2,
        i ? `${FEEL[WAYS[i]]} ${past ? 'came' : 'comes'} up most` : 'Mostly easy',
        `${F[i] === Fn ? `All ${Fn}` : `${F[i]} of the ${Fn}`} entries where you noted a feeling.`,
        F[i] < Fn && [
          [FEEL[WAYS[i]], F[i], p],
          ['Everything else', Fn - F[i], 100 - parseInt(p) + '%'],
        ],
      );
    }
    if (!o.length) {
      const flat =
        a.B && B.length >= 5 && Math.abs(a.avg - a.pavg) < 0.2 && Math.abs(split(a.g)[1] - split(a.pg)[1]) < 10;
      if (flat) put('none', 0, 0, 'Steady as it goes', `${rate(a.avg)} a day, much the same as ${prior(a)}.`);
    }
    return o.sort((x, y) => y.w - x.w).slice(0, 5);
  }
  const tips = a => findings(a).map(f => [f.t, f.s]);
  /* A usual time: three hours that hold at least 40%, and 3 standard errors more than the 19% an even spread over waking hours would
     put there. With ten entries that takes six of them. */
  const usual = a => {
    const p = a.win.v / a.n,
      z = (p - 0.19) / Math.sqrt((0.19 * 0.81) / a.n);
    return a.n >= 10 && p >= 0.4 && z >= 3 ? { ...a.win, z, l: hours(a.win.h, a.win.h + 3) } : null;
  };

  /* The bars of the main chart: days, weeks or months. Weeks and months show the average a day, so a short first month or an unfinished one
     can be compared with a full one. */
  function buckets(a) {
    const cut = [];
    if (a.sp <= 30) for (let n = a.s; n <= a.e; n++) cut.push([n, n]);
    else if (a.sp === 90) for (let i = 12; i >= 0; i--) cut.push([Math.max(a.s, a.e - 7 * i - 6), a.e - 7 * i]);
    else
      for (let i = 0, [y, m] = parts(a.s); i < 12; i++) cut.push([ymd(y, m + i), Math.min(a.e, ymd(y, m + i + 1) - 1)]);
    let shown = -1;
    return cut.map(([x, y], i) => {
      const L = a.L.slice(below(a.L, x), below(a.L, y + 1)),
        from = Math.max(x, a.first),
        fin = Math.min(y, a.td - 1),
        days = fin - from + 1,
        pre = y < a.first,
        b = {
          x,
          y,
          n: L.length,
          g: groups(L),
          pre,
          days: Math.max(1, days),
          v: days > 0 ? L.filter(r => r.n <= fin).length / days : L.length,
        };
      b.open = a.sp === 365 ? !a.page && i === 11 && parts(a.td + 1)[1] === parts(a.td)[1] : x === a.td;
      const [, m, d] = parts(y),
        left = cut.length - 1 - i;
      if (a.sp === 7) b.a = say(x, 'w');
      else if (a.sp === 30) {
        if (left % 7 === 0) {
          b.a = x === a.td ? 'Today' : m === shown ? say(x, 'd') : say(x);
          shown = m;
        }
      } else if (a.sp === 90) b.a = d <= y - x + 1 ? say(y, 'm') : '';
      else b.a = say(x, 'n');
      if (a.sp <= 30) {
        b.l = x === a.td ? 'Today, so far' : say(x, 'wmd');
        b.big = [b.n, b.n === 1 ? 'poop' : 'poops'];
        b.s = pre
          ? 'Before your first entry'
          : !b.n
            ? b.l
            : `${b.l}: ${b.n < 4 ? L.map(r => time(r.r.t)).join(', ') : `${time(L[0].r.t)} to ${time(L.at(-1).r.t)}`}`;
      } else {
        b.l = a.sp === 90 ? spell(from > y ? x : from, y) : say(x, 'My') + (b.open ? ', so far' : '');
        b.big = [num(b.v), 'a day'];
        b.s = pre ? 'Before your first entry' : `${b.l}: ${b.n} logged`;
      }
      if (pre) b.big = ['–', ''];
      return b;
    });
  }
  /* Two or three round gridlines that just clear the tallest bar. */
  function scale(m, whole) {
    let best;
    for (const step of whole ? [1, 2, 3, 4, 5, 10, 20, 50] : [0.5, 1, 2, 3, 4, 5, 10, 20, 50]) {
      const k = Math.max(2, Math.ceil(m / step - 1e-9));
      if (k <= 3 && (!best || k * step < best.top))
        best = { top: k * step, at: Array.from({ length: k }, (_, i) => (i + 1) * step) };
    }
    return best || { top: m, at: [m] };
  }

  /* drawing */
  let page = 0,
    keep = new Set(),
    days0 = [],
    everShown = '',
    tables = {};
  const big = (v, u) => `<b class="num">${v}</b>${u ? ` <span>${u}</span>` : ''}`,
    readout = (id, v, u, s) =>
      `<div class="i-ro" id="${id}"><div class="i-rest"><p class="i-big">${big(v, u)}</p><p class="sub">${s}</p></div><div class="i-pick" aria-hidden="true"><p class="i-big"></p><p class="sub"></p></div></div>`,
    more = (k, label, fill) => {
      tables[k] = fill;
      return `<details data-k="${k}"${keep.has(k) ? ' open' : ''}><summary>${label}</summary><div>${keep.has(k) ? fill() : ''}</div></details>`;
    },
    table = (cap, head, body, c = '') =>
      `<table class="${c}"><caption class="i-vh">${cap}</caption><thead><tr>${head.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${body
        .map(
          r =>
            `<tr><th scope="row">${r[0]}</th>${r
              .slice(1)
              .map(x => `<td>${x}</td>`)
              .join('')}</tr>`,
        )
        .join('')}</tbody></table>`,
    axis = (x, c = '') =>
      `<div class="i-ax${c}" aria-hidden="true">${x.map(([p, t]) => `<em style="left:${p}%">${t}</em>`).join('')}</div>`,
    unit = a => (a.sp <= 30 ? 'Day' : a.sp === 90 ? 'Week' : 'Month');

  /* The time card opens with the usual time, so it is left out here when something newer can lead. So is a wait that Records already has. */
  const shownFindings = a => {
    const f = findings(a).filter(x => x.id !== 'wait' || a.long[0] !== kept.wait),
      g = f.filter(x => x.id !== 'time');
    return g[0]?.w >= 1.5 ? g : f;
  };
  function leadCard(a, f) {
    if (!f.length) {
      if (a.n >= 5 && a.days >= 5) return ''; // plenty to go on, and nothing stands out: the charts speak for themselves
      if (a.page)
        return `<section class="cd"><h2>Too few to call</h2><p class="sub">${many(a.n, 'entry').replace('entrys', 'entries')} here. Patterns need at least five, over five days.</p></section>`;
      const by = a.n < 5,
        left = by ? 5 - a.n : 5 - a.days;
      return `<section class="cd"><h2>Patterns are coming</h2><p class="sub">${by ? `Log ${left} more` : `Keep going for ${many(left, 'more day')}`} and this spot will point out what’s usual for you.</p><div class="dots5" role="img" aria-label="${by ? a.n : a.days} of 5">${[0, 1, 2, 3, 4].map(i => `<i class="${i < (by ? a.n : a.days) ? 'on' : ''}"></i>`).join('')}</div></section>`;
    }
    const li = x => `<li><b>${x.t}</b><span>${x.s}</span></li>`,
      [x, ...rest] = f,
      m = x.bar?.length && Math.max(x.bar[0][1], x.bar[1][1]);
    return `<section class="cd i-lead"><h2>${x.t}</h2>${
      x.bar?.length
        ? `<ul class="i-vs">${x.bar.map(([l, v, t]) => `<li><span>${l}</span><b>${t}</b><i><u style="width:${(v / m) * 100}%"></u></i></li>`).join('')}</ul>`
        : `<p class="sub">${x.s}</p>`
    }${rest.length ? `<ul class="tips">${(rest.length < 3 ? rest : rest.slice(0, 1)).map(li).join('')}</ul>` : ''}${rest.length > 2 ? more('tips', `Show ${rest.length - 1} more`, () => `<ul class="tips">${rest.slice(1).map(li).join('')}</ul>`) : ''}</section>`;
  }

  function oftenCard(a, b, lede) {
    const sc = scale(Math.max(...b.map(x => x.v)), a.sp <= 30),
      w = 100 / b.length,
      pre = b.filter(x => x.pre).length,
      open = b.find(x => x.open && x.n),
      few = a.days < 3 || a.n < 3,
      avgAt = (a.avg / sc.top) * 100;
    b.top = sc.top;
    const rest = few
      ? [
          a.n,
          'logged so far',
          a.page ? spell(a.from, a.e) : a.from === a.td ? 'Your log starts today.' : `Since ${say(a.from, 'wmd')}.`,
        ]
      : [
          rate(a.avg),
          'a day on average',
          a.B && lede !== 'often' && lede !== 'none'
            ? versus(num(a.avg), num(a.pavg), a)
            : `Across ${many(a.days, 'finished day')}${a.from > a.s ? `, from ${say(a.from)}` : ''}.`,
        ];
    const stat = (v, l) => `<li><b class="num">${v}</b><span>${l}</span></li>`;
    return `<section class="cd"><h2>How often</h2>${readout('i-o', ...rest)}<div class="i-plot" id="i-often" tabindex="0" role="slider" aria-label="Poops by ${unit(a).toLowerCase()}" aria-valuemin="0" aria-valuemax="${b.length - 1}" aria-valuenow="${b.length - 1}" aria-valuetext="${rest.join(' ')}">${sc.at
      .map(
        v =>
          `<u style="bottom:${(v / sc.top) * 100}%">${few || Math.abs(v - a.avg) / sc.top > 0.13 ? `<span>${num(v)}</span>` : ''}</u>`,
      )
      .join(
        '',
      )}${pre ? `<div class="i-pre" style="width:${pre * w}%">${pre * w > 40 ? `<span>Your log starts ${say(a.first)}</span>` : ''}</div>` : ''}<div class="i-rule" style="width:${w}%"></div><div class="i-clip"><div class="i-bars">${b
      .map(
        x =>
          `<i${x.open ? ' class="open"' : ''}><b style="transform:translateY(${100 - (x.v / sc.top) * 100}%)"></b></i>`,
      )
      .join(
        '',
      )}</div></div>${few ? '' : `<s style="bottom:${avgAt}%;left:${pre * w}%"><span>avg</span></s>`}</div>${axis(b.map((x, i) => [(i + 0.5) * w, x.a || '']).filter(x => x[1]))}${
      open ? `<p class="i-key"><i></i>${a.sp === 365 ? `${say(open.x, 'M')} so far` : 'Today so far'}</p>` : ''
    }${few ? '' : `<ul class="i-st">${stat(a.n, 'logged')}${stat(ratio(a.active, a.days), 'days with one')}${stat(a.gaps > 2 ? dur(a.med) : '–', 'usual wait')}</ul>`}${more(
      'often',
      'Show as a table',
      () =>
        a.sp <= 30
          ? table(
              'Poops by day',
              ['Day', 'Logged'],
              b.filter(x => !x.pre).map(x => [x.l, x.n]),
            )
          : table(
              `Poops by ${unit(a).toLowerCase()}`,
              [unit(a), 'A day', 'Logged'],
              b.filter(x => !x.pre).map(x => [x.l, num(x.v), x.n]),
            ),
    )}</section>`;
  }

  function whenCard(a) {
    const W = usual(a),
      m = Math.max(...a.hrs),
      rate = a.grid.map((r, d) => r.map(v => (a.seen[d] ? v / a.seen[d] : 0))),
      cap = Math.max(...rate.flat(), 2 / Math.max(...a.seen)), // one entry is never the darkest square
      step = v => (v ? Math.max(1, Math.ceil((v / cap) * 4 - 1e-9)) : 0),
      inW = h => W && (h - W.h + 24) % 24 < 3,
      two = [...Array(12)].map((_, c) => hours(c * 2, c * 2 + 2));
    return `<section class="cd"><h2>When you go</h2>${
      W
        ? readout('i-w', W.l, '', `Home to ${share(W.v, a.n)} of entries.`)
        : a.n < 30
          ? readout('i-w', 'No usual time yet', '', 'More entries will tell.')
          : readout(
              'i-w',
              'All over the clock',
              '',
              `The busiest three hours, ${hours(a.win.h, a.win.h + 3)}, hold ${share(a.win.v, a.n)}.`,
            )
    }<div class="i-heat" id="i-heat" tabindex="0" role="group" aria-label="Time of day by day of the week. ${W ? `Busiest from ${W.l}.` : 'No usual time yet.'} The table below has every number."><div class="i-hr"><div class="i-lay">${a.hrs
      .map(
        (v, h) => `<i${inW(h) ? ' class="in"' : ''}><b style="transform:translateY(${100 - (v / m) * 100}%)"></b></i>`,
      )
      .join(
        '',
      )}</div></div><div class="i-dw" aria-hidden="true">${DAYS.map((_, i) => `<span>${say(3 + i, 'w')}</span>`).join('')}</div><div class="i-gr"><div class="i-lay">${rate
      .flat()
      .map(v => `<i class="i-s${step(v)}"></i>`)
      .join(
        '',
      )}</div></div><div class="i-da" aria-hidden="true">${a.wd.map((v, i) => `<span>${a.wn[i] ? num(v) : '–'}</span>`).join('')}</div><span class="i-dh" aria-hidden="true">a day</span><div class="i-ring" hidden></div></div>${axis(
      [0, 6, 12, 18].map(h => [(h / 24) * 100, hour(h)]),
      ' i-in',
    )}<div class="i-foot"><p class="i-sc" aria-hidden="true">Fewer<i class="i-s1"></i><i class="i-s2"></i><i class="i-s3"></i><i class="i-s4"></i>More</p><p class="i-vh" aria-live="polite" id="i-say"></p>${more(
      'when',
      'Show as a table',
      () =>
        table(
          'Entries by time of day and day of the week',
          ['Time', ...DAYS.map((d, i) => `<abbr title="${d}">${d[0]}</abbr>`), 'All'],
          two
            .map((l, c) => [l, ...a.grid.map(r => r[c] || '<i>0</i>'), a.hrs[c * 2] + a.hrs[c * 2 + 1]])
            .concat([['A day', ...a.wd.map((v, i) => (a.wn[i] ? num(v) : '–')), num(a.avg)]]),
          'i-t8',
        ),
    )}</div></section>`;
  }

  function kindCard(a, b) {
    const p = split(a.g),
      q = a.B && a.B.length >= 10 ? split(a.pg) : null,
      few = a.n < 10,
      top = Math.max(...a.kinds),
      time = a.sp > 30 && b.filter(x => x.n >= 3).length >= 3,
      seg = g => g.map((v, i) => (v ? `<i style="flex:${v} 0 0;background:var(--c${i + 1})"></i>` : '')).join('');
    return `<section class="cd"><h2>Consistency</h2>${readout(
      'i-k',
      few ? `${a.g[1]} of ${a.n}` : p[1] + '%',
      'in the typical range',
      q && !few ? versus(p[1], q[1], a, '%') : 'Typical means cracked or smooth.',
    )}<div class="i-mix" aria-hidden="true">${seg(a.g)}</div><ul class="i-lg">${GN.map((g, i) => `<li style="--k:var(--c${i + 1})"><span>${g}</span> <b>${few ? a.g[i] : p[i] + '%'}</b></li>`).join('')}</ul>${
      time
        ? `<h3>${unit(a)} by ${unit(a).toLowerCase()}</h3><div class="i-plot i-st3" id="i-mixes" tabindex="0" role="slider" aria-label="Consistency by ${unit(a).toLowerCase()}" aria-valuemin="0" aria-valuemax="${b.length - 1}" aria-valuenow="${b.length - 1}" aria-valuetext="${p[1]}% typical overall"><div class="i-rule" style="width:${100 / b.length}%"></div><div class="i-clip"><div class="i-bars">${b
            .map(
              x =>
                `<i>${x.n < 3 ? '' : `<b>${x.g.map((v, i) => (v ? `<q style="flex:${v} 0 0;background:var(--c${i + 1})"></q>` : '')).join('')}</b>`}</i>`,
            )
            .join(
              '',
            )}</div></div></div>${axis(b.map((x, i) => [((i + 0.5) * 100) / b.length, x.a || '']).filter(x => x[1]))}${more(
            'mixes',
            'Show as a table',
            () =>
              table(
                `Consistency by ${unit(a).toLowerCase()}`,
                [unit(a), ...GN],
                b.filter(x => !x.pre).map(x => [x.l, ...x.g]),
              ),
          )}`
        : ''
    }<ul class="i-kinds">${K.map((k, i) => `<li style="--k:var(--c${gi(i + 1) + 1})"${a.kinds[i] ? '' : ' class="no"'}>${icon(i)}<span>${k}</span><i><u style="width:${(a.kinds[i] / top) * 100}%"></u></i><b>${a.kinds[i]}</b></li>`).join('')}</ul></section>`;
  }

  /* All time: feelings by consistency, notes that recur, and records. Cached, because changing the range does not touch it. */
  const STOP = new Set(
    'the and for with was were but not had has have this that from just very too after before then when than more less again still some bit little lot really quite only also into out off over about been being did does done felt feel feeling like got get getting went going one two first second last next today yesterday day time morning afternoon evening night poop poo entry log logged maybe think because while all any are its it’s didn’t don’t wasn’t can’t him her his she they them our your you'.split(
      ' ',
    ),
  );
  /* Words and pairs of words, such as "spicy food", that turn up in at least six notes. A word is only said to differ when the gap is
     20 points and 2.6 standard errors, because many words and measures are tried. */
  function words(all) {
    const at = new Map(),
      cut = all.map(x =>
        typeof x.r.n === 'string'
          ? x.r.n
              .toLowerCase()
              .replace(/'/g, '’')
              .match(/\p{L}[\p{L}\p{M}’-]*/gu) || []
          : [],
      ),
      every = new Set(cut.flat()),
      one = s =>
        s.endsWith('’s') ? s.slice(0, -2) : s.endsWith('s') && every.has(s.slice(0, -1)) ? s.slice(0, -1) : s;
    cut.forEach((c, i) => {
      if (!c.length) return;
      const w = c.map(one),
        ok = s => s.length > 2 && !STOP.has(s),
        mine = new Set(w.filter(ok));
      w.forEach((s, j) => ok(s) && w[j + 1] && ok(w[j + 1]) && s !== w[j + 1] && mine.add(s + ' ' + w[j + 1]));
      mine.forEach(s => (at.has(s) ? at.get(s).push(i) : at.set(s, [i])));
    });
    /* Most used first, pairs before single words; then anything that marks nearly the same entries as a word already kept is dropped. */
    const keep = [];
    [...at]
      .filter(([, l]) => l.length >= 6 && all.length - l.length >= 20)
      .sort((a, b) => b[1].length - a[1].length || b[0].length - a[0].length)
      .forEach(([w, l]) => {
        const same = k => {
          const both = l.filter(i => k.inn.has(i)).length;
          return both >= 0.8 * l.length && both >= 0.8 * k.inn.size;
        };
        if (keep.length < 12 && !keep.some(same)) keep.push({ w, l, inn: new Set(l) });
      });
    return keep
      .map(({ w, l, inn }) => {
        const A = l.map(i => all[i]),
          R = all.filter((_, i) => !inn.has(i)),
          fa = A.filter(x => FEEL[x.r.f]),
          fr = R.filter(x => FEEL[x.r.f]);
        const tests = GN.map((g, i) => [A, R, x => x.g === i, `were ${g.toLowerCase()}`]);
        if (fa.length >= 6 && fr.length >= 10) WAYS.forEach(f => tests.push([fa, fr, x => x.r.f === f, `felt ${f}`]));
        const best = tests
          .map(([x, y, f, s]) => {
            const u = x.filter(f).length,
              v = y.filter(f).length;
            return {
              s,
              u,
              v,
              x: x.length,
              y: y.length,
              d: u / x.length - v / y.length,
              z: zShare(u, x.length, v, y.length),
            };
          })
          .filter(x => Math.abs(x.d) >= 0.2 && Math.abs(x.z) >= 2.6)
          .sort((x, y) => Math.abs(y.z) * (y.d > 0 ? 1.2 : 1) - Math.abs(x.z) * (x.d > 0 ? 1.2 : 1))[0]; // “all were loose” before “none were firm”
        return { w, n: l.length, best };
      })
      .sort((x, y) => !!y.best - !!x.best || y.n - x.n)
      .slice(0, 4);
  }
  const MIN = 8; // noted entries a row needs before it shows percentages
  function withCard(all) {
    const noted = all.filter(x => FEEL[x.r.f]),
      by = GN.map((_, i) => noted.filter(x => x.g === i)),
      full = by.filter(x => x.length >= MIN).length > 1,
      told = words(all).filter(x => x.best), // words that make no difference are not news
      felt = (x, f) => x.filter(r => r.r.f === f).length;
    if (noted.length < 10 && !told.length) return '';
    /* The feeling that leans hardest towards one group: 20 points and 2.6 standard errors more than the rest, as nine pairs are compared. */
    let best = null;
    by.forEach((x, i) => {
      const y = noted.filter(r => r.g !== i);
      if (x.length < MIN || y.length < MIN) return;
      WAYS.forEach(f => {
        const u = felt(x, f),
          v = felt(y, f),
          z = zShare(u, x.length, v, y.length);
        if (u / x.length - v / y.length >= 0.2 && z >= 2.6 && (!best || z > best.z))
          best = { z, i, f, u: share(u, x.length), v: v && share(v, y.length) };
      });
    });
    const title = full || told.length ? 'What goes with what' : noted.length < 10 ? 'In your notes' : 'How it felt',
      row = (g, x, c) =>
        `<tr><th scope="row">${c ? `<i style="background:var(--c${c})"></i>` : ''}${g}<small>${x.length} noted</small></th>${split(
          WAYS.map(f => felt(x, f)),
        )
          .map(p =>
            x.length < MIN
              ? '<td class="no"><span aria-label="Too few to say">–</span></td>'
              : `<td style="--p:${p / 2}%"><span>${p}%</span></td>`,
          )
          .join('')}</tr>`;
    let h = `<section class="cd"><h2>${title}</h2>`;
    if (noted.length >= 10)
      h += `<p class="sub">${
        best
          ? `${GN[best.i]} ones felt ${best.f} ${best.u} of the time. ${best.v ? `For the rest it was ${best.v}.` : 'The rest never did.'}`
          : 'Where you noted a feeling.'
      }</p><table class="i-mx"><caption class="i-vh">How entries felt, by consistency</caption><thead><tr><td></td>${WAYS.map(f => `<th scope="col">${FEEL[f]}</th>`).join('')}</tr></thead><tbody>${full ? GN.map((g, i) => row(g, by[i], i + 1)).join('') : ''}${row('All', noted)}</tbody></table>`;
    if (told.length && title !== 'In your notes') h += '<h3>In your notes</h3>';
    if (told.length)
      h += `<ul class="tips i-nt">${told
        .map(({ w, n, best: b }) => {
          const much = b.u === b.x ? 'All' : b.u ? share(b.u, b.x) : 'None';
          return `<li><b>“${esc(w)}” <small>${n} times</small></b><span>${much} ${b.s}. Without it, ${b.v ? share(b.v, b.y) : 'none'}.</span></li>`;
        })
        .join('')}</ul>`;
    return (
      h +
      (best || told.length
        ? '<p class="i-fine">These turn up together. That doesn’t mean one causes the other.</p>'
        : '') +
      '</section>'
    );
  }
  function recordCard(all, td) {
    const per = new Map(),
      mon = new Map();
    all.forEach(x => {
      per.set(x.n, (per.get(x.n) || 0) + 1);
      const [y, m] = parts(x.n),
        k = ymd(y, m);
      mon.set(k, (mon.get(k) || 0) + 1);
    });
    let run = 0,
      prev = NaN,
      st = { v: 0 },
      top = { v: 0 },
      wait = { v: 0 },
      mo = { v: 0 };
    /* Ties go to the most recent. */
    per.forEach((v, n) => {
      run = n === prev + 1 ? run + 1 : 1;
      prev = n;
      if (run >= st.v) st = { v: run, a: n - run + 1, b: n };
      if (v >= top.v) top = { v, n, c: v === top.v ? top.c + 1 : 1 };
    });
    mon.forEach((v, n) => v >= mo.v && (mo = { v, n }));
    for (let i = 1; i < all.length; i++) {
      const v = all[i].at - all[i - 1].at;
      if (v >= wait.v) wait = { v, a: all[i - 1].n, b: all[i].n };
    }
    const [my, mm] = parts(mo.n),
      mdays = Math.min(td + 1, ymd(my, mm + 1)) - Math.max(mo.n, all[0].n);
    const yr = (a, b) => spell(a, b, parts(a)[0] === parts(td)[0] && parts(b)[0] === parts(td)[0] ? 'md' : 'mdy'),
      li = (v, l, s, n) =>
        `<li><button class="rw" data-rec="${iso(n)}"><span><b>${v}</b><small>${l}, ${s}</small></span></button></li>`;
    return `<section class="cd"><h2>Records</h2><ul class="rows i-rec">${st.v < 2 ? '' : li(many(st.v, 'day') + ' in a row', 'Longest streak', yr(st.a, st.b) + (st.b >= td - 1 && st.v > 1 ? ', and counting' : ''), st.b)}${top.v < 2 ? '' : li(`${top.v} in one day`, 'Biggest day', yr(top.n, top.n) + (top.c > 1 ? `, tied with ${many(top.c - 1, 'other')}` : ''), top.n)}${mon.size > 1 ? li(`${mo.v} in ${say(mo.n, 'My')}`, 'Busiest month', `${num(mo.v / mdays)} a day`, mo.n) : ''}${li(dur(wait.v), 'Longest wait', yr(wait.a, wait.b), wait.b)}</ul></section>`;
  }
  let kept = {};
  function allTime() {
    const td = now(),
      all = load().filter(x => x.n <= td);
    if (all.length < 10 || td - all[0].n < 7) return '';
    if (kept.log !== log || kept.td !== td)
      kept = {
        log,
        td,
        wait: Math.max(...all.map((x, i) => (i ? x.at - all[i - 1].at : 0))),
        h: `<div class="i-all"><h2>All time</h2><p class="sub">${all.length} entries since ${say(all[0].n, 'mdy')}</p></div>${withCard(all)}${recordCard(all, td)}`,
      };
    return kept.h;
  }

  /* One finger on a chart. Touching shows a value, sliding moves it and letting go brings the summary back. A swipe that starts
     vertical belongs to the page: the browser takes it (touch-action: pan-y) and cancels the pointer, which also restores the
     summary. Once the finger has moved sideways, or rested for a quarter of a second, the chart keeps it. A quick tap leaves the value up
     long enough to read. */
  function scrub(el, hit, show, step) {
    let at = -1,
      x0 = 0,
      y0 = 0,
      on = false,
      held = false,
      moved = false,
      ts = 0,
      th = 0,
      tl = 0;
    const set = (i, soft) => {
        if (i === at) return;
        at = i;
        show(i);
        if (i >= 0 && !soft) feedback.tap();
      },
      end = () => {
        clearTimeout(ts);
        clearTimeout(th);
        clearTimeout(tl);
        on = held = moved = false;
      },
      put = e => set(hit(e.clientX, e.clientY));
    el.onpointerdown = e => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      end();
      on = true;
      x0 = e.clientX;
      y0 = e.clientY;
      ts = setTimeout(() => put(e), 60);
      th = setTimeout(() => (held = true), 250);
    };
    el.onpointermove = e => {
      if (e.pointerType === 'mouse') return set(hit(e.clientX, e.clientY), true);
      if (!on) return;
      const dx = Math.abs(e.clientX - x0),
        dy = Math.abs(e.clientY - y0);
      if (!held && dx > 5 && dx > dy) held = true;
      if (dx > 5 || dy > 5) moved = true;
      if (held) {
        clearTimeout(ts);
        put(e);
      }
    };
    el.onpointerup = e => {
      if (!on) return;
      const tap = !held && !moved;
      if (tap) put(e);
      end();
      if (tap) tl = setTimeout(() => set(-1), 1600);
      else set(-1);
    };
    el.onpointercancel = () => {
      end();
      set(-1);
    };
    el.onpointerleave = e => e.pointerType === 'mouse' && set(-1);
    el.addEventListener('touchmove', e => held && e.cancelable && e.preventDefault(), { passive: false });
    el.oncontextmenu = e => e.preventDefault();
    el.onblur = () => set(-1);
    el.onkeydown = e => {
      if (e.key === 'Escape') return set(-1);
      const i = step(at, e.key);
      if (i === undefined) return;
      e.preventDefault();
      el.dataset.keys = '';
      set(i);
      delete el.dataset.keys;
    };
  }
  const pick = (id, v) => {
      const r = $(id);
      r.classList.toggle('on', !!v);
      if (!v) return;
      const [p, s] = r.lastElementChild.children;
      p.innerHTML = big(...v.big);
      s.textContent = v.s;
    },
    line = n => (at, k) =>
      k === 'ArrowRight' || k === 'ArrowUp'
        ? Math.min(n - 1, at < 0 ? n - 1 : at + 1)
        : k === 'ArrowLeft' || k === 'ArrowDown'
          ? Math.max(0, at < 0 ? n - 1 : at - 1)
          : k === 'Home'
            ? 0
            : k === 'End'
              ? n - 1
              : undefined;
  function wireBars(id, ro, b, view) {
    const el = $(id);
    if (!el) return;
    const bars = el.querySelector('.i-bars').children,
      rule = el.querySelector('.i-rule'),
      rest = el.getAttribute('aria-valuetext');
    let last = -1;
    scrub(
      el,
      x => {
        const r = el.getBoundingClientRect();
        return Math.max(0, Math.min(b.length - 1, Math.floor(((x - r.left) / r.width) * b.length)));
      },
      i => {
        bars[last]?.classList.remove('on');
        bars[i]?.classList.add('on');
        last = i;
        el.classList.toggle('pick', i >= 0);
        const v = i >= 0 && view(b[i]);
        if (v) rule.style.transform = `translateX(${i * 100}%)`;
        pick(ro, v);
        el.setAttribute('aria-valuenow', v ? i : b.length - 1);
        el.setAttribute('aria-valuetext', v ? `${v.big.join(' ')}. ${v.s}` : rest);
      },
      line(b.length),
    );
  }
  function wireHeat(a) {
    const el = $('i-heat');
    if (!el) return;
    const top = el.querySelector('.i-hr'),
      gr = el.querySelector('.i-gr'),
      bars = top.firstElementChild.children,
      ring = el.querySelector('.i-ring');
    let last = -1;
    /* 0 to 23 are the hours along the top, 24 and up are the squares, row by row. */
    scrub(
      el,
      (x, y) => {
        const r = gr.getBoundingClientRect(),
          f = Math.max(0, Math.min(0.9999, (x - r.left) / r.width));
        return y < r.top - 2
          ? Math.floor(f * 24)
          : 24 + Math.max(0, Math.min(6, Math.floor(((y - r.top) / r.height) * 7))) * 12 + Math.floor(f * 12);
      },
      i => {
        bars[last]?.classList.remove('on');
        last = i;
        const hr = i >= 0 && i < 24;
        if (hr) bars[i].classList.add('on');
        el.classList.toggle('pick', hr);
        ring.hidden = i < 24;
        let v = null;
        if (hr) v = { big: [a.hrs[i], a.hrs[i] === 1 ? 'poop' : 'poops'], s: `${hours(i, i + 1)}, any day` };
        else if (i >= 24) {
          const d = Math.floor((i - 24) / 12),
            c = (i - 24) % 12,
            n = a.grid[d][c];
          ring.style.cssText = `width:${gr.offsetWidth / 12}px;height:${gr.offsetHeight / 7}px;transform:translate(${gr.offsetLeft + (c * gr.offsetWidth) / 12}px,${gr.offsetTop + (d * gr.offsetHeight) / 7}px)`;
          v = {
            big: [n, n === 1 ? 'poop' : 'poops'],
            s: `${hours(c * 2, c * 2 + 2)} on ${a.seen[d] === 1 ? `a ${DAYS[d].slice(0, -1)}` : a.seen[d] ? `${a.seen[d]} ${DAYS[d]}` : `${DAYS[d]}, none yet`}`,
          };
        }
        pick('i-w', v);
        if (v && 'keys' in el.dataset) $('i-say').textContent = `${v.big.join(' ')}, ${v.s}`;
      },
      (at, k) => {
        const dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0,
          dy = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
        if (!dx && !dy) return;
        if (at < 0) return 24 + 12 + 4; // Monday, 8 AM
        if (at < 24) return dy > 0 ? 24 + (at >> 1) : dy < 0 ? at : Math.max(0, Math.min(23, at + dx));
        const d = Math.floor((at - 24) / 12) + dy,
          c = Math.max(0, Math.min(11, ((at - 24) % 12) + dx));
        return d < 0 ? c * 2 : 24 + Math.min(6, d) * 12 + c;
      },
    );
  }
  /* Axis labels are measured after drawing: nudged inside the chart, then any that would touch a neighbour is dropped. The first and last
     stay. */
  function fit() {
    const ax = [...$('iwin').querySelectorAll('.i-ax')].map(x => {
      const W = x.clientWidth;
      return [
        W,
        [...x.children].map(e => [e, e.offsetWidth, (parseFloat(e.style.left) / 100) * W]),
        x.matches('.i-in') ? 0 : 0.5,
      ];
    });
    ax.forEach(([W, L, mid]) => {
      const box = L.map(([e, w, x]) => [e, Math.max(0, Math.min(W - w, x - w * mid)), w]),
        end = box.at(-1);
      let edge = -99;
      box.forEach((b, i) => {
        const clash = b[1] < edge + 6 || (b !== end && b[1] + b[2] + 6 > end[1]);
        b[0].style.transform = `translateX(${b[1] - L[i][2]}px)`;
        b[0].style.visibility = clash && b !== end ? 'hidden' : '';
        if (!clash) edge = b[1] + b[2];
      });
    });
  }

  /* Changing the range never blinks. Bars start from the outline the last chart left and settle into the new one. Paging slides the old
     bars out and the new ones in, in the direction of time. Squares and stacks cross-fade. */
  const ease = { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' };
  function swap(was, b, way) {
    if (calm()) return;
    const bars = $('iwin').querySelector('#i-often .i-bars');
    if (!bars) return;
    $('iwin')
      .querySelector('.i-pre')
      ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 120, fill: 'backwards' });
    if (way && was.bars) {
      bars.animate([{ transform: `translateX(${-100 * way}%)` }, { transform: 'none' }], ease);
      bars.after(was.bars);
      was.bars.animate([{ transform: 'none' }, { transform: `translateX(${100 * way}%)` }], ease).finished.then(
        () => was.bars.remove(),
        () => was.bars.remove(),
      );
    } else
      [...bars.children].forEach((el, i) => {
        const to = 1 - b[i].v / b.top,
          from = days0.length ? days0[Math.floor(((i + 0.5) / b.length) * days0.length)] : 1;
        if (Math.abs(from - to) > 0.001)
          el.firstChild.animate(
            [{ transform: `translateY(${from * 100}%)` }, { transform: `translateY(${to * 100}%)` }],
            {
              ...ease,
              delay: days0.length ? 0 : (i / b.length) * 180,
            },
          );
      });
    for (const k of ['.i-hr', '.i-gr', '#i-mixes .i-clip']) {
      const host = $('iwin').querySelector(k),
        old = was[k];
      if (!host || !old) continue;
      old.classList.add('i-old');
      host.append(old);
      old
        .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' })
        .finished.then(
          () => old.remove(),
          () => old.remove(),
        );
    }
  }

  function drawIns(way = 0) {
    press($('seg'), 'r', span);
    const box = $('iwin'),
      was = { bars: box.querySelector('#i-often .i-bars') };
    for (const k of ['.i-hr', '.i-gr', '#i-mixes .i-clip']) was[k] = box.querySelector(k + ' > *');
    const a = analyse(span, page),
      none = !load().length,
      ever = none ? '' : allTime();
    /* The all-time part is left alone unless it changed. */
    if (ever !== everShown) $('iall').innerHTML = everShown = ever;
    if (none) page = 0;
    $('ipg').hidden = $('inote').hidden = none;
    $('inow').hidden = !page;
    $('iprev').disabled = a.s <= a.first;
    $('inext').disabled = !page;
    /* The year goes on the second line, and only when it is not this one. */
    const yr = [parts(a.s)[0], parts(a.e)[0]],
      old = page && yr[0] !== parts(a.td)[0] ? `, ${yr[0] === yr[1] ? yr[0] : yr.join(' – ')}` : '',
      when =
        span === 365
          ? `<b>${spell(a.s, a.e, 'my')}</b><span>${page ? '' : 'Last '}12 months</span>`
          : `<b>${spell(a.s, a.e)}</b><span>${page ? '' : 'Last '}${span} days${old}</span>`;
    if ($('iwhen').innerHTML !== when) $('iwhen').innerHTML = when;
    tables = {};
    if (!a.n) {
      days0 = [];
      box.innerHTML = `<div class="cd none">${icon(3)}<p>${none ? esc(down) || 'Log a few and your patterns will show up here.' : `Nothing logged ${page ? 'in this stretch' : `in the last ${span === 365 ? '12 months' : span + ' days'}`}.`}</p>${none && !down ? '<button class="cta" data-new="">Log a poop</button>' : ''}</div>`;
      return;
    }
    const b = buckets(a),
      f = shownFindings(a);
    box.innerHTML = `${leadCard(a, f)}${oftenCard(a, b, f[0]?.id)}${enough(a) ? whenCard(a) : ''}${kindCard(a, b)}`;
    wireBars('i-often', 'i-o', b, x => x);
    wireBars('i-mixes', 'i-k', b, x => ({
      big: x.n ? [`${x.g[1]} of ${x.n}`, 'typical'] : ['–', ''],
      s: x.pre ? 'Before your first entry' : x.n ? `${x.l}: ${x.g[0]} firm, ${x.g[2]} loose` : `${x.l}: none logged`,
    }));
    wireHeat(a);
    fit();
    swap(was, b, way);
    days0 = b.map(x => 1 - x.v / b.top);
  }

  $('ins').addEventListener(
    'toggle',
    e => {
      const k = e.target.dataset.k;
      if (!tables[k]) return;
      e.target.open ? keep.add(k) : keep.delete(k);
      if (e.target.open && !e.target.lastElementChild.innerHTML) e.target.lastElementChild.innerHTML = tables[k]();
    },
    true,
  );
  /* A record opens its day in History. */
  $('ins').addEventListener('click', e => {
    const b = e.target.closest('[data-rec]');
    if (!b) return;
    sel = b.dataset.rec;
    const d = D(sel);
    view = new Date(d.getFullYear(), d.getMonth(), 1);
    go('hist');
  });
  /* A new range keeps the day you were looking at on screen. */
  $('seg').onclick = e => {
    const b = e.target.closest('button');
    if (!b || +b.dataset.r === span) return;
    const a = analyse(span, page);
    span = +b.dataset.r;
    if (page) {
      const [y, m] = parts(a.td),
        [v, w] = parts(a.e);
      page = span === 365 ? Math.floor((y * 12 + m - v * 12 - w) / 12) : Math.floor((a.td - a.e) / span);
    }
    feedback.tap();
    drawIns();
  };
  const flip = n => {
    const way = n > page ? 1 : -1;
    page = n;
    feedback.tap();
    const on = document.activeElement;
    drawIns(way);
    // The button just used stops at either end; the other one takes over.
    if (on?.disabled && /^i(prev|next)$/.test(on.id))
      $(on.id === 'inext' ? 'iprev' : 'inext').focus({ preventScroll: true, focusVisible: byKey });
  };
  $('iprev').onclick = () => flip(page + 1);
  $('inext').onclick = () => flip(page - 1);
  $('inow').onclick = () => {
    flip(0);
    $('iprev').focus({ preventScroll: true });
  };
  let wide = innerWidth;
  addEventListener('resize', () => {
    if (wide !== innerWidth && cur === 'ins') fit();
    wide = innerWidth;
  });
  return { analyse, tips, drawIns, dur };
})();
