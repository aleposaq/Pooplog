/* today */
let oldest = '';
function drawToday() {
  const n = new Date(),
    td = day(n),
    B = logBook(),
    L = onDay(td),
    last = B.all.at(-1),
    N = rows.length;
  oldest = N ? B.all[0].d : '';
  setHTML($('date'), esc(n.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })));
  if (setHTML($('today'), String(L.length)) && fresh) once($('today'), 'land', 700);
  setHTML(
    $('tline'),
    L.length
      ? L.length === 1
        ? 'poop so far'
        : 'poops so far'
      : down
        ? 'Log unavailable'
        : !ready
          ? 'Loading your log…'
          : N
            ? 'Nothing yet today'
            : 'Nothing yet',
  );
  setHTML($('last'), esc(down || (last ? 'Last one ' + since(last, n) : ready ? 'Your first one starts the log' : '')));
  drawWeek(n, td);
  drawStats(td, N);
  const list = $('tlist');
  if (L.length) {
    setHTML(list, '<ul class="rows"></ul>');
    entryList(list.firstChild, [...L].reverse());
  } else
    setHTML(
      list,
      N
        ? `<button class="ghost" data-new=""><i>${icon(3)}</i><span>It’ll show up here. Tap to log one.</span></button>`
        : ready
          ? `<div class="none">${icon(3)}<p>Two taps, right when it happens, and the time is saved for you.</p><button class="cta" data-new="">Log a poop</button></div>`
          : '',
    );
  const T = N ? tips(analyse(30)) : [],
    // A different one each day, the same one all day.
    tip = T[Math.floor(D(td) / 864e5) % (T.length || 1)];
  setHTML(
    $('tease'),
    tip
      ? `<div class="cd"><p class="sub">From your last 30 days</p><ul class="tips"><li><b>${tip[0]}</b><span>${tip[1]}</span></li></ul><button class="lk" style="padding:0;margin-bottom:-12px" data-go="ins">See all insights</button></div>`
      : '',
  );
  // With nothing logged yet, setting up comes before anything else. Later it can wait its turn.
  const c = $('cards'),
    at = N ? $('tease') : document.querySelector('#t-today .hero');
  if (at.nextElementSibling !== c) at.after(c);
  cards();
}
// The last seven days, ending today, so there is always a week to look at, Sundays included.
function drawWeek(n, td) {
  const wk = $('wk');
  keyedList(
    wk,
    Array.from({ length: 7 }, (_, i) => {
      const k = day(add(n, i - 6)),
        c = onDay(k).length;
      return [
        k,
        `<button data-day="${k}" class="${c ? 'has' : oldest && k > oldest && k < td ? 'zero' : ''} ${k === td ? 'now' : ''}" aria-label="${k === td ? 'Today' : nice(k)}: ${c} logged">${k === td ? 'Today' : nice(k, { weekday: 'short' })}<i>${c || ''}</i></button>`,
      ];
    }),
  );
  const o = fresh && rows.find(r => r.id === fresh),
    b = o && wk._k.get(o.d);
  if (b) once(b.el, 'land', 700);
}
// Averages of two days say nothing, so a new log counts up to its first patterns instead.
function drawStats(td, N) {
  const y = td.slice(0, 4);
  if (!N) return setHTML($('tstats'), '');
  if (N < 5)
    return setHTML(
      $('tstats'),
      `<div class="cd start"><h2>Getting started</h2><p class="sub">${5 - N} more and your first patterns show up.</p><div class="dots5" role="img" aria-label="${N} of 5 logged">${[0, 1, 2, 3, 4].map(i => `<i class="${i < N ? 'on' : ''}"></i>`).join('')}</div></div>`,
    );
  const a = analyse(30),
    s = streakNow(),
    w = a.days >= 29 ? 30 : a.days; // averages cover finished days, so a full window holds 29
  setHTML(
    $('tstats'),
    `<div class="tiles">${[
      [s, 'day streak'],
      [rate(a.avg), w < 2 ? 'a day so far' : `a day, last ${w} days`],
      [rows.filter(r => r.d.startsWith(y)).length, 'in ' + y],
    ]
      .map(([v, l]) => `<div class="tile"><b class="num">${v}</b><span>${l}</span></div>`)
      .join('')}</div>`,
  );
}
$('wk').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  sel = b.dataset.day;
  const d = D(sel);
  view = new Date(d.getFullYear(), d.getMonth(), 1);
  pg.years = false;
  go('hist', true);
};
/* the clock: "9 hr ago" is never stale, and the day turns over at midnight or whenever the app comes back */
let tickAt = 0,
  tickDay = day(new Date());
function tick() {
  clearTimeout(tickAt);
  if (document.hidden) return;
  const n = new Date(),
    was = tickDay;
  tickDay = day(n);
  tickAt = setTimeout(tick, 6e4 - (+n % 6e4) + 50);
  if (was !== tickDay) {
    // Someone looking at the current month or year stays with it into the new one.
    if (day(view).slice(0, 7) === was.slice(0, 7)) view = new Date(n.getFullYear(), n.getMonth(), 1);
    if (sel === was) sel = '';
  }
  if (cur === 'today' || was !== tickDay) render();
  if ($('log').open) {
    $('wt').ariaLive = 'off';
    form();
  }
}
document.addEventListener('visibilitychange', tick);
addEventListener('pageshow', tick);
addEventListener('focus', tick);
tickAt = setTimeout(tick, 6e4 - (Date.now() % 6e4) + 50);
