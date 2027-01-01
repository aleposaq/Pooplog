function cards() {
  let h = '';
  if (LOCAL) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent),
      app = navigator.standalone || matchMedia('(display-mode:standalone)').matches,
      lb = +pref.get('backup', 0);
    if (ios && !app)
      h = `<div class="cd"><h2>Add it to your Home Screen first</h2><p class="sub">In Safari, tap Share, then Add to Home Screen, and log from that icon. Safari keeps a separate log, so entries made here won’t show up there.</p></div>`;
    else if (rows.length >= 20 && Date.now() - lb > 30 * 864e5)
      h = `<div class="cd"><h2>Time for a backup</h2><p class="sub">Your ${rows.length} entries are only on this device. Save a copy somewhere safe.</p><button class="lk" style="padding:0" id="bk">Save a backup</button></div>`;
  }
  $('cards').innerHTML = h;
  if ($('bk')) $('bk').onclick = () => backup();
}
