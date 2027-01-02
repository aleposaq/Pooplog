/* settings */
const ents = n => (n === 1 ? '1 entry' : `${n.toLocaleString()} entries`),
  shortDate = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/* look */
function theme() {
  const t = pref.get('theme', 'system'),
    r = document.documentElement;
  t === 'system' ? r.removeAttribute('data-theme') : (r.dataset.theme = t);
  tint();
}
// The bar behind the clock takes the colour of whatever it touches: the pink tile on Today, the page elsewhere, darker behind a sheet.
const wallUp = () => {
  const h = document.querySelector('.tab:not([hidden]) > :is(.hero, .w-hero)');
  return !!h && h.getBoundingClientRect().bottom > 0;
};
function tint() {
  if ($('wrap').open) return; // Wrapped paints it to match each card
  const hi = $('hi')?.open,
    tile = hi || $('flush') || wallUp();
  let c = (
    getComputedStyle(tile ? document.querySelector('.hero') : document.body).backgroundColor.match(/[\d.]+/g) || []
  )
    .slice(0, 3)
    .map(Number);
  if (c.length < 3) return;
  if (!hi && !$('flush') && document.querySelector('.sheet[open]:not(.bye), #quick.on'))
    c = c.map((v, i) => (v + [26, 11, 17][i]) / 2);
  const hex = '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  document.querySelectorAll('meta[name=theme-color]').forEach(m => m.content !== hex && (m.content = hex));
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', tint);
new MutationObserver(tint).observe(document.documentElement, { attributeFilter: ['class'] });
new MutationObserver(tint).observe($('quick'), { attributeFilter: ['class'] });
new MutationObserver(tint).observe(document.body, { childList: true }); // the flush comes and goes here
let wasUp = true;
addEventListener('scroll', () => wallUp() !== wasUp && ((wasUp = !wasUp), tint()), { passive: true });

/* files out */
async function give(name, text, type) {
  const f = new File([text], name, { type });
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches)
    try {
      await navigator.share({ files: [f] });
      return true;
    } catch (x) {
      if (x.name === 'AbortError') return false; // closed without choosing
    }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    return true;
  } catch {
    return false;
  }
}
// Everything as it is stored, including entries this version cannot show
async function backup() {
  const now = new Date(),
    hurt = store.hurt(),
    n = rows.length,
    o = { app: 'poop-log', format: 2, saved: now.toISOString(), entries: store.read() };
  if (hurt.length) o.damaged = hurt;
  if (!(await give(`poop-log-${day(now)}.json`, JSON.stringify(o), 'application/json'))) return false;
  pref.set('backup', Date.now());
  pref.set('backup-n', n);
  render();
  if (!document.querySelector('dialog[open]')) toast('Backup saved.');
  return true;
}
// A spreadsheet runs a cell that starts with one of these as a formula. A leading apostrophe makes it text.
const cell = s =>
  `"${String(s)
    .replace(/^(?=\s*[=+\-@\t\r\n|%＝＋－＠])/, "'")
    .replace(/"/g, '""')}"`;
const sheetFile = () =>
  '\ufeff' +
  [
    'Date,Time,Consistency,Group,Feeling,Note',
    ...sorted().map(r => [r.d, r.t, K[r.k - 1], GN[gi(r.k)], FEEL[r.f] || '', r.n || ''].map(cell).join(',')),
  ].join('\r\n');

/* files in */
const realTime = v => {
  const x = D(v.d, v.t);
  return day(x) === v.d && clock(x).slice(3) === v.t.slice(3) && v.t < '24:00' && Number.isInteger(+v.k);
};
// Reads a backup in either format: {app, format, saved, entries} or the older plain {id: entry}. Throws a sentence for the person.
function unpack(text) {
  const not = 'That file isn’t a Poop log backup. Look for one named poop-log and a date.';
  const o = unjson(text);
  if (!o) throw /^\s*\{[\s\S]*"k"/.test(text) ? 'That backup is cut off or damaged. Try an older one.' : not;
  if (o.app === 'poop-log' && o.format > 2)
    throw 'That backup comes from a newer version of Poop log. Close this app, open it again to update, then try again.';
  const full = isObj(o.entries) && !good(o.entries),
    all = Object.entries(full ? o.entries : o),
    list = all
      .filter(([i, v]) => /^[\w-]{1,64}$/.test(i) && i !== '__proto__' && isObj(v) && good(v) && realTime(v))
      .map(([i, v]) => [i, { ...tidy({ ...v, f: hasKey(FEEL, v.f) ? v.f : '' }), ...extras(v) }]);
  if (!list.length) throw full && !all.length ? 'That backup is empty.' : not;
  const at = new Date(full ? o.saved : NaN);
  return { list, odd: all.length - list.length, at: isNaN(at) ? null : at };
}
// What a restore would do. Entries on the phone always win, and the same entry under another id counts as already here.
function planRestore(list) {
  const now = store.read(),
    sig = v => JSON.stringify([v.d, v.t, +v.k, v.f || '', v.n || '']),
    ids = new Set(list.map(x => x[0])),
    twins = new Map(),
    p = { add: [], same: 0, kept: 0 };
  for (const [i, v] of Object.entries(now)) if (good(v) && !ids.has(i)) twins.set(sig(v), (twins.get(sig(v)) || 0) + 1);
  for (const [i, v] of list) {
    const s = sig(v),
      n = twins.get(s);
    if (hasKey(now, i) && good(now[i])) sig(now[i]) === s ? p.same++ : p.kept++;
    else if (n) twins.set(s, n - 1), p.same++;
    else p.add.push([i, v]);
  }
  return p;
}
$('file').onchange = async () => {
  const f = $('file').files[0];
  if (!f) return;
  let v;
  try {
    if (f.size > 2e7) throw 'That file is too big to be a Poop log backup.';
    v = unpack(await f.text());
  } catch (x) {
    v = { err: typeof x === 'string' ? x : 'That file couldn’t be opened. Try again.' };
    feedback.warn();
  }
  $('file').value = '';
  drawSets('restore', v);
  if (!$('sets').open || sheetOf($('sets')).to) openSheet($('sets')); // also catches one that is on its way out
  $('st').focus();
};

/* the sheet */
const switchRow = (id, on, name, sub = '') =>
  `<label class="opt"><span>${name}${sub && `<small>${sub}</small>`}</span><input type="checkbox" switch role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
const setRow = (act, name, end = '', id = '') =>
  `<button class="opt" data-do="${act}" ${id && `id="${id}"`}><span>${name}</span>${end && `<em>${end}</em>`}</button>`;
let shownSet = 'main',
  parcel = null;
const setViews = {
  main() {
    const last = +pref.get('backup', 0),
      bin = ready && store.bin(),
      left = bin && Math.max(1, BINDAYS - Math.floor((Date.now() - bin.at) / 864e5));
    return [
      'Settings',
      `<h3>Appearance</h3><div class="seg" id="th" role="group" aria-label="Appearance"><button data-h="system">Automatic</button><button data-h="light">Light</button><button data-h="dark">Dark</button></div>
<h3>Logging</h3><div class="set">${switchRow('fl', pref.get('flush', '1') === '1', 'Flush after each entry')}${switchRow('snd', pref.get('sound', '0') === '1', 'Sounds', 'A small plop when you log')}</div>
<h3>Your data</h3><div class="set">${setRow('save', 'Save a backup', last ? shortDate(last) : 'None yet', 's1')}${setRow('pick', 'Restore a backup', '', 's2')}${rows.length ? setRow('csv', 'Export for a spreadsheet', '', 's3') : ''}</div>
<p class="note">${rows.length ? `${ents(rows.length)}, kept only on this ${HOME.device}.` : `Entries are kept only on this ${HOME.device}.`} ${HOME.ios && !HOME.app ? 'Clearing this browser’s data deletes them' : 'Deleting the app deletes them'}, so save a backup somewhere else now and then.${store.odd ? ` ${ents(store.odd)} can’t be shown by this version. ${store.odd === 1 ? 'It is' : 'They are'} safe, and included in backups.` : ''}</p>
${bin ? `<h3>Recently deleted</h3><div class="set">${setRow('refill', `Bring back ${ents(bin.n)}`, many(left, 'day') + ' left')}${setRow('burn', '<span class="red">Erase for good</span>')}</div>` : ''}
${rows.length || store.odd ? `<div class="set apart">${setRow('wipe', '<span class="red">Delete all entries</span>', '', 's4')}</div>` : ''}
<h3>About</h3><div class="set">${update.ready ? setRow('update', 'An update is ready', 'Restart') : ''}${HOME.ios && !HOME.app ? setRow('home', 'Add to your Home Screen') : ''}<div class="opt"><span>Version</span><em>${VERSION} <small>(${BUILD})</small></em></div></div>
<p class="note">No account, no tracking, no ads. And it’s a log, not a doctor: if something worries you, ask a real one.</p>`,
    ];
  },
  restore(v) {
    if (v.err)
      return [
        'Restore a backup',
        `<div class="say"><p role="alert">${v.err}</p></div><button class="cta" data-do="pick">Choose another file</button>`,
      ];
    const p = planRestore(v.list),
      n = p.add.length,
      ds = v.list.map(x => x[1].d).sort(),
      o = { month: 'short', year: 'numeric' },
      [a, b] = [nice(ds[0], o), nice(ds.at(-1), o)],
      notes = [
        p.kept &&
          `${ents(p.kept)} ${p.kept === 1 ? 'has' : 'have'} changed here since, and ${p.kept === 1 ? 'stays as it is' : 'stay as they are'}.`,
        v.odd && `${ents(v.odd)} in the file can’t be read and will be left out.`,
      ].filter(Boolean);
    return [
      n ? 'Restore this backup?' : 'Nothing to restore',
      `<div class="say"><p>${v.at ? `Saved ${shortDate(v.at)}. ` : ''}${ents(v.list.length)}, ${a === b ? a : `${a} to ${b}`}.</p>
<div class="two"><div><b class="num">${n.toLocaleString()}</b>new</div><div><b class="num">${(p.same + p.kept).toLocaleString()}</b>already here</div></div>
<p>${n ? 'New entries are added to your log. Nothing is replaced or removed.' : 'Every entry in this backup is already in your log.'}</p>${notes.length ? `<p class="sub">${notes.join(' ')}</p>` : ''}</div>
${n ? `<button class="cta" data-do="restore" id="rgo">Add ${ents(n)}</button>` : ''}`,
      n > 0,
    ];
  },
  wipe() {
    const last = +pref.get('backup', 0);
    return [
      'Delete everything?',
      `<div class="say"><p>This takes ${rows.length + store.odd === 1 ? 'your only entry' : `all ${ents(rows.length + store.odd)}`} out of your log, and your stats and Wrapped with them.</p><p>You can bring them back from Settings for ${BINDAYS} days. After that they’re gone.</p></div>
<button class="cta" data-do="main">Keep my log</button>${setRow('save', 'Save a backup first', last ? shortDate(last) : 'None yet')}
<button class="alt red" data-do="empty" id="s5">Delete ${ents(rows.length + store.odd)}</button>`,
      true,
    ];
  },
};
function drawSets(view = 'main', v = parcel) {
  const same = shownSet === view,
    b = $('setb');
  shownSet = view;
  parcel = v;
  const [title, html, ask] = setViews[view](v);
  $('st').textContent = title;
  $('sets').querySelector('[data-x]').textContent = ask ? 'Cancel' : 'Done';
  b.innerHTML = html;
  b.dataset.view = view;
  if ($('th')) press($('th'), 'h', pref.get('theme', 'system'));
  if (!same) {
    $('sets').scrollTop = 0;
    if ($('sets').open) once(b, 'turn', 260);
  }
}
const setActs = {
  main() {
    drawSets();
    $('st').focus();
  },
  async save(b) {
    b.disabled = true;
    const ok = await backup().catch(() => false);
    drawSets(shownSet);
    if (ok) $('setb').querySelector('[data-do=save] em').textContent = 'Saved';
    $('setb').querySelector('[data-do=save]').focus({ preventScroll: true });
  },
  pick: () => $('file').click(),
  csv: () => give(`poop-log-${day(new Date())}.csv`, sheetFile(), 'text/csv'),
  wipe() {
    drawSets('wipe');
    $('st').focus();
  },
  async restore() {
    const add = planRestore(parcel.list).add;
    store.put(m => add.forEach(([i, v]) => (m[i] = v)));
    await shut($('sets'));
    await bye();
    feedback.done();
    toast(`${ents(add.length)} restored.`, () => {
      const ids = new Map(add);
      store.put(m => {
        for (const i in m) if (m[i] && ids.has(i) && JSON.stringify(m[i]) === JSON.stringify(ids.get(i))) delete m[i];
      });
    });
  },
  async empty(b) {
    if (b.disabled) return;
    b.disabled = true;
    const n = rows.length + store.odd,
      undo = store.empty();
    await shut($('sets'));
    feedback.warn();
    toast(`${ents(n)} deleted.`, undo, 'Undo', 1e4);
  },
  async refill() {
    const n = store.refill();
    await shut($('sets'));
    feedback.done();
    toast(`${ents(n)} back in your log.`);
  },
  burn(b) {
    if (!b.dataset.sure) {
      b.dataset.sure = 1;
      b.firstChild.innerHTML = '<span class="red">Tap again to erase. There’s no undo.</span>';
      return;
    }
    store.burn();
    drawSets();
    $('st').focus();
  },
  update(b) {
    b.disabled = true;
    update.now(true);
  },
  async home() {
    await shut($('sets'));
    hello(rows.length ? 'move' : 'add');
  },
};
$('setb').onclick = async e => {
  const h = e.target.closest('[data-h]'),
    b = e.target.closest('[data-do]');
  if (h) {
    pref.set('theme', h.dataset.h);
    feedback.tap();
    theme();
    press($('th'), 'h', h.dataset.h);
  }
  if (b)
    try {
      await setActs[b.dataset.do](b);
    } catch {
      // Nothing was changed: the store either saves everything or nothing
      let p = $('setb').querySelector('.oops');
      if (!p) $('setb').append((p = Object.assign(document.createElement('p'), { className: 'note oops' })));
      p.setAttribute('role', 'alert');
      p.textContent = `That didn’t save, and nothing was changed. Try again, or free up some space on this ${HOME.device}.`;
      p.scrollIntoView({ block: 'nearest' });
      feedback.warn();
    }
};
$('setb').onchange = e => {
  if (e.target.id === 'fl') pref.set('flush', e.target.checked ? '1' : '0');
  if (e.target.id === 'snd') {
    pref.set('sound', e.target.checked ? '1' : '0');
    if (e.target.checked) feedback.done();
  }
};
if (!('switch' in HTMLInputElement.prototype)) $('sets').classList.add('plain');
$('gear').onclick = () => {
  drawSets('main', null);
  openSheet($('sets'));
};
