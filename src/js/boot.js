const VERSION = '%VERSION%',
  BUILD = '%BUILD%';
function render() {
  if (!hold) ({ today: drawToday, hist: drawHist, ins: drawIns, wrap: drawWrap })[cur]();
  tint();
}
/* New versions download in the background and are put in place while the app is out of sight, or in the first moment of the next
   launch. Nobody is interrupted: with a sheet open or an entry being saved, it waits. Settings offers it in the meantime. */
const update = {
  ready: false, // a new build is downloaded and waiting
  behind: false, // the new build is in charge, and this page is the old one
  at: Date.now(),
  // An offer to undo or reopen is unfinished business too
  free: () => !hold && !busy && !document.querySelector('dialog[open]:not(.bye), #toast:not(.bye) button'),
  early: () => performance.now() < 1500 && !(navigator.userActivation?.hasBeenActive ?? true),
  found(w) {
    if (!navigator.serviceWorker.controller) return; // the very first install is not an update
    this.next = w;
    this.ready = true;
    this.maybe();
  },
  maybe() {
    if ((this.ready || this.behind) && this.free() && (document.hidden || this.early())) this.now();
  },
  now(asked) {
    this.asked = asked;
    if (this.behind) this.reload();
    else this.next.postMessage('go'); // answered by a message from the new build
  },
  reload() {
    // Once per build: if a reload does not bring the new one, leave it for the next launch
    try {
      if (sessionStorage.getItem('pl-from') === BUILD) return;
      sessionStorage.setItem('pl-from', BUILD);
    } catch {}
    location.reload();
  },
  async watch() {
    const sw = navigator.serviceWorker;
    sw.addEventListener('message', e => {
      if (!e.data || !e.data.build) return;
      if (e.data.build === BUILD) {
        // This page is already the new one: nothing left to restart for
        this.ready = this.behind = false;
        if ($('sets').open && shownSet === 'main') drawSets();
        return;
      }
      this.ready = this.behind = true;
      this.asked ? this.reload() : this.maybe();
    });
    const reg = (this.reg = await sw.register('sw.js', { updateViaCache: 'none' }));
    const follow = w => w && w.addEventListener('statechange', () => w.state === 'installed' && this.found(w));
    follow(reg.installing);
    reg.addEventListener('updatefound', () => follow(reg.installing));
    if (reg.waiting) this.found(reg.waiting);
  },
  check() {
    if (!this.reg || Date.now() - this.at < 9e5) return;
    this.at = Date.now();
    this.reg.update().catch(() => {});
  },
};
async function start() {
  theme();
  go(cur);
  let td = day(new Date()),
    left = Date.now();
  // Coming back, perhaps days later
  const back = () => {
    store.look();
    const now = day(new Date()),
      fresh = now !== td;
    td = now;
    if (fresh && !document.querySelector('dialog[open]')) {
      // Yesterday's place is not where you left off: open on Today, with History on this month
      const n = new Date();
      view = new Date(n.getFullYear(), n.getMonth(), 1);
      sel = '';
      go('today');
    } else render();
    if (ready) store.settle();
    update.check();
    left = Date.now();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      left = Date.now();
      update.maybe();
    } else back();
  });
  addEventListener('pageshow', e => e.persisted && back());
  // tick() in today.js keeps the clock honest while the app is open. Timers stop in the background, so a long gap between two of
  // these counts as coming back, in case the phone never said so.
  setInterval(() => {
    if (document.hidden) return;
    if (Date.now() - left > 36e5 && !document.querySelector('dialog[open]')) return back();
    left = Date.now();
    td = day(new Date());
  }, 6e4);
  await store.open(
    q => {
      rows = q.filter(good);
      if (
        !ready &&
        rows.length &&
        dd(
          rows.reduce((m, r) => (r.d < m ? r.d : m), '9999'),
          day(new Date()),
        ) < 8
      )
        span = 7; // a new log fills a week first
      ready = true;
      down = '';
      render();
    },
    t => {
      ready = false;
      down = t;
      render();
    },
  );
  firstRun();
  if (rows.length || HOME.app) navigator.storage?.persist?.().catch(() => {});
}
start();
if ('serviceWorker' in navigator) update.watch().catch(() => {});
