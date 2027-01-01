/* analytics: every average counts only days since the first entry */
function analyse(sp) {
  const n = new Date(),
    td = day(n),
    all = sorted(),
    first = all[0]?.d || td,
    s = sp === 365 ? day(new Date(n.getFullYear(), n.getMonth() - 11, 1)) : day(add(n, 1 - sp)),
    from = first > s ? first : s,
    len = dd(s, td) + 1,
    ps = day(add(D(s), -len));
  const L = all.filter(r => r.d >= s && r.d <= td),
    B = first <= ps ? all.filter(r => r.d >= ps && r.d < s) : null,
    days = dd(from, td) + 1;
  const groups = x => [0, 1, 2].map(i => x.filter(r => gi(r.k) === i).length),
    T = L.map(r => +D(r.d, r.t)),
    gaps = T.slice(1)
      .map((t, i) => t - T[i])
      .sort((a, b) => a - b);
  const hrs = Array(24).fill(0),
    wd = Array(7).fill(0),
    wn = Array(7).fill(0);
  L.forEach(r => {
    hrs[+r.t.slice(0, 2)]++;
    wd[D(r.d).getDay()]++;
  });
  for (let i = 0; i < days; i++) wn[add(D(from), i).getDay()]++;
  return {
    sp,
    s,
    td,
    from,
    len,
    days,
    L,
    n: L.length,
    avg: L.length / days,
    B,
    pavg: B && B.length / len,
    g: groups(L),
    pg: B && groups(B),
    kinds: K.map((_, i) => L.filter(r => r.k === i + 1).length),
    hrs,
    wd: wd.map((v, i) => (wn[i] ? v / wn[i] : 0)),
    wn,
    active: new Set(L.map(r => r.d)).size,
    med: gaps.length ? (gaps[(gaps.length - 1) >> 1] + gaps[gaps.length >> 1]) / 2 : 0,
    long: gaps.at(-1) || 0,
  };
}
const dur = ms => {
  const h = ms / 36e5;
  return h < 1
    ? Math.max(1, Math.round(ms / 6e4)) + ' min'
    : h < 48
      ? num(h, h < 10 ? 1 : 0) + ' hr'
      : num(h / 24) + ' days';
};
const WD = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
function tips(a) {
  const o = [];
  if (a.n < 5) return o;
  const before = a.sp === 365 ? 'the 12 months before' : `the ${a.sp} days before`;
  const part = [0, 0, 0, 0];
  a.hrs.forEach((v, h) => (part[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3] += v));
  const q = lead(part);
  if (a.B && a.B.length >= 5) {
    const x = a.avg - a.pavg;
    if (Math.abs(x) >= 0.15)
      o.push([
        `You’re going ${x > 0 ? 'more' : 'less'} often`,
        `${num(a.avg)} a day, compared with ${num(a.pavg)} in ${before}.`,
      ]);
    const y = a.g[1] / a.n - a.pg[1] / a.B.length;
    if (Math.abs(y) >= 0.1)
      o.push([
        `${y > 0 ? 'More' : 'Fewer'} in the typical range`,
        `${pct(a.g[1] / a.n)} were cracked or smooth, compared with ${pct(a.pg[1] / a.B.length)} in ${before}.`,
      ]);
  }
  if (q.length === 1 && part[q[0]] / a.n >= 0.4)
    o.push([
      `${P[q[0]]} is your time`,
      `${pct(part[q[0]] / a.n)} of entries fall ${q[0] === 3 ? 'from' : 'between'} ${PT[q[0]].replace(' to ', q[0] === 3 ? ' to ' : ' and ')}.`,
    ]);
  if (a.days >= 14 && a.n >= 10) {
    const m = lead(a.wd);
    if (m.length === 1 && a.wd[m[0]] >= a.avg * 1.25)
      o.push([
        `${WD[m[0]]} are busiest`,
        `${num(a.wd[m[0]])} on an average ${WD[m[0]].slice(0, -1)}, against ${num(a.avg)} a day overall.`,
      ]);
    const e = [0, 6],
      f = x => {
        let v = 0,
          c = 0;
        x.forEach(i => {
          v += a.wd[i] * a.wn[i];
          c += a.wn[i];
        });
        return v / c;
      },
      we = f(e),
      wk = f([1, 2, 3, 4, 5]);
    if (Math.abs(we - wk) >= 0.25)
      o.push([
        `Weekends run ${we > wk ? 'higher' : 'lower'}`,
        `${num(we)} a day on weekends and ${num(wk)} on weekdays.`,
      ]);
  }
  const F = a.L.filter(r => FEEL[r.f]);
  if (F.length >= 5) {
    const s = F.filter(r => r.f === 'strained').length,
      u = F.filter(r => r.f === 'urgent').length;
    if (s || u)
      o.push([
        s >= u ? `${pct(s / F.length)} felt strained` : `${pct(u / F.length)} felt urgent`,
        `Out of the ${F.length} entries where you noted how it felt.`,
      ]);
  }
  if (a.long >= 1728e5) o.push([`Longest wait: ${dur(a.long)}`, `You usually go about ${dur(a.med)} between entries.`]);
  if (!o.length)
    o.push(['Steady as it goes', `You logged on ${a.active} of ${many(a.days, 'day')}, with no big swings.`]);
  return o;
}
let charts = [];
function chart({ data, mid, dec, avg, unit, rest, head }) {
  const m = Math.max(...data.map(x => x.v)),
    top = dec ? Math.max(1, Math.ceil(m * 2) / 2) : Math.max(2, Math.ceil(m / 2) * 2),
    i = charts.push({ data, rest, unit, dec }) - 1;
  return `<p class="ro" id="ro${i}">${rest}</p><div class="ch" id="ch${i}" tabindex="0" role="group" aria-label="Chart. Use the left and right arrow keys to read each bar.">${[top, top / 2].map(v => `<u style="bottom:${(v / top) * 100}%"><span>${num(v, 2)}</span></u>`).join('')}${data.map(x => `<i><b style="height:${(x.v / top) * 100}%"></b></i>`).join('')}${avg ? `<s style="bottom:${Math.min(1, avg / top) * 100}%"></s>` : ''}</div><div class="ax ${mid ? 'mid' : ''}" aria-hidden="true">${data.map(x => `<span>${x.a ? `<em>${x.a}</em>` : ''}</span>`).join('')}</div><details><summary>Show as a table</summary><table><tr><th>${head}</th><th>Poops</th></tr>${data.map(x => `<tr><td>${x.l}</td><td>${num(x.v)}</td></tr>`).join('')}</table></details>`;
}
function wire() {
  charts.forEach((c, i) => {
    const el = $('ch' + i),
      ro = $('ro' + i),
      bars = [...el.querySelectorAll(':scope>i')];
    let at = -1;
    const show = j => {
      at = j;
      el.classList.toggle('pick', j >= 0);
      bars.forEach((b, x) => b.classList.toggle('on', x === j));
      if (j < 0) ro.innerHTML = c.rest;
      else {
        const x = c.data[j],
          v = num(x.v);
        ro.innerHTML = `<b>${v}</b> ${c.unit || (v === '1' ? 'poop' : 'poops')}, ${x.l}`;
      }
    };
    const pt = e => {
      const r = el.getBoundingClientRect();
      show(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length))));
    };
    el.onpointerdown = pt;
    el.onpointermove = e => {
      if (e.pointerType === 'mouse' || e.buttons) pt(e);
    };
    el.onpointerleave = e => {
      if (e.pointerType === 'mouse') show(-1);
    };
    el.onblur = () => show(-1);
    el.onkeydown = e => {
      const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (s) {
        e.preventDefault();
        ro.setAttribute('aria-live', 'polite');
        show(Math.max(0, Math.min(bars.length - 1, at < 0 ? (s > 0 ? 0 : bars.length - 1) : at + s)));
      }
    };
  });
}
function buckets(a) {
  const o = { month: 'short', day: 'numeric' },
    c = (x, y) => a.L.filter(r => r.d >= x && r.d <= y).length,
    end = D(a.td);
  if (a.sp <= 30)
    return Array.from({ length: a.sp }, (_, i) => {
      const d = day(add(D(a.s), i));
      return {
        v: c(d, d),
        l: nice(d, { weekday: 'short', ...o }),
        a:
          a.sp === 7
            ? nice(d, { weekday: 'narrow' })
            : i === 0 || i === 10 || i === 20
              ? nice(d, o)
              : i === 29
                ? 'Today'
                : '',
      };
    });
  if (a.sp === 90)
    return Array.from({ length: 13 }, (_, i) => {
      const y = add(end, -7 * (12 - i)),
        x = add(y, -6),
        f = day(x) < a.s ? a.s : day(x);
      return {
        v: c(f, day(y)),
        l: `${nice(f, o)} to ${nice(day(y), o)}`,
        a: i % 4 === 0 && i < 12 ? nice(f, o) : i === 12 ? 'Now' : '',
      };
    });
  return Array.from({ length: 12 }, (_, i) => {
    const x = new Date(end.getFullYear(), end.getMonth() - 11 + i, 1);
    return {
      v: c(day(x), day(new Date(x.getFullYear(), x.getMonth() + 1, 0))),
      l: x.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      a: x.toLocaleDateString(undefined, { month: 'narrow' }),
    };
  });
}
function drawIns() {
  press($('seg'), 'r', span);
  charts = [];
  const a = analyse(span);
  if (!a.n) {
    $('ins').innerHTML =
      `<div class="cd none">${icon(3)}<p>${rows.length ? 'Nothing logged in this range. Try a longer one.' : 'Log a few and your patterns will show up here.'}</p>${rows.length ? '' : '<button class="cta" data-new="">Log a poop</button>'}</div>`;
    return;
  }
  const diff = (x, f, u = '') =>
      x === null
        ? ''
        : `<em>${Math.abs(x) < 0.05 ? 'Same as before' : `${x > 0 ? 'Up' : 'Down'} ${f(Math.abs(x))}${u}`}</em>`,
    T = tips(a),
    pk = lead(a.hrs),
    per = span <= 30 ? 'day' : span === 90 ? 'week' : 'month';
  const tl = (v, l, e = '') => `<div class="tile"><b class="num">${v}</b><span>${l}</span>${e}</div>`,
    wl = lead(a.wd);
  let h = `<div class="tiles two">${tl(
    num(a.avg),
    'a day on average',
    diff(a.B ? a.avg - a.pavg : null, x => num(x)),
  )}${tl(
    a.n,
    'logged',
    diff(a.B ? a.n - a.B.length : null, x => x),
  )}${tl(a.med ? dur(a.med) : '–', 'usual time between')}${tl(pct(a.active / a.days), `of days had one (${a.active} of ${a.days})`)}</div>`;
  if (a.B)
    h += `<p class="note" style="margin:-4px 4px 14px">Changes compare with the ${span === 365 ? '12 months' : span + ' days'} before.</p>`;
  h += `<div class="cd"><h2>${a.n < 5 ? 'Patterns are coming' : 'What stands out'}</h2>${a.n < 5 ? `<p class="sub">Log ${5 - a.n} more and this spot will point out your patterns.</p><div class="mt"><i style="width:${a.n * 20}%"></i></div>` : `<ul class="tips">${T.map(x => `<li><b>${x[0]}</b><span>${x[1]}</span></li>`).join('')}</ul>`}</div>`;
  h += `<div class="cd"><h2>How often</h2>${chart({ data: buckets(a), mid: span === 7 || span === 365, avg: span <= 30 ? a.avg : 0, rest: span <= 30 ? `By day. The dashed line is your average, ${num(a.avg)}.` : `By ${per}. Tap a bar for details.`, head: per[0].toUpperCase() + per.slice(1) })}</div>`;
  const km = Math.max(...a.kinds);
  h += `<div class="cd"><h2>Consistency</h2><p class="sub">${pct(a.g[1] / a.n)} in the typical range</p><div class="mix" role="img" aria-label="${GN.map((g, i) => `${g} ${pct(a.g[i] / a.n)}`).join(', ')}">${a.g.map((v, i) => (v ? `<i style="flex:${v} 0 0;background:var(--c${i + 1})">${v / a.n >= 0.15 ? pct(v / a.n) : ''}</i>` : '')).join('')}</div><div class="lg">${GN.map((g, i) => `<span style="--k:var(--c${i + 1})">${g}</span>`).join('')}</div>${K.map((k, i) => `<div class="kr" style="--k:var(--c${gi(i + 1) + 1})">${icon(i)}<span>${k}</span><i style="width:${(a.kinds[i] / km) * 100}%"></i><span>${a.kinds[i]}</span></div>`).join('')}</div>`;
  h += `<div class="cd"><h2>Time of day</h2>${chart({ data: a.hrs.map((v, i) => ({ v, l: `${hr(i)} to ${hr(i + 1)}`, a: i % 6 === 0 ? hr(i) : '' })), mid: true, rest: pk.length === 1 ? `Most often between ${hr(pk[0])} and ${hr(pk[0] + 1)}.` : 'No single hour stands out yet.', head: 'Hour' })}</div>`;
  if (a.days >= 7)
    h += `<div class="cd"><h2>Day of the week</h2>${chart({ data: a.wd.map((v, i) => ({ v, l: `on an average ${WD[i].slice(0, -1)}`, a: 'SMTWTFS'[i] })), mid: true, dec: true, rest: wl.length === 1 ? `${WD[wl[0]]} lead with ${num(a.wd[wl[0]])} on average.` : 'Average per day. Your top days are tied.', head: 'Day' })}</div>`;
  const F = Object.keys(FEEL).map(f => a.L.filter(r => r.f === f).length),
    fm = Math.max(...F);
  if (fm)
    h += `<div class="cd"><h2>How it felt</h2><p class="sub">${many(
      F.reduce((x, y) => x + y),
      'entry',
    ).replace('entrys', 'entries')} with a feeling noted</p>${Object.values(FEEL)
      .map(
        (f, i) =>
          `<div class="kr" style="--k:var(--c2);grid-template-columns:84px minmax(0,1fr) 30px"><span>${f}</span><i style="width:${(F[i] / fm) * 100}%"></i><span>${F[i]}</span></div>`,
      )
      .join('')}</div>`;
  h += `<p class="note">Groups follow the Bristol stool scale: hard pellets and lumpy are firm, cracked and smooth are typical, and the rest are loose. Averages count from your first entry. This is for curiosity, not a diagnosis, so talk to a doctor about blood, pain or a change that lasts.</p>`;
  $('ins').innerHTML = h;
  wire();
}
$('seg').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    span = +b.dataset.r;
    drawIns();
  }
};
