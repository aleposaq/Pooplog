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
  rate = x => (x > 0 && num(x) === '0' ? '&lt;0.1' : num(x)), // for HTML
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
const good = r =>
  r &&
  /^\d{4}-(0[1-9]|1[0-2])-\d\d$/.test(r.d) &&
  /^([01]\d|2[0-3]):[0-5]\d$/.test(r.t) &&
  D(r.d).getDate() === +r.d.slice(8) &&
  K[r.k - 1];
// 140 is counted the way maxlength counts; never leave half an emoji at the cut
const clipNote = s =>
  s
    .trim()
    .slice(0, 140)
    .replace(/[\ud800-\udbff]$/, '')
    .trim();
const tidy = r => {
  const o = { d: r.d, t: r.t, k: +r.k };
  if (FEEL[r.f]) o.f = r.f;
  if (typeof r.n === 'string' && r.n.trim()) o.n = clipNote(r.n);
  return o;
};
// Building a formatter is slow and this page asks for hundreds, so each kind is built once.
const fmts = {},
  intl = o => (fmts[JSON.stringify(o)] ??= new Intl.DateTimeFormat(undefined, o));
const nice = (d, o = { weekday: 'long', month: 'short', day: 'numeric' }) => intl(o).format(D(d)),
  // The saved clock time exactly as it was, even 2:30 AM on the night the clocks jump past it.
  hm = (d, t) =>
    intl({ hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
      Date.UTC(2000, 0, 1, +t.slice(0, 2), +t.slice(3)),
    ),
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
/* motion */
// A spring that settles without bouncing, from `from` to `to`, starting at speed `v` in px a second.
// Returns a stop function, so anything can be caught mid-flight, or null if there was nowhere to go.
function springTo(from, to, v, set, done, w = 18) {
  if (calm() || (Math.abs(from - to) < 0.5 && Math.abs(v) < 20)) {
    set(to);
    if (done) done();
    return null;
  }
  const a = from - to,
    b = v + w * a;
  let t0, id, tm;
  const stop = () => {
      cancelAnimationFrame(id);
      clearTimeout(tm);
    },
    end = () => {
      stop();
      set(to);
      if (done) done();
    },
    step = now => {
      t0 ??= now - 16;
      const t = (now - t0) / 1e3,
        q = Math.exp(-w * t),
        x = (a + b * t) * q;
      if (Math.abs(x) < 0.5 && Math.abs(b * q - w * x) < 20) return end();
      set(to + x);
      id = requestAnimationFrame(step);
    };
  id = requestAnimationFrame(step);
  tm = setTimeout(end, 1200); // frames stop in the background; whoever is waiting must not
  return stop;
}
const rubberBand = (x, room) => (x * 0.55 * room) / (room + 0.55 * x),
  bound = (x, a, b) => Math.max(a, Math.min(b, x));
// Finger speed in px a second over its last tenth of a second, or none if it has stopped moving.
function fingerPace() {
  let p = [];
  return {
    add(x) {
      p = [...p.slice(-11), [performance.now(), x]];
    },
    get v() {
      const l = p.at(-1);
      if (p.length < 2 || performance.now() - l[0] > 90) return 0;
      const a = p.find((q, i) => l[0] - q[0] < 100 || i === p.length - 2);
      return l[0] > a[0] ? ((l[1] - a[1]) / (l[0] - a[0])) * 1e3 : 0;
    },
  };
}
// Sideways drags inside `box`. `grab(e)` returns {move(dx), end(dx, v), drop()} or nothing. Up and down stays with the page.
function swipes(box, grab) {
  let g = null,
    mute = 0;
  const finish = (e, lost) => {
    if (!g || e.pointerId !== g.id) return;
    const { own, h, x } = g,
      v = lost ? 0 : g.p.v;
    g = null;
    if (!own) return h.drop && h.drop();
    mute = performance.now() + 80;
    h.end(e.clientX && !lost ? e.clientX - x : own.dx, v);
  };
  box.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button) return;
    if (g && g.h.drop) g.h.drop(); // a mouse let go elsewhere
    g = null;
    const h = grab(e);
    if (!h) return;
    g = { id: e.pointerId, h, x: e.clientX, y: e.clientY, p: fingerPace(), own: null };
    g.p.add(e.clientX);
  });
  box.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.own) {
      if (Math.hypot(dx, dy) < 7) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.3) {
        const { h } = g;
        g = null;
        return h.drop && h.drop();
      }
      g.own = { dx: 0 };
      g.x += Math.sign(dx) * 7; // only what it took to tell is lost, so a flick of two events still counts
      try {
        box.setPointerCapture(e.pointerId);
      } catch {}
    }
    g.own.dx = e.clientX - g.x;
    g.p.add(e.clientX);
    g.h.move(g.own.dx);
  });
  box.addEventListener('pointerup', e => finish(e));
  box.addEventListener('pointercancel', e => finish(e, 1));
  // Once it is a sideways drag, the page must not start scrolling under it.
  box.addEventListener('touchmove', e => g && g.own && e.cancelable && e.preventDefault(), { passive: false });
  box.addEventListener(
    'click',
    e => {
      if (performance.now() < mute) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
}
/* drawing */
// Sets HTML only when it changed, so a redraw each minute never disturbs a finger, a focus or an animation.
function setHTML(el, h) {
  if (el._h === h) return false;
  el.innerHTML = el._h = h;
  return true;
}
// Keeps a list in step with [[key, html], …], reusing every node whose HTML is the same.
function keyedList(box, list) {
  const old = box._k || new Map(),
    now = new Map();
  list.forEach(([k, h], i) => {
    let o = old.get(k);
    if (!o || o.h !== h) {
      const t = document.createElement('template');
      t.innerHTML = h;
      const el = t.content.firstElementChild;
      if (o) o.el.replaceWith(el);
      o = { h, el };
    }
    now.set(k, o);
    if (box.children[i] !== o.el) box.insertBefore(o.el, box.children[i] || null);
  });
  while (box.children.length > list.length) box.lastElementChild.remove();
  box._k = now;
}
// Runs `fn`, then lets whatever it moved glide from its old place to the new one.
function glide(fn) {
  if (calm()) return fn();
  const at = new Map();
  document.querySelectorAll('.tab:not([hidden]) [data-g]').forEach(el => at.set(el, el.getBoundingClientRect().top));
  fn();
  const off = new Map();
  at.forEach((y, el) => {
    if (el.isConnected) off.set(el, y - el.getBoundingClientRect().top);
  });
  const moving = [];
  off.forEach((d, el) => {
    const up = el.parentElement.closest('[data-g]'),
      x = d - (off.get(up) || 0);
    if (Math.abs(x) > 1 && at.get(el) < innerHeight + 200) moving.push([el, x]);
  });
  // By transition, not Element.animate: in Chromium, rows moved that way could stop taking taps until the next redraw.
  const put = (el, t, y) => Object.assign(el.style, { transition: t, transform: y });
  moving.forEach(([el, x]) => put(el, 'none', `translateY(${x}px)`));
  if (moving.length) void document.body.offsetWidth;
  moving.forEach(([el]) => {
    put(el, 'transform .38s cubic-bezier(.2,.9,.3,1)', '');
    clearTimeout(el._g);
    el._g = setTimeout(() => put(el, '', ''), 430);
  });
}
/* toast */
let tt = 0;
function toast(t, fn, label = 'Undo', ms = fn ? 6500 : Math.max(3200, t.length * 70)) {
  clearTimeout(tt);
  const d = document.createElement('div');
  d.id = 'toast';
  d.textContent = t;
  const away = () => {
    if (!d.isConnected || d.inert) return;
    d.inert = true;
    d.classList.add('bye');
    setTimeout(() => d.remove(), calm() ? 0 : 200);
  };
  if (fn) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      clearTimeout(tt);
      const had = d.contains(document.activeElement);
      d.remove();
      if (had) refocus(null);
      fn();
    };
    d.append(b);
  }
  d.onclick = e => e.target === d && away();
  $('tw').replaceChildren(d);
  // Above an open sheet when there is one.
  if (document.querySelector('dialog[open]') && d.showPopover) {
    d.popover = 'manual';
    d.showPopover();
  }
  const wait = () => (clearTimeout(tt), (tt = setTimeout(away, ms)));
  // It never leaves while someone is on its button.
  d.addEventListener('focusin', () => clearTimeout(tt));
  d.addEventListener('focusout', () => d.isConnected && wait());
  wait();
}
const unsaved = () => `That didn’t save. Try again, or free up some space on this ${HOME.device}.`;
const oops = () => {
  feedback.warn();
  toast(unsaved());
};
/* focus: Safari does not focus a button when it is tapped, so remember what was tapped */
let lastTap = null,
  byKey = false;
addEventListener('keydown', () => (byKey = true), true);
addEventListener('pointerdown', () => (byKey = false), true);
addEventListener('click', e => (lastTap = e.target.closest && e.target.closest('button,a,input,summary')), true);
function refocus(el) {
  if (el && !el.isConnected)
    el = el.id
      ? $(el.id)
      : el.dataset.id && document.querySelector(`.tab:not([hidden]) [data-id="${CSS.escape(el.dataset.id)}"]`);
  if (!el || !el.getClientRects().length) el = $('plus');
  if (document.activeElement) document.activeElement.blur();
  el.focus({ preventScroll: true, focusVisible: byKey });
}
/* sheets: one vertical position `y` (0 is open), moved by a finger or a spring, never both */
const vvp = window.visualViewport,
  vpProbe = document.createElement('div');
vpProbe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1';
document.body.append(vpProbe);
const sheetOf = d => (d._s ??= { y: 0, to: 0, kb: 0, vh: 0, stop: null, g: null, p: null, from: null, hard: false }),
  sheetBox = d => d.querySelector('[data-scroll]') || d;
function sheetAt(d, y) {
  sheetOf(d).y = y;
  d.style.transform = y ? `translate3d(0,${y}px,0)` : '';
  d.style.setProperty('--dim', bound(1 - y / d.offsetHeight, 0, 1));
}
function sheetTo(d, open, v = 0) {
  const s = sheetOf(d);
  if (s.stop) s.stop();
  s.to = open ? 0 : d.offsetHeight + 20;
  s.stop = null;
  s.stop = springTo(
    s.y,
    s.to,
    v,
    y => sheetAt(d, y),
    () => {
      s.stop = null;
      if (!open) d.close();
    },
    open ? 18 : 24,
  );
}
function openSheet(d) {
  const s = sheetOf(d);
  s.from = lastTap || document.activeElement;
  s.hard = false;
  s.g = null;
  d.classList.remove('bye');
  if (!d.open) {
    d.showModal();
    document.documentElement.classList.add('lock');
    sheetFit(d);
    sheetAt(d, d.offsetHeight);
  }
  sheetBox(d).scrollTop = 0;
  sheetTo(d, true);
}
// Resolves once the sheet is gone. `soft` is the person putting it away, which a finger may still catch.
function shut(d, soft, v = 0) {
  if (!d.open) return Promise.resolve();
  const s = sheetOf(d),
    p = (s.p ??= new Promise(f => (s.done = f)));
  if (s.hard) return p;
  s.hard = !soft;
  if (s.hard) s.g = null;
  d.classList.toggle('bye', s.hard);
  sheetTo(d, false, v);
  return p;
}
// Keeps a sheet above the keyboard. Safari leaves the page its full height and only shrinks and pans the part you see.
function sheetFit(d) {
  const s = sheetOf(d),
    H = vpProbe.offsetHeight,
    up = vvp && vvp.scale < 1.05 && H - vvp.height > 120,
    vh = up ? vvp.height : 0,
    kb = up ? Math.max(0, H - vvp.height - vvp.offsetTop) : 0;
  if ((s.g && s.g.own) || s.hard || (kb === s.kb && vh === s.vh)) return;
  const was = d.getBoundingClientRect().top,
    grew = vh !== s.vh;
  Object.assign(s, { kb, vh });
  d.style.bottom = kb ? kb + 'px' : '';
  d.style.maxHeight = up ? vh - 8 + 'px' : '';
  up ? d.style.setProperty('--sb', '0px') : d.style.removeProperty('--sb');
  if (!grew || !d.style.getPropertyValue('--dim')) return;
  // The top edge carries on from where it was.
  s.y += was - d.getBoundingClientRect().top;
  sheetTo(d, !s.to);
  if (up) sheetSee(d);
}
// Scrolls the field being typed in clear of the button below it.
function sheetSee(d) {
  const el = document.activeElement,
    box = sheetBox(d);
  if (!box.contains(el) || !el.matches('input,textarea')) return;
  const r = el.getBoundingClientRect(),
    b = box.getBoundingClientRect();
  if (r.bottom > b.bottom - 14) box.scrollTop += r.bottom - b.bottom + 14;
}
if (vvp)
  ['resize', 'scroll'].forEach(t =>
    vvp.addEventListener(t, () => document.querySelectorAll('.sheet[open]').forEach(sheetFit)),
  );
document.querySelectorAll('.sheet').forEach(d => {
  const s = sheetOf(d),
    close = d.close.bind(d);
  let mute = 0;
  d.onclose = () => {
    if (d.open) return;
    if (s.stop) s.stop();
    Object.assign(s, { y: 0, to: 0, kb: 0, vh: 0, stop: null, g: null, hard: false });
    d.classList.remove('bye');
    ['transform', 'bottom', 'maxHeight'].forEach(k => (d.style[k] = ''));
    ['--dim', '--sb'].forEach(k => d.style.removeProperty(k));
    document.documentElement.classList.remove('lock');
  };
  // The `close` event comes a task later, but whoever awaits shut() needs the page back now.
  d.close = () => {
    const f = s.done,
      soft = !s.hard;
    close();
    d.onclose();
    refocus(s.from);
    s.p = s.done = null;
    if (f) f();
    if (soft) d.dispatchEvent(new Event('dismissed')); // put away by the person, not by saving
  };
  const leave = () => shut(d, true);
  d.oncancel = e => {
    e.preventDefault();
    leave();
  };
  d.querySelector('[data-x]').onclick = leave;
  d.addEventListener(
    'click',
    e => {
      if (performance.now() < mute) {
        e.stopPropagation();
        e.preventDefault();
      } else if (e.target === d && e.clientY < d.getBoundingClientRect().top) leave();
    },
    true,
  );
  const start = (id, x, y, el) => {
      if (s.hard || s.g) return;
      const box = sheetBox(d),
        body = box.contains(el) && !el.closest('.grab');
      s.g = {
        id,
        x,
        y,
        base: s.y,
        far: 0,
        p: fingerPace(),
        own: !!s.stop || s.y !== 0, // a sheet in flight is caught at once
        free: !body || box.scrollHeight <= box.clientHeight + 1, // else it drags only from the top of its scroll
        out: el === d && y < d.getBoundingClientRect().top,
      };
      s.g.p.add(y);
      if (s.stop) s.stop();
      s.stop = null;
    },
    // Returns true when the page must not scroll with this movement.
    move = (id, x, y) => {
      const g = s.g;
      if (!g || g.id !== id) return false;
      const dx = x - g.x,
        dy = y - g.y,
        far = Math.hypot(dx, dy) >= 6,
        box = sheetBox(d);
      if (g.out) return far;
      g.p.add(y);
      if (!g.own) {
        // Claiming a smaller movement could cost a tap from a finger that is not quite still.
        if (!far) return false;
        if (!g.free && !(box.scrollTop <= 0 && dy > Math.abs(dx))) {
          s.g = null;
          return false;
        }
        g.own = true;
        g.y += Math.sign(dy) * 6;
        const el = document.activeElement;
        if (s.vh && el && el.matches('input,textarea')) el.blur();
      }
      let to = g.base + y - g.y;
      g.far = Math.max(g.far, Math.abs(y - g.y));
      if (to < 0 && !g.free) {
        box.scrollTop = -to;
        to = 0;
      }
      sheetAt(d, to < 0 ? -rubberBand(-to, 90) : to);
      return true;
    },
    end = id => {
      const g = s.g;
      if (!g || g.id !== id) return;
      s.g = null;
      if (!g.own) return;
      const v = g.p.v;
      if (g.far > 6) mute = performance.now() + 80;
      const stay = g.far > 6 ? s.y <= 0 || s.y + v * 0.35 < Math.min(d.offsetHeight * 0.4, 260) : !s.to;
      if (stay) sheetTo(d, true, v);
      else shut(d, true, v);
      sheetFit(d);
    };
  d.addEventListener(
    'touchstart',
    e => {
      const t = e.changedTouches[0];
      if (e.touches.length === 1) s.g = null;
      start('t' + t.identifier, t.clientX, t.clientY, e.target);
    },
    { passive: true },
  );
  d.addEventListener(
    'touchmove',
    e => {
      let own = false;
      for (const t of e.changedTouches) own = move('t' + t.identifier, t.clientX, t.clientY) || own;
      if (own && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  ['touchend', 'touchcancel'].forEach(n =>
    d.addEventListener(n, e => {
      for (const t of e.changedTouches) end('t' + t.identifier);
    }),
  );
  const g = d.querySelector('.grab');
  g.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button || e.target.closest('button')) return;
    start('m', e.clientX, e.clientY, e.target);
    g.setPointerCapture(e.pointerId);
  });
  g.addEventListener('pointermove', e => e.pointerType === 'mouse' && move('m', e.clientX, e.clientY));
  ['pointerup', 'pointercancel'].forEach(n => g.addEventListener(n, () => end('m')));
});
const press = (box, key, v) =>
  box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === String(v)));
/* shared */
// Everything the screens ask of the log, worked out once each time it changes.
// Within one minute, the one logged first comes first: ids start with the time they were made.
let bk = {};
function logBook() {
  if (bk.of !== rows) {
    const s = rows.map(r => [r.d + r.t + r.id, r]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
      by = new Map(),
      mo = new Map();
    bk = { of: rows, all: s.map(x => x[1]), by, mo };
    bk.all.forEach(r => {
      by.has(r.d) ? by.get(r.d).push(r) : by.set(r.d, [r]);
      const m = r.d.slice(0, 7);
      mo.set(m, (mo.get(m) || 0) + 1);
    });
  }
  return bk;
}
const sorted = () => [...logBook().all],
  onDay = d => logBook().by.get(d) || [];
const item = r =>
  `<li data-g><button class="rw" data-id="${esc(r.id)}">${icon(r.k - 1)}<span><b>${K[r.k - 1]}</b><small>${[hm(r.d, r.t), FEEL[r.f]].filter(Boolean).join(' · ')}</small>${typeof r.n === 'string' && r.n ? `<small class="nb">${esc(r.n)}</small>` : ''}</span></button></li>`;
// A list of entries whose rows survive redraws. The one named in `fresh` arrives with a flourish.
function entryList(ul, list) {
  keyedList(
    ul,
    list.map(r => [r.id, item(r)]),
  );
  const o = fresh && ul._k.get(fresh);
  if (o) once(o.el, 'in', 1800);
}
function streakNow() {
  const s = logBook().by;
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
// When an entry was, in words. Entries keep the clock time of wherever they were made, so after flying west one can sit
// ahead of the clock here: that says its time, never a wrong "ago". In the hour that repeats each autumn, the later one wins.
function since(r, n = new Date()) {
  let at = D(r.d, r.t);
  const again = new Date(+at + 36e5),
    d = dd(r.d, day(n));
  if (again <= n && clock(again) === r.t) at = again;
  if (n - at < -6e4)
    return (d ? nice(r.d, { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' : 'at ') + hm(r.d, r.t);
  return n - at < 864e5 ? ago(n - at) : d < 2 ? 'yesterday' : d + ' days ago';
}
const scrollAt = {};
function go(t, top) {
  const old = cur,
    same = old === t;
  if (!same) scrollAt[old] = scrollY;
  cur = t;
  document.querySelectorAll('.tab').forEach(s => (s.hidden = s.id !== 't-' + t));
  document
    .querySelectorAll('.tb [data-t]')
    .forEach(b => (b.dataset.t === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  render();
  if (!same) {
    const tab = $('t-' + t);
    once(tab, 'go', 300);
    // Sent here from inside another tab: start at the top, where the title says where this is.
    if (lastTap && !lastTap.getClientRects().length && lastTap.closest('.tab')) {
      const h = tab.querySelector('h1');
      h.tabIndex = -1;
      h.focus({ preventScroll: true, focusVisible: false });
    }
  }
  // Tapping the tab you are on goes to its top, and from there back to now.
  if (same && t === 'hist' && !top && scrollY < 5 && !$('jump').hidden) $('jump').click();
  scrollTo({ top: same || top ? 0 : scrollAt[t] || 0, behavior: same && !calm() ? 'smooth' : 'instant' });
}
document.querySelectorAll('.tb [data-t]').forEach(b => (b.onclick = () => go(b.dataset.t)));
