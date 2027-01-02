/* history: a pager of months, or of years when jumping. Pages are numbered (year * 12 + month, or the year) and built only while in sight. */
let view = new Date();
view = new Date(view.getFullYear(), view.getMonth(), 1);
const pg = { years: false, at: null, to: 0, stop: null, els: new Map() },
  monthNo = d => d.getFullYear() * 12 + d.getMonth(),
  monthAt = i => new Date(Math.floor(i / 12), i % 12, 1),
  pageNo = () => (pg.years ? view.getFullYear() : monthNo(view)),
  // The newest page: this month, or later if a trip west has left entries ahead of today.
  lastPage = () => {
    const l = logBook().all.at(-1),
      m = Math.max(monthNo(new Date()), l ? monthNo(D(l.d)) : 0);
    return pg.years ? Math.floor(m / 12) : m;
  },
  firstPage = () => (pg.years ? 2000 : 24000),
  monthName = i => intl({ month: 'long', year: 'numeric' }).format(monthAt(i)),
  pageName = i => (pg.years ? String(i) : monthName(i)),
  shade = n => Math.min(n, 3);
function pageHTML(i) {
  const td = day(new Date());
  if (pg.years) {
    const mo = logBook().mo,
      c = Array.from({ length: 12 }, (_, m) => mo.get(`${i}-${p2(m + 1)}`) || 0),
      top = Math.max(...c);
    return c
      .map((n, m) => {
        const k = `${i}-${p2(m + 1)}`;
        return `<button class="day mon l${!n ? 0 : n === top ? 3 : n > top * 0.8 ? 2 : 1}${td.startsWith(k) ? ' now' : ''}" data-m="${i * 12 + m}" ${!n && k > td.slice(0, 7) ? 'disabled' : ''} aria-label="${monthName(i * 12 + m)}: ${n} logged"><b>${nice(k + '-01', { month: 'short' })}</b><span>${n || ''}</span></button>`;
      })
      .join('');
  }
  const a = monthAt(i),
    pre = day(a).slice(0, 7);
  let h = [0, 1, 2, 3, 4, 5, 6].map(x => `<i>${'SMTWTFS'[x]}</i>`).join('') + '<s></s>'.repeat(a.getDay());
  for (let x = 1, z = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(); x <= z; x++) {
    const d = `${pre}-${p2(x)}`,
      q = onDay(d).length;
    h += `<button class="day l${shade(q)}${d === td ? ' now' : ''}" data-d="${d}" ${d === td ? 'aria-current="date"' : ''} ${d > td && !q ? 'disabled' : ''} aria-label="${nice(d)}: ${q} logged"><b>${x}</b><span>${q > 4 ? q : '<u></u>'.repeat(q)}</span></button>`;
  }
  return h;
}
// Puts the strip of pages at `p`, which may be between two of them.
function pageAt(p) {
  const box = $('cal'),
    w = box.clientWidth,
    a = Math.floor(p + 1e-4),
    need = Math.abs(p - Math.round(p)) < 1e-3 ? [Math.round(p)] : [a, a + 1];
  if (!need.includes(pg.to)) need.push(pg.to); // the page that gives the card its height is always there
  pg.at = p;
  pg.els.forEach((el, i) => {
    if (!need.includes(i)) {
      el.remove();
      pg.els.delete(i);
    }
  });
  need.forEach(i => {
    let el = pg.els.get(i);
    if (!el) {
      pg.els.set(i, (el = document.createElement('div')));
      el.className = pg.years ? 'cal yr' : 'cal';
      setHTML(el, pageHTML(i));
      box.append(el);
    }
    // Only the page being settled on has height, can be reached and is read out.
    el.classList.toggle('off', i !== pg.to);
    el.inert = i !== pg.to;
    el.style.transform = i === p ? '' : `translate3d(${(i - p) * w}px,0,0)`;
  });
}
function pageHead(i = pg.to) {
  const now = new Date(),
    top = lastPage();
  setHTML($('month'), pageName(i));
  $('month').setAttribute('aria-expanded', pg.years);
  $('month').setAttribute('aria-label', pageName(i) + (pg.years ? ', back to the days' : ', choose a month'));
  $('prev').ariaLabel = pg.years ? 'Previous year' : 'Previous month';
  $('next').ariaLabel = pg.years ? 'Next year' : 'Next month';
  $('prev').disabled = pg.to <= firstPage();
  $('next').disabled = pg.to >= top;
  $('jump').textContent = pg.years ? 'This year' : 'This month';
  $('jump').hidden = pg.to === (pg.years ? now.getFullYear() : monthNo(now));
}
// Turns to page `i`, carrying on from wherever the strip is and however fast it was going.
function pageTo(i, v = 0) {
  i = bound(i, firstPage(), lastPage());
  const w = $('cal').clientWidth,
    moved = i !== pageNo();
  if (pg.stop) pg.stop();
  pg.to = i;
  if (moved) {
    view = pg.years ? new Date(i, view.getMonth(), 1) : monthAt(i);
    sel = '';
  }
  const on = document.activeElement;
  glide(() => {
    pageAt(pg.at);
    pageHead();
    if (moved) drawList(true);
  });
  if (moved) $('hsay').textContent = `${pageName(i)}. ${$('msum').textContent}`;
  // The button just used can go away with the last page; the title takes over.
  if (['prev', 'next', 'jump'].includes(on?.id) && (on.disabled || on.hidden))
    $('month').focus({ preventScroll: true, focusVisible: byKey });
  pg.stop = springTo(
    pg.at * w,
    i * w,
    v,
    x => pageAt(x / w),
    () => {
      pg.stop = null;
      pageAt(i);
    },
    16,
  );
}
function drawHist() {
  const i = pageNo();
  if (pg.at === null || (!pg.stop && pg.to !== i) || !$('cal').firstChild) {
    pg.els.forEach(el => el.remove());
    pg.els.clear();
    pg.to = i;
    pageAt(i);
  }
  pg.els.forEach((el, x) => setHTML(el, pageHTML(x)));
  pageHead();
  drawList();
}
function mark() {
  $('cal')
    .querySelectorAll('[data-d]')
    .forEach(b => {
      b.classList.toggle('sel', b.dataset.d === sel);
      b.setAttribute('aria-pressed', b.dataset.d === sel);
    });
}
function drawList(turned) {
  const box = $('hlist'),
    td = day(new Date()),
    yd = day(add(new Date(), -1)),
    Y = String(view.getFullYear()),
    pre = pg.years ? Y : day(view).slice(0, 7),
    { by, all } = logBook(),
    days = [...by.keys()].filter(d => d.startsWith(pre)).reverse(),
    n = days.reduce((a, d) => a + by.get(d).length, 0);
  mark();
  setHTML(
    $('msum'),
    n
      ? `${n} logged on ${many(days.length, 'day')}`
      : all.length && (pg.years ? Y : pre) < all[0].d.slice(0, pre.length)
        ? `Your log starts in ${monthName(monthNo(D(all[0].d)))}.`
        : pg.years
          ? `Nothing logged in ${Y}.`
          : '',
  );
  box.hidden = pg.years;
  if (pg.years) return;
  if (!sel && !n) {
    box._k = null;
    return setHTML(
      box,
      `<div class="cd none" data-g>${icon(3)}<p>Nothing logged in ${esc(view.toLocaleDateString(undefined, { month: 'long' }))}. Tap a day to add one you missed.</p></div>`,
    );
  }
  if (box._h) box.innerHTML = box._h = '';
  const name = d => (d === td ? 'Today' : d === yd ? 'Yesterday' : nice(d)),
    show = sel ? [sel] : days;
  keyedList(
    box,
    show.map(d => [
      d + (sel ? '+' : ''),
      `<section data-g><h3 class="dh"><span>${name(d)}</span>${sel ? '<button class="lk" id="all">Show month</button>' : '<span class="n"></span>'}</h3><div class="cd ents"><ul class="rows"></ul>${sel ? `<p class="sub" hidden>Nothing logged this day.</p>${d > td ? '' : `<button class="addday" data-new="${d}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add one for this day</button>`}` : ''}</div></section>`,
    ]),
  );
  show.forEach((d, i) => {
    const s = box.children[i],
      L = onDay(d);
    entryList(s.querySelector('ul'), [...L].reverse());
    if (sel) s.querySelector('p').hidden = !!L.length;
    else s.querySelector('.n').innerHTML = `${L.length}<span class="i-vh"> logged</span>`;
  });
  if (turned) once(box, 'turn', 260);
}
$('prev').onclick = () => pageTo(pg.to - 1);
$('next').onclick = () => pageTo(pg.to + 1);
// Swaps the days for a year of months and back, in the same card.
function pageMode(years, month) {
  if (pg.stop) pg.stop();
  pg.stop = null;
  if (month !== undefined) view = monthAt(month);
  sel = '';
  const inside = $('cal').contains(document.activeElement);
  glide(() => {
    pg.years = years;
    pg.at = null;
    drawHist();
  });
  once($('cal'), years ? 'out' : 'in', 300);
  if (inside) $('month').focus({ preventScroll: true, focusVisible: byKey });
}
$('month').onclick = () => {
  feedback.tap();
  pageMode(!pg.years);
};
$('jump').onclick = () => {
  const now = new Date(),
    i = pg.years ? now.getFullYear() : monthNo(now);
  // One page of travel is enough to say which way it went.
  if (Math.abs(i - pg.to) > 1) {
    if (pg.stop) pg.stop();
    pg.els.forEach(el => el.remove());
    pg.els.clear();
    pg.at = i - Math.sign(i - pg.to);
  }
  pageTo(i);
};
swipes($('cal'), () => {
  const w = $('cal').clientWidth,
    moving = !!pg.stop,
    from = pg.at,
    home = pg.to;
  if (moving) pg.stop();
  return {
    move(dx) {
      const a = firstPage(),
        z = lastPage();
      let p = from - dx / w;
      if (p > z) p = z + rubberBand((p - z) * w, 120) / w;
      if (p < a) p = a - rubberBand((a - p) * w, 120) / w;
      pageAt(p);
      const i = bound(Math.round(p), a, z);
      if (setHTML($('month'), pageName(i))) feedback.tap();
    },
    end(dx, v) {
      const p = pg.at - (v * 0.18) / w;
      pageTo(bound(Math.round(p), home - 1, home + 1), -v);
    },
    drop() {
      if (moving) pageTo(home);
    },
  };
});
$('cal').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  feedback.tap();
  if (b.dataset.m) return pageMode(false, +b.dataset.m);
  const d = b.dataset.d;
  sel = sel === d ? '' : d;
  drawList(true);
  once(b, 'hit');
};
// Arrow keys walk the days.
$('cal').onkeydown = e => {
  const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: pg.years ? -3 : -7, ArrowDown: pg.years ? 3 : 7 }[e.key];
  if (!by || !document.activeElement.matches('#cal button')) return;
  e.preventDefault();
  const a = [...$('cal').querySelectorAll('.cal:not(.off) button')],
    b = a[a.indexOf(document.activeElement) + by];
  if (b) b.focus();
};
$('hlist').addEventListener('click', e => {
  if (e.target.id !== 'all') return;
  const was = sel;
  sel = '';
  drawList(true);
  $('cal').querySelector(`.cal:not(.off) [data-d="${was}"]`)?.focus({ preventScroll: true, focusVisible: byKey });
});
addEventListener('resize', () => cur === 'hist' && !pg.stop && pg.at !== null && pageAt(pg.to));
