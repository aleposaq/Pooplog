/* today */
function drawToday() {
  const n = new Date(),
    td = day(n),
    all = sorted(),
    L = all.filter(r => r.d === td),
    last = all.at(-1),
    w = range('week', n)[0];
  $('date').textContent = n.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  $('today').textContent = L.length;
  $('tline').textContent = L.length
    ? L.length === 1
      ? 'poop so far'
      : 'poops so far'
    : down
      ? 'Log unavailable'
      : !ready
        ? 'Loading your log…'
        : 'Nothing yet';
  $('last').textContent =
    down || (last ? 'Last one ' + ago(n - D(last.d, last.t)) : ready ? 'Tap + to log your first' : '');
  $('wk').innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = add(w, i),
      k = day(d),
      c = rows.filter(r => r.d === k).length;
    return `<button data-day="${k}" class="${c ? 'has' : ''} ${k === td ? 'now' : ''}" ${k > td ? 'disabled' : ''} aria-label="${nice(k)}: ${c} logged">${'SMTWTFS'[i]}<i>${c || ''}</i></button>`;
  }).join('');
  const a = rows.length ? analyse(30) : null;
  $('ttiles').innerHTML = rows.length
    ? [
        [streakNow(), 'day streak'],
        [a.n ? num(a.avg) : '–', 'a day, last 30 days'],
        [rows.filter(r => r.d.startsWith(td.slice(0, 4))).length, 'in ' + td.slice(0, 4)],
      ]
        .map(([v, l]) => `<div class="tile"><b class="num">${v}</b><span>${l}</span></div>`)
        .join('')
    : '';
  $('ttiles').hidden = !rows.length;
  $('tlist').innerHTML = L.length
    ? `<ul class="rows">${L.reverse().map(item).join('')}</ul>`
    : `<div class="none">${icon(3)}<p>${rows.length ? 'Nothing logged today yet.' : 'Your log is empty. Add the first one and your stats start here.'}</p><button class="cta" data-new="" ${ready ? '' : 'disabled'}>Log a poop</button></div>`;
  const tip = a && tips(a)[0];
  $('tease').innerHTML = tip
    ? `<div class="cd"><p class="sub">From your last 30 days</p><ul class="tips"><li><b>${tip[0]}</b><span>${tip[1]}</span></li></ul><button class="lk" style="padding:0" data-go="ins">See all insights</button></div>`
    : '';
  cards();
}
$('wk').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    sel = b.dataset.day;
    const d = D(sel);
    view = new Date(d.getFullYear(), d.getMonth(), 1);
    go('hist');
  }
};
