/* log */
$('kinds').innerHTML = K.map(
  (k, i) => `<button type="button" class="kind" id="k${i + 1}" data-k="${i + 1}">${icon(i)}<span>${k}</span></button>`,
).join('');
function form() {
  press($('kinds'), 'k', S.kind);
  press($('when'), 'v', S.when);
  press($('feel'), 'f', S.feel);
  $('pick').hidden = S.when !== 'pick';
  $('when').hidden = !!S.edit;
  $('lt').textContent = S.edit ? 'Edit entry' : 'Log a poop';
  $('save').textContent = S.edit ? 'Save changes' : 'Log it';
  $('save').disabled = busy;
  $('del').hidden = !S.edit;
}
function openLog(r, d) {
  if (!ready) return toast(down || 'Your log is still loading.');
  const n = new Date();
  Object.assign(S, { kind: r ? r.k : 0, feel: (r && r.f) || '', edit: r ? r.id : null, when: r || d ? 'pick' : '0' });
  $('nt').value = (r && r.n) || '';
  $('dt').max = day(n);
  $('dt').value = r ? r.d : d || day(n);
  $('tm').value = r ? r.t : d && d !== day(n) ? '12:00' : clock(n);
  $('err').textContent = '';
  form();
  openSheet($('log'));
}
$('plus').onclick = () => openLog();
$('kinds').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    S.kind = +b.dataset.k;
    $('err').textContent = '';
    form();
  }
};
$('when').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    S.when = b.dataset.v;
    form();
  }
};
$('feel').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    S.feel = S.feel === b.dataset.f ? '' : b.dataset.f;
    form();
  }
};
$('form').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const bad = t => {
    $('err').textContent = t;
  };
  if (!S.kind) {
    $('kinds').scrollIntoView({ block: 'center' });
    return bad('Pick a consistency first.');
  }
  const n = new Date(),
    at = S.when === 'pick' ? null : new Date(n - S.when * 6e4),
    d = at ? day(at) : $('dt').value,
    t = at ? clock(at) : $('tm').value;
  if (!d || !t) return bad('Add a date and a time.');
  if (D(d, t) > n) return bad('That time hasn’t happened yet.');
  busy = true;
  form();
  const was = S.edit,
    k = S.kind;
  try {
    hold = !was;
    const id = await store.set(was, tidy({ d, t, k, f: S.feel, n: $('nt').value }));
    await shut($('log'));
    if (!was && pref.get('flush', '1') === '1') await flush(k);
    hold = false;
    fresh = id;
    render();
    fresh = '';
    if (!was && cur === 'today') once($('today'), 'pop');
    const y = String(n.getFullYear()),
      c = rows.filter(r => r.d.startsWith(y)).length,
      big = !was && d.startsWith(y) && BIG.includes(c);
    if (big) confetti(document.body);
    toast(
      was
        ? 'Changes saved.'
        : big
          ? c === 1
            ? `First one of ${y}. And so it begins.`
            : `That’s number ${c} of ${y}!`
          : YAY[c % YAY.length],
    );
  } catch (x) {
    hold = false;
    render();
    bad('That didn’t save. Your storage may be full or offline.');
  }
  busy = false;
  form();
};
$('del').onclick = async () => {
  const r = rows.find(x => x.id === S.edit);
  if (!r) return;
  try {
    await store.del(r.id);
    await shut($('log'));
    toast('Entry deleted.', () => store.set(r.id, tidy(r)).then(() => toast('Entry restored.'), oops));
  } catch {
    oops();
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-id],[data-new],[data-go]');
  if (!b) return;
  if (b.dataset.id) {
    const r = rows.find(x => x.id === b.dataset.id);
    if (r) openLog(r);
  } else if (b.dataset.go) go(b.dataset.go);
  else openLog(null, b.dataset.new);
});
