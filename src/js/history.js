/* history */
let view = new Date();
view = new Date(view.getFullYear(), view.getMonth(), 1);
function drawHist() {
  const n = new Date(),
    td = day(n),
    Y = view.getFullYear(),
    M = view.getMonth(),
    pre = `${Y}-${p2(M + 1)}`,
    mine = sorted()
      .reverse()
      .filter(r => r.d.startsWith(pre)),
    list = sel ? mine.filter(r => r.d === sel) : mine;
  $('month').textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const nowM = td.startsWith(pre);
  $('next').disabled = nowM;
  $('jump').hidden = nowM;
  let h = [...'SMTWTFS'].map(x => `<i>${x}</i>`).join('') + '<span></span>'.repeat(view.getDay());
  for (let i = 1, z = new Date(Y, M + 1, 0).getDate(); i <= z; i++) {
    const d = `${pre}-${p2(i)}`,
      q = mine.filter(r => r.d === d).length;
    h += `<button class="day l${Math.min(q, 3)}${d === td ? ' now' : ''}${d === sel ? ' sel' : ''}" data-d="${d}" aria-pressed="${d === sel}" ${d > td ? 'disabled' : ''} aria-label="${nice(d)}: ${q} logged">${q ? `<b>${q}</b>` : ''}<span>${i}</span></button>`;
  }
  $('cal').innerHTML = h;
  const by = {};
  list.forEach(r => (by[r.d] ??= []).push(r));
  let o = sel
    ? `<div class="dh" style="align-items:center;margin-bottom:0"><button class="lk" style="padding:0" data-new="${sel}">Log for this day</button><button class="lk" style="padding:0" id="all">Show whole month</button></div>`
    : '';
  if (sel && !by[sel]) by[sel] = [];
  o += Object.keys(by)
    .sort()
    .reverse()
    .map(
      d =>
        `<h3 class="dh"><span>${d === td ? 'Today' : nice(d)}</span><span>${by[d].length || ''}</span></h3><div class="cd" style="padding-block:4px">${by[d].length ? `<ul class="rows">${by[d].map(item).join('')}</ul>` : '<p class="sub" style="padding:12px 0">Nothing logged this day.</p>'}</div>`,
    )
    .join('');
  $('hlist').innerHTML =
    o ||
    `<div class="cd none">${icon(3)}<p>Nothing logged in ${view.toLocaleDateString(undefined, { month: 'long' })}.</p></div>`;
  if ($('all'))
    $('all').onclick = () => {
      sel = '';
      drawHist();
    };
}
const turn = x => {
  if (x > 0 && $('next').disabled) return;
  view = new Date(view.getFullYear(), view.getMonth() + x, 1);
  sel = '';
  drawHist();
  once($('cal'), x > 0 ? 'fwd' : 'rev', 350);
};
$('prev').onclick = () => turn(-1);
$('next').onclick = () => turn(1);
$('jump').onclick = () => {
  const n = new Date();
  view = new Date(n.getFullYear(), n.getMonth(), 1);
  sel = '';
  drawHist();
};
let tx = 0,
  ty = 0;
$('cal').addEventListener(
  'touchstart',
  e => {
    tx = e.touches[0].clientX;
    ty = e.touches[0].clientY;
  },
  { passive: true },
);
$('cal').addEventListener(
  'touchend',
  e => {
    const x = e.changedTouches[0].clientX - tx,
      y = e.changedTouches[0].clientY - ty;
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
  },
  { passive: true },
);
$('cal').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset.d;
  sel = sel === d ? '' : d;
  drawHist();
  const x = $('cal').querySelector(`[data-d="${d}"]`);
  x.focus({ preventScroll: true });
  once(x, 'hit');
};
