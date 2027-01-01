/* settings */
function theme() {
  const t = pref.get('theme', 'system');
  if (!LOCAL) return;
  t === 'system'
    ? document.documentElement.removeAttribute('data-theme')
    : (document.documentElement.dataset.theme = t);
}
async function give(name, text, type) {
  const f = new File([text], name, { type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches)
      await navigator.share({ files: [f] });
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    }
    return true;
  } catch (x) {
    if (x.name !== 'AbortError') toast('The file could not be saved.');
    return false;
  }
}
async function backup() {
  if (
    await give(
      `poop-log-${day(new Date())}.json`,
      JSON.stringify(Object.fromEntries(rows.map(r => [r.id, tidy(r)]))),
      'application/json',
    )
  ) {
    pref.set('backup', Date.now());
    render();
    drawSets();
  }
}
const cell = s =>
  `"${String(s)
    .replace(/^[=+\-@]/, "'$&")
    .replace(/"/g, '""')}"`;
function drawSets() {
  const on = pref.get('flush', '1') === '1',
    lb = +pref.get('backup', 0),
    th = pref.get('theme', 'system');
  $('setb').innerHTML =
    (LOCAL
      ? `<h3>Appearance</h3><div class="seg" id="th" style="margin:0"><button data-h="system">Automatic</button><button data-h="light">Light</button><button data-h="dark">Dark</button></div>`
      : '') +
    `<h3>Logging</h3><div class="set"><button class="sw" role="switch" aria-checked="${on}" id="fl">Flush after each entry</button></div>` +
    (LOCAL
      ? `<h3>Your data</h3><div class="set"><button id="s1" class="chev">Save a backup</button><button id="s2" class="chev">Restore a backup</button><button id="s3" class="chev">Export for a spreadsheet</button></div><p class="note" style="margin-top:8px">${many(rows.length, 'entry').replace('entrys', 'entries')} on this device only. ${lb ? 'Last backup ' + new Date(lb).toLocaleDateString() + '.' : 'No backup yet.'} Deleting the app icon deletes the log.</p><input type="file" id="file" accept=".json,application/json" hidden><div class="set" style="margin-top:14px"><button id="s4" style="color:var(--red)">Delete all entries</button></div>`
      : '');
  $('fl').onclick = () => {
    pref.set('flush', on ? '0' : '1');
    drawSets();
    $('fl').focus();
  };
  if (!LOCAL) return;
  press($('th'), 'h', th);
  $('th').onclick = e => {
    const b = e.target.closest('button');
    if (b) {
      pref.set('theme', b.dataset.h);
      theme();
      drawSets();
    }
  };
  $('s1').onclick = backup;
  $('s2').onclick = () => $('file').click();
  $('s3').onclick = () =>
    give(
      `poop-log-${day(new Date())}.csv`,
      [
        'Date,Time,Consistency,Group,Feeling,Note',
        ...sorted().map(r => [r.d, r.t, K[r.k - 1], GN[gi(r.k)], FEEL[r.f] || '', r.n || ''].map(cell).join(',')),
      ].join('\r\n'),
      'text/csv',
    );
  $('file').onchange = async () => {
    const f = $('file').files[0];
    if (!f) return;
    try {
      const o = Object.entries(JSON.parse(await f.text())).filter(([i, v]) => /^[a-z0-9]+$/i.test(i) && good(v));
      if (!o.length) throw 0;
      store.put(m => o.forEach(([i, v]) => (m[i] = tidy(v))));
      await shut($('sets'));
      toast(`${o.length} ${o.length === 1 ? 'entry' : 'entries'} restored.`);
    } catch {
      $('s2').textContent = 'That isn’t a poop log backup';
    }
  };
  let sure = false;
  $('s4').onclick = async () => {
    if (!rows.length) return;
    if (!sure) {
      sure = true;
      $('s4').textContent = `Tap again to delete all ${rows.length}`;
      return;
    }
    const keep = rows;
    store.put(m => {
      for (const i in m) delete m[i];
    });
    await shut($('sets'));
    toast('All entries deleted.', () => store.put(m => keep.forEach(r => (m[r.id] = tidy(r)))));
  };
}
$('gear').onclick = () => {
  drawSets();
  openSheet($('sets'));
};
