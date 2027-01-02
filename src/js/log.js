/* saving: one path for the quick choices and the form, so nothing is ever written twice */
async function commit(v, was, putAway) {
  if (busy) return false;
  busy = hold = true;
  let id;
  try {
    id = await store.set(was, tidy(v));
  } catch {
    busy = hold = false;
    render();
    return false;
  }
  feedback.done();
  try {
    await putAway();
    if (!was && pref.get('flush', '1') === '1') {
      if (cur === 'today' && !calm()) setTimeout(() => scrollTo(0, 0), 250); // unseen, behind the flush
      await flush(v.k);
    }
  } finally {
    busy = hold = false;
    land(id, v, was);
  }
  return true;
}
// The entry arrives: its row slides in, the rest makes room, the count drops into place.
function land(id, v, was) {
  const n = new Date(),
    y = String(n.getFullYear()),
    c = rows.filter(r => r.d.startsWith(y)).length,
    big = !was && v.d.startsWith(y) && BIG.includes(c);
  fresh = was ? '' : id;
  glide(render);
  fresh = '';
  if (was) return toast('Changes saved.');
  if (cur === 'today' && scrollY > 0) scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
  if (big) confetti(document.body);
  toast(
    big
      ? c === 1
        ? `First one of ${y}. And so it begins.`
        : `That’s number ${c} of ${y}!`
      : v.d === day(n)
        ? cheer(v)
        : `Logged for ${nice(v.d, { weekday: 'long', month: 'short', day: 'numeric' })}.`,
    () => erase(id, 'Entry removed.'),
  );
}
// Something true about this one, and now and then a joke. Never the same twice running.
let said = '';
function cheer(v) {
  const n = onDay(v.d).length,
    s = streakNow(),
    all = logBook().all,
    i = all.findLastIndex(r => r.d === v.d && r.t === v.t),
    gap = i > 0 ? D(v.d, v.t) - D(all[i - 1].d, all[i - 1].t) : 0,
    o = [];
  if (n > 1) o.push(`That’s ${n} today.`);
  if (n === 1 && s > 2) o.push(`${s} days in a row.`);
  if (gap >= 432e5) o.push(`${dur(gap)} since the last one.`);
  const pool = (o.length && Math.random() > 0.25 ? o : YAY).filter(x => x !== said);
  said = pool[Math.floor(Math.random() * pool.length)] || YAY[0];
  return 'Logged. ' + said;
}
// Deletes an entry and offers it back, from a swipe, the form or an undo.
async function erase(id, said) {
  const r = rows.find(x => x.id === id);
  if (!r) return true;
  try {
    await moved(() => store.del(id));
  } catch {
    feedback.warn();
    toast('That entry couldn’t be deleted. Try again.');
    return false;
  }
  if (said) toast(said);
  else {
    const back = async () => {
      try {
        fresh = id;
        await moved(() => store.set(id, tidy(r)));
        feedback.tap();
        toast('Entry restored.');
      } catch {
        feedback.warn();
        toast(unsaved(), back, 'Undo', 1e4); // still the only way back, so keep offering it
      } finally {
        fresh = '';
      }
    };
    toast('Entry deleted.', back, 'Undo', 1e4);
  }
  return true;
}
// Redraws once after `fn`, with everything gliding to its new place.
async function moved(fn) {
  hold = true;
  try {
    await fn();
  } finally {
    hold = false;
    glide(render);
  }
}
/* quick log: tap +, then tap one. Or hold +, slide to one and let go. */
const tiles = (k, a) =>
  `<button type="button" class="kind" id="${a}${k}" data-k="${k}">${icon(k - 1)}<span>${K[k - 1]}</span></button>`;
$('qk').innerHTML =
  K.map((_, i) => tiles(i + 1, 'q')).join('') +
  '<button type="button" class="kind" id="qmore"><svg viewBox="0 0 80 56" aria-hidden="true"><g fill="none" stroke="var(--teal)" stroke-width="4" stroke-linecap="round"><path d="M22 18h14M52 18h6M22 38h6M44 38h14"/><circle cx="44" cy="18" r="6"/><circle cx="36" cy="38" r="6"/></g></svg><span>Add details</span></button>';
const quick = $('quick'),
  behind = on => document.querySelectorAll('main,.tb').forEach(x => (x.inert = on));
let qOff = 0;
function openQuick() {
  if (!ready) return toast(down || 'Your log is still loading.');
  if (busy || quick.classList.contains('on')) return;
  const r = $('plus').getBoundingClientRect(),
    tips = +pref.get('hold', 0);
  quick.style.setProperty('--px', r.left + r.width / 2 + 'px');
  quick.style.setProperty('--py', innerHeight - r.top - r.height / 2 + 'px');
  // A tip for people who have the hang of it, until they use it or have seen it a few times.
  const tip = rows.length > 4 && tips < 5 && matchMedia('(pointer:coarse)').matches;
  if (tip) pref.set('hold', tips + 1);
  $('qp').textContent = 'Tap one to log it now.' + (tip ? ' Or hold + and slide.' : '');
  clearTimeout(qOff);
  quick.hidden = false;
  void quick.offsetWidth;
  quick.classList.add('on');
  feedback.tap();
}
// Once no finger is down: the page behind goes quiet and the keyboard lands here.
function readyQuick() {
  behind(true);
  (byKey ? $('q1') : quick).focus({ preventScroll: true });
}
function closeQuick(back) {
  if (!quick.classList.contains('on')) return;
  quick.classList.remove('on');
  aim(null);
  behind(false);
  qOff = setTimeout(() => (quick.hidden = true), calm() ? 0 : 200);
  if (back) refocus($('plus'));
}
let aimed = null;
function aim(b) {
  if (b === aimed) return;
  if (aimed) aimed.classList.remove('aim');
  aimed = b;
  if (b) {
    b.classList.add('aim');
    feedback.tap();
  }
}
async function choose(b) {
  if (busy) return;
  if (!b.dataset.k) {
    closeQuick();
    return openLog();
  }
  const n = new Date();
  if (
    !(await commit({ d: day(n), t: clock(n), k: +b.dataset.k }, null, async () => {
      b.classList.add('aim');
      aimed = b;
      if (!calm()) await wait(90); // long enough to see which one took
      closeQuick(true);
    }))
  ) {
    closeQuick(true);
    oops();
  }
}
$('qk').onclick = e => {
  const b = e.target.closest('button');
  if (b) choose(b);
};
$('qx').onclick = quick.querySelector('.qs').onclick = () => closeQuick(true);
quick.onkeydown = e => {
  if (e.key === 'Escape') closeQuick(true);
  if (e.key !== 'Tab') return;
  const a = [...quick.querySelectorAll('button')],
    i = a.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1);
  e.preventDefault();
  a.at(i % a.length).focus();
};
addEventListener('resize', () => closeQuick());
{
  const plus = $('plus');
  let g = null,
    mute = 0;
  const under = e => {
    const el = document.elementFromPoint(e.clientX, e.clientY),
      b = el && el.closest('#qk button');
    return b || null;
  };
  plus.onpointerdown = e => {
    if (e.button || !e.isPrimary) return;
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, held: false, t: setTimeout(() => lift(), 280) };
  };
  // Held, or pulled up towards the choices: open under the finger, with nothing chosen until it gets there.
  const lift = () => {
    if (!g || g.held || !ready) return;
    openQuick();
    g.held = quick.classList.contains('on');
    if (g.held) plus.setPointerCapture(g.id);
  };
  plus.onpointermove = e => {
    if (!g) return;
    if (!g.held && g.y - e.clientY > 16) {
      clearTimeout(g.t);
      lift();
    }
    if (g.held) aim(under(e));
  };
  const done = (e, lost) => {
    if (!g) return;
    clearTimeout(g.t);
    const { held } = g;
    g = null;
    if (!held) return;
    mute = performance.now() + 120;
    const b = lost ? null : under(e);
    pref.set('hold', 9);
    if (b) choose(b);
    else {
      aim(null);
      if (quick.classList.contains('on')) readyQuick(); // turning the phone closes it under the finger
    }
  };
  plus.onpointerup = e => done(e);
  plus.onpointercancel = e => done(e, true);
  plus.oncontextmenu = e => e.preventDefault();
  // Letting go can also count as a tap on whatever has appeared under the finger.
  quick.addEventListener('click', e => performance.now() < mute && e.stopPropagation(), true);
  plus.onclick = () => {
    if (performance.now() < mute) return;
    openQuick();
    if (quick.classList.contains('on')) readyQuick();
  };
}
/* the form: details, past days and edits */
$('kinds').innerHTML = K.map((_, i) => tiles(i + 1, 'k')).join('');
const moment = () => {
  if (S.when !== 'pick') {
    const at = new Date(Date.now() - S.when * 6e4);
    return [day(at), clock(at)];
  }
  return [$('dt').value, $('tm').value];
};
function form() {
  press($('kinds'), 'k', S.kind);
  press($('when'), 'v', S.when);
  press($('feel'), 'f', S.feel);
  $('pick').hidden = S.when !== 'pick';
  $('when').hidden = !!(S.edit || S.past);
  $('lt').textContent = S.edit
    ? 'Edit entry'
    : S.past && S.past === $('dt').value
      ? `Log for ${nice(S.past, { weekday: 'short', month: 'short', day: 'numeric' })}`
      : 'Log a poop';
  $('save').textContent = S.edit ? 'Save changes' : 'Log it';
  $('save').disabled = busy;
  $('del').hidden = !S.edit;
  const n = new Date(),
    [d, t] = moment(),
    gap = d && dd(d, day(n));
  $('dt').max = day(n);
  // Says what will be saved, which matters most just after midnight.
  $('wt').textContent =
    !d || !t
      ? ''
      : D(d, t) > n
        ? 'Not yet'
        : `${gap === 0 ? 'Today' : gap === 1 ? 'Yesterday' : nice(d, { weekday: 'short', month: 'short', day: 'numeric' })}, ${hm(d, t)}`;
  const nt = $('nt'),
    left = 140 - nt.value.length;
  $('nc').textContent = left < 30 ? `${left} left` : 'Optional';
  nt.style.height = 'auto';
  nt.style.height = nt.scrollHeight + 'px';
}
const state = () => JSON.stringify([S.kind, S.feel, S.when, $('nt').value, S.when === 'pick' && moment()]);
function openLog(r, d) {
  if (!ready) return toast(down || 'Your log is still loading.');
  if (busy) return;
  const n = new Date(),
    past = !r && d && d !== day(n) ? d : ''; // adding one that was missed: the day is known, the time has to be given
  Object.assign(S, {
    kind: r ? r.k : 0,
    feel: (r && r.f) || '',
    edit: r ? r.id : null,
    past,
    when: r || past ? 'pick' : '0',
  });
  $('nt').value = (r && r.n) || '';
  $('dt').value = r ? r.d : d || day(n);
  $('tm').value = r ? r.t : past ? '' : clock(n);
  $('err').textContent = '';
  openSheet($('log'));
  form();
  S.was = state();
}
$('kinds').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  S.kind = +b.dataset.k;
  $('err').textContent = '';
  feedback.tap();
  form();
};
$('when').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  // Picking starts from whatever was chosen last.
  if (b.dataset.v === 'pick') [$('dt').value, $('tm').value] = moment();
  S.when = b.dataset.v;
  $('wt').ariaLive = 'polite'; // read out when they change it, not as the clock ticks
  $('err').textContent = '';
  feedback.tap();
  form();
};
$('feel').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  S.feel = S.feel === b.dataset.f ? '' : b.dataset.f;
  feedback.tap();
  form();
};
$('dt').oninput = $('tm').oninput = () => {
  $('wt').ariaLive = 'polite';
  $('err').textContent = '';
  form();
};
$('nt').oninput = () => {
  if (/[\r\n]/.test($('nt').value)) $('nt').value = $('nt').value.replace(/\s*[\r\n]+\s*/g, ' ');
  form();
  sheetSee($('log'));
};
$('nt').onkeydown = e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  $('nt').blur(); // Done puts the keyboard away; saving is its own tap
};
$('form').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const bad = (t, el) => {
    $('err').textContent = t;
    feedback.warn();
    if (el) el.scrollIntoView({ block: 'center', behavior: calm() ? 'instant' : 'smooth' });
  };
  if (!S.kind) return bad('Pick a consistency first.', $('kinds'));
  const [d, t] = moment();
  if (!d || !t) return bad(d ? 'Add a time. A rough one is fine.' : 'Add a date and a time.', $('pick'));
  const was = S.edit && rows.find(x => x.id === S.edit); // made ahead of this clock, before a flight west
  if (D(d, t) > new Date() && !(was && was.d === d && was.t === t))
    return bad('That time hasn’t happened yet.', $('pick'));
  if (d < '2000') return bad('That’s before 2000. Check the year.', $('pick'));
  $('save').disabled = true;
  if (!(await commit({ d, t, k: S.kind, f: S.feel, n: $('nt').value }, S.edit, () => shut($('log'))))) bad(unsaved());
  $('save').disabled = false;
};
$('del').onclick = async () => {
  if (busy) return;
  const id = S.edit;
  feedback.warn();
  await shut($('log'));
  await erase(id);
  if (document.activeElement === document.body) refocus(null);
};
// Put away with something in it, perhaps by accident: keep it one tap away.
$('log').addEventListener('dismissed', () => {
  if (state() === S.was) return;
  const keep = { ...S },
    v = ['nt', 'dt', 'tm'].map(i => $(i).value),
    r = rows.find(x => x.id === keep.edit);
  toast(
    keep.edit ? 'Changes not saved.' : 'Entry not saved.',
    () => {
      openLog(keep.edit && r);
      Object.assign(S, keep);
      ['nt', 'dt', 'tm'].forEach((i, x) => ($(i).value = v[x]));
      form();
    },
    'Reopen',
  );
});
/* rows: tap to edit, swipe left to delete */
let opened = null;
function shutRow(v = 0) {
  const o = opened;
  opened = null;
  if (o) rowTo(o, 0, v);
}
function rowAt(o, x) {
  o.x = x;
  o.row.style.transform = x ? `translate3d(${x}px,0,0)` : '';
  const full = x < -o.w * 0.55;
  if (full !== o.full) {
    o.full = full;
    o.flip = performance.now();
    if (o.held) feedback.tap();
  }
  // The word stays in the middle of what shows, then jumps to the row's edge once letting go will delete.
  o.say.style.transition = performance.now() - o.flip < 200 ? 'transform .18s' : 'none';
  o.say.style.transform = `translateX(${full ? x + 88 : Math.max(0, 44 + x / 2)}px)`;
}
function rowTo(o, x, v, done) {
  o.stop = springTo(
    o.x,
    x,
    v,
    q => rowAt(o, q),
    () => {
      o.stop = null;
      if (!x) {
        o.li.classList.remove('sw');
        o.bin.remove();
        o.li._o = null;
      }
      if (done) done();
    },
    22,
  );
}
function rowErase(o, v = 0) {
  opened = null;
  o.gone = true;
  feedback.warn();
  rowTo(o, -o.w - 20, v, async () => {
    if (await erase(o.id)) return;
    o.gone = false;
    rowTo(o, 0, 0);
  });
}
['tlist', 'hlist'].forEach(i =>
  swipes($(i), e => {
    const row = e.target.closest('.rw');
    if (!row || (e.target.closest('.rx') && row)) return;
    const li = row.parentElement;
    let o = li._o;
    if (o && o.gone) return;
    const was = o ? o.x : 0;
    if (o && o.stop) o.stop();
    return {
      move(dx) {
        if (!o) {
          const bin = document.createElement('button');
          bin.className = 'rx';
          bin.tabIndex = -1;
          bin.ariaHidden = 'true'; // the edit sheet has the same button for VoiceOver
          bin.innerHTML = '<span>Delete</span>';
          li.prepend(bin);
          li.classList.add('sw');
          o = li._o = { li, row, bin, say: bin.firstChild, id: row.dataset.id, x: 0, w: li.offsetWidth, full: false };
          bin.onclick = () => rowErase(o);
        }
        if (opened && opened !== o) shutRow();
        o.held = true;
        const x = was + dx;
        rowAt(o, x > 0 ? rubberBand(x, 40) : x);
      },
      end(dx, v) {
        o.held = false;
        if (o.full && v < 200) rowErase(o, v);
        else if (v < -300 || (o.x < -44 && v < 200)) {
          opened = o;
          rowTo(o, -88, v);
        } else {
          if (opened === o) opened = null;
          rowTo(o, 0, v);
        }
      },
      drop() {
        if (o && o.stop) rowTo(o, opened === o ? -88 : 0, 0);
      },
    };
  }),
);
// Like Mail: with a row open, the next touch anywhere else only closes it.
let eaten = 0;
addEventListener(
  'pointerdown',
  e => {
    if (opened && !e.target.closest('.rx')) {
      if (e.target.closest('.rw') !== opened.row) shutRow();
      eaten = performance.now() + 600;
    } else eaten = 0;
  },
  true,
);
addEventListener('scroll', () => opened && shutRow(), { passive: true });
document.addEventListener(
  'click',
  e => {
    if (performance.now() > eaten || !e.target.closest('.rw')) return;
    eaten = 0;
    shutRow();
    e.stopPropagation();
    e.preventDefault();
  },
  true,
);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-id],[data-new],[data-go]');
  if (!b) return;
  if (b.dataset.id) {
    const r = rows.find(x => x.id === b.dataset.id);
    if (r) openLog(r);
  } else if (b.dataset.go) go(b.dataset.go);
  else if (b.dataset.new) openLog(null, b.dataset.new);
  else $('plus').click();
});
