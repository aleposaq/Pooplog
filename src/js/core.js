const $ = i => document.getElementById(i),
  p2 = n => String(n).padStart(2, '0');
const K = ['Hard pellets', 'Lumpy', 'Cracked', 'Smooth', 'Soft blobs', 'Mushy', 'Liquid'];
let hold = false,
  sel = '',
  fresh = '',
  shown = -1,
  skip = null;
const S = { kind: 0, when: '0', feel: '', edit: null };
let rows = [],
  ready = false,
  busy = false,
  cur = 'today',
  span = 30,
  down = '';
const FEEL = { easy: 'Easy', strained: 'Strained', urgent: 'Urgent' },
  G = [
    [1, 2],
    [3, 4],
    [5, 6, 7],
  ],
  GN = ['Firm', 'Typical', 'Loose'],
  gi = k => (k < 3 ? 0 : k < 5 ? 1 : 2);
const day = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`,
  clock = d => p2(d.getHours()) + ':' + p2(d.getMinutes());
const D = (d, t) => {
  const [a, b, x] = d.split('-').map(Number),
    [h, m] = (t || '12:00').split(':').map(Number);
  return new Date(a, b - 1, x, h, m);
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
  num = (x, n = 1) => x.toFixed(n).replace(/\.0+$/, ''),
  pct = x => Math.round(x * 100) + '%';
const pref = {
  get(k, d) {
    try {
      return localStorage.getItem('pl-' + k) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('pl-' + k, v);
    } catch {}
  },
};
const good = r => r && /^\d{4}-\d\d-\d\d$/.test(r.d) && /^\d\d:\d\d$/.test(r.t) && K[r.k - 1];
const tidy = r => {
  const o = { d: r.d, t: r.t, k: +r.k };
  if (FEEL[r.f]) o.f = r.f;
  if (typeof r.n === 'string' && r.n.trim()) o.n = r.n.trim().slice(0, 140);
  return o;
};
const nice = (d, o = { weekday: 'long', month: 'short', day: 'numeric' }) => D(d).toLocaleDateString(undefined, o),
  hm = (d, t) => D(d, t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  dd = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const hr = h => new Date(2027, 0, 1, h % 24).toLocaleTimeString(undefined, { hour: 'numeric' });
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n),
  fmt = (d, o) => d.toLocaleDateString(undefined, o),
  many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function range(type, d) {
  const y = d.getFullYear(),
    m = d.getMonth();
  if (type === 'week') {
    const a = add(d, -d.getDay());
    return [a, add(a, 7)];
  }
  return type === 'month' ? [new Date(y, m, 1), new Date(y, m + 1, 1)] : [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
}
const within = ([a, b]) => rows.filter(r => r.d >= day(a) && r.d < day(b));
const P = ['Morning', 'Afternoon', 'Evening', 'Night'],
  PN = ['Early bird', 'Midday regular', 'Evening unwinder', 'Night owl'],
  PT = ['5 AM to noon', 'noon to 5 PM', '5 to 10 PM', '10 PM to 5 AM'];
const lead = a => {
  const m = Math.max(...a);
  return a.map((v, i) => (v === m ? i : -1)).filter(i => i >= 0);
};
let tt = 0;
function toast(t, fn, label = 'Undo') {
  clearTimeout(tt);
  const d = document.createElement('div');
  d.id = 'toast';
  d.textContent = t;
  if (fn) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      d.remove();
      fn();
    };
    d.append(b);
  }
  $('tw').replaceChildren(d);
  tt = setTimeout(() => d.remove(), fn ? 6500 : 3200);
}
const oops = () => toast('That didn’t save. Try again.');
/* sheets */
function openSheet(d) {
  d.classList.remove('bye');
  d.style.translate = '';
  d.showModal();
  d.scrollTop = 0;
  document.documentElement.classList.add('lock');
}
async function shut(d) {
  if (!d.open || d.classList.contains('bye')) return;
  if (!calm()) {
    d.classList.add('bye');
    await wait(190);
  }
  d.close();
  d.classList.remove('bye');
  d.style.translate = '';
}
document.querySelectorAll('.sheet').forEach(d => {
  d.onclose = () => document.documentElement.classList.remove('lock');
  d.oncancel = e => {
    e.preventDefault();
    shut(d);
  };
  d.querySelector('[data-x]').onclick = () => shut(d);
  d.addEventListener('click', e => {
    if (e.target === d && e.clientY < d.getBoundingClientRect().top) shut(d);
  });
  const g = d.querySelector('.grab');
  let y0 = null;
  g.onpointerdown = e => {
    if (e.target.closest('button')) return;
    y0 = e.clientY;
    g.setPointerCapture(e.pointerId);
  };
  g.onpointermove = e => {
    if (y0 !== null) d.style.translate = `0 ${Math.max(0, e.clientY - y0)}px`;
  };
  g.onpointerup = g.onpointercancel = e => {
    if (y0 === null) return;
    const m = e.clientY - y0;
    y0 = null;
    if (m > 90) shut(d);
    else d.style.translate = '';
  };
});
const press = (box, key, v) =>
  box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === String(v)));
/* shared */
const item = (r, o) =>
  `<li class="${r.id === fresh ? 'in' : ''}"><button class="rw" data-id="${esc(r.id)}">${icon(r.k - 1)}<span><b>${K[r.k - 1]}</b><small>${[hm(r.d, r.t), FEEL[r.f]].filter(Boolean).join(' · ')}</small>${typeof r.n === 'string' && r.n ? `<small>${esc(r.n)}</small>` : ''}</span></button></li>`;
const sorted = () => [...rows].sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t));
function streakNow() {
  const s = new Set(rows.map(r => r.d));
  let x = new Date(),
    n = 0;
  if (!s.has(day(x))) x = add(x, -1);
  while (s.has(day(x))) {
    n++;
    x = add(x, -1);
  }
  return n;
}
const ago = ms => {
  const m = Math.floor(ms / 6e4);
  return m < 1
    ? 'just now'
    : m < 60
      ? m + ' min ago'
      : m < 1440
        ? Math.floor(m / 60) + ' hr ago'
        : many(Math.floor(m / 1440), 'day') + ' ago';
};
function go(t) {
  const old = cur;
  cur = t;
  document.querySelectorAll('.tab').forEach(s => (s.hidden = s.id !== 't-' + t));
  document
    .querySelectorAll('.tb [data-t]')
    .forEach(b => (b.dataset.t === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  render();
  if (old !== t) once($('t-' + t), 'go', 300);
  scrollTo(0, 0);
}
document.querySelectorAll('.tb [data-t]').forEach(b => (b.onclick = () => go(b.dataset.t)));
