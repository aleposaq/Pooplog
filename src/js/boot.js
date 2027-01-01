function render() {
  if (!hold) ({ today: drawToday, hist: drawHist, ins: drawIns, wrap: drawWrap })[cur]();
}
async function start(s) {
  theme();
  if (s && s.cur) cur = s.cur;
  go(cur);
  let td = day(new Date());
  setInterval(() => {
    if (document.hidden) return;
    if (cur === 'today' || td !== day(new Date())) render();
    td = day(new Date());
  }, 6e4);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && cur === 'today') render();
  });
  await store.open(
    q => {
      rows = q.filter(good);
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
}
start({});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
