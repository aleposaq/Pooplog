/* The log lives in localStorage under KEY, in the same {id: entry} shape since the first version. IndexedDB holds a spare copy
   that repairs it. Every save has a revision number and a fingerprint, so the two can always tell how they relate:
   META  r  revision, h  fingerprint of the log at that revision, past  the last few of both: a spare found in it is simply older,
         x  ids deleted (1) or put back (0) since the spare was last written, out  something else has written the log,
         lost  the log was missing or damaged, and the spare has not been merged in yet.
   If the fingerprint does not match, an older version of the app wrote the log, and the log wins. */
const LOCAL = true,
  KEY = 'poop-log-v1',
  META = 'poop-log-meta',
  HURT = 'poop-log-damaged-',
  BIN = 'poop-log-bin',
  BINDAYS = 30;
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x),
  hasKey = Object.hasOwn;
const unjson = s => {
  try {
    const m = JSON.parse(s);
    return isObj(m) ? m : null;
  } catch {
    return null;
  }
};
const fingerprint = s => {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return s.length + '.' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
// Fields this version does not know, perhaps from a later one. They are carried along untouched.
const extras = v => Object.fromEntries(Object.entries(v).filter(([k]) => !['d', 't', 'k', 'f', 'n', 'id'].includes(k)));
// Whole entries that can still be read out of a cut-off or scrambled log
function salvage(raw) {
  const m = {};
  for (const [, id, v] of raw.matchAll(/"((?:[^"\\]|\\.)*)"\s*:\s*(\{(?:[^{}"]|"(?:[^"\\]|\\.)*")*\})/g)) {
    const o = unjson(v);
    if (good(o)) m[id] = o;
  }
  return m;
}
const timeLimit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, new Error('Too slow')))]);
// One short connection per job: iOS drops connections that sit idle while the app is in the background.
async function spareJob(job, ms = 4000) {
  let gone = false;
  const open = new Promise((ok, no) => {
    const q = indexedDB.open('poop-log', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => (gone ? q.result.close() : ok(q.result));
    q.onerror = q.onblocked = () => no(q.error || new Error('Blocked'));
  });
  try {
    const db = await timeLimit(open, ms);
    try {
      await timeLimit(
        new Promise((ok, no) => {
          const t = db.transaction('kv', 'readwrite', { durability: 'strict' });
          t.oncomplete = ok;
          t.onerror = t.onabort = () => no(t.error || new Error('Stopped'));
          job(t.objectStore('kv'), f => e => {
            try {
              f(e.target.result);
            } catch {
              t.abort();
            }
          });
        }),
        ms,
      );
    } finally {
      db.close();
    }
  } finally {
    gone = true;
  }
}
const store = {
  ok() {},
  safe: false, // is the spare up to date?
  ops: new Map(), // this window's changes since then, and those of the last moment
  done: -1, // the last revision the spare is known to have
  cut: {}, // deleted entries as they were, so Undo brings back everything

  meta() {
    const m = unjson(localStorage.getItem(META));
    return m && Number.isFinite(m.r) && Array.isArray(m.past)
      ? { ...m, x: isObj(m.x) ? m.x : {} }
      : { r: 0, h: '', past: [], x: {} };
  },
  note(m) {
    // If this fails the fingerprint is out of date, which reads as "the log wins". Safe either way.
    try {
      localStorage.setItem(META, JSON.stringify(m));
    } catch {}
  },
  read() {
    const s = localStorage.getItem(KEY);
    return s === null ? {} : unjson(s) || this.rescue(s);
  },
  // All or nothing: throws unless the text is really there, and puts the old text back if the write went wrong.
  write(s) {
    const old = localStorage.getItem(KEY);
    let err;
    try {
      localStorage.setItem(KEY, s);
    } catch (x) {
      err = x;
    }
    if (!err && localStorage.getItem(KEY) === s) return;
    if (localStorage.getItem(KEY) !== old)
      try {
        old === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, old);
      } catch {}
    throw err || new Error('Not saved');
  },
  save(m, meta) {
    const s = JSON.stringify(m),
      h = fingerprint(s);
    this.write(s);
    this.note({ ...meta, h, past: [...meta.past, meta.r + ':' + h].slice(-30) });
  },
  hurt() {
    return Object.keys(localStorage)
      .filter(k => k.startsWith(HURT))
      .map(k => localStorage.getItem(k));
  },
  // The log cannot be read. Keep the original text, go on with what can be read, and let the spare fill in the rest.
  rescue(s) {
    if (!this.hurt().includes(s)) localStorage.setItem(HURT + Date.now(), s);
    return this.patch(s);
  },
  patch(s) {
    const m = salvage(s),
      meta = this.meta();
    meta.lost ??= { r: meta.r, hurt: 1 };
    this.note(meta);
    this.write(JSON.stringify(m));
    this.ops.clear();
    return m;
  },
  tell() {
    const m = this.read();
    this.seen = localStorage.getItem(KEY);
    this.odd = Object.values(m).filter(v => !good(v)).length;
    this.ok(
      Object.entries(m)
        .filter(([, v]) => isObj(v))
        .map(([id, v]) => ({ ...v, id })),
    );
  },
  put(f) {
    const old = this.read(),
      m = { ...old },
      meta = this.meta(),
      s = localStorage.getItem(KEY);
    f(m);
    const ids = [...new Set([...Object.keys(old), ...Object.keys(m)])].filter(i => old[i] !== m[i]);
    if (!ids.length) return;
    if (s !== null && !meta.lost && meta.h !== fingerprint(s)) meta.out = 1;
    if (meta.r === this.done) meta.x = {};
    for (const i of ids) if (!(hasKey(old, i) && hasKey(m, i))) meta.x[i] = hasKey(m, i) ? 0 : 1;
    meta.r++;
    this.save(m, meta);
    ids.forEach(i => this.ops.set(i, { v: m[i], at: Date.now() }));
    this.tell();
    this.settle();
  },

  /* the spare */
  settle() {
    this.again = true;
    return (this.busy ??= (async () => {
      try {
        while (this.again) {
          this.again = false;
          await this.pair();
        }
        this.safe = true;
      } catch {
        this.safe = false; // tried again at the next save and whenever the app is opened
      }
      this.busy = null;
    })());
  },
  // One transaction, so two windows take turns
  async pair() {
    let sent = null;
    await spareJob((kv, then) => {
      kv.get('now').onsuccess = then(c => {
        const copy = c && Number.isFinite(c.r) && typeof c.text === 'string' ? unjson(c.text) : null;
        if (!copy) c = null;
        this.join(c, copy);
        const s = localStorage.getItem(KEY);
        const log = s && unjson(s);
        if (!log) return;
        const meta = this.meta();
        if (!c || c.r !== meta.r || c.h !== meta.h) {
          const gone = { ...Object.fromEntries((c?.gone || []).map(i => [i, 1])), ...meta.x };
          kv.put(
            {
              r: meta.r,
              h: meta.h,
              text: s,
              at: Date.now(),
              gone: Object.keys(gone)
                .filter(i => gone[i] && !hasKey(log, i))
                .slice(-2000),
            },
            'now',
          );
        }
        sent = meta.r;
      });
    });
    if (sent === null || this.meta().r !== sent) return;
    this.done = sent;
    for (const [i, o] of this.ops) if (!this.recent(o)) this.ops.delete(i);
  },
  recent: o => Date.now() - o.at < 500,
  // How does the log relate to the spare? Usually the spare is one of its own earlier revisions and there is nothing to do.
  join(c, copy) {
    const s = localStorage.getItem(KEY),
      p = s === null ? {} : unjson(s),
      h = s === null ? '' : fingerprint(s);
    let meta = this.meta();
    const lost = meta.lost;
    if (!p) return; // damaged a moment ago: the next read deals with it
    if (!lost && s !== null && (meta.out || meta.h !== h)) {
      const r = Math.max(meta.r, c ? c.r : 0) + 1;
      meta = { r, h, past: [r + ':' + h], x: meta.x };
      this.note(meta);
    }
    // A change made here a moment ago that is not in the log was overwritten by another window saving at the same instant
    const mine = [...this.ops].filter(([i, o]) => this.recent(o) && JSON.stringify(o.v) !== JSON.stringify(p[i])),
      older = !c || meta.past.includes(c.r + ':' + c.h) || (meta.past.length > 0 && c.r < parseInt(meta.past[0]));
    if (lost ? c : mine.length || !older) {
      // Newest last. Only a log that was lost or has missed writes takes anything from the spare.
      const ahead = lost ? c.r > lost.r : !older,
        m = !lost && older ? { ...p } : ahead ? { ...p, ...copy } : { ...copy, ...p };
      for (const [i, o] of ahead ? this.ops : lost ? [] : mine) o.v === undefined ? delete m[i] : (m[i] = o.v);
      // Deletions: a spare that is ahead knows best, and never lists as gone what it still has. Otherwise the log's own list wins.
      const was = Object.fromEntries((c?.gone || []).map(i => [i, 1])),
        gone = ahead ? was : { ...was, ...meta.x };
      for (const i in gone) if (gone[i] && !(ahead && hasKey(copy, i)) && this.ops.get(i)?.v === undefined) delete m[i];
      for (const i in { ...was, ...meta.x }) meta.x[i] = hasKey(m, i) ? 0 : 1;
      meta.r = Math.max(meta.r, c ? c.r : 0) + 1;
      if (lost) meta.past = [];
      delete meta.lost;
      if (s !== null || Object.keys(m).length)
        this.save(m, meta); // on failure both copies stay as they are
      else this.note(meta);
      if (lost && Object.keys(copy).length)
        pref.set('mended', JSON.stringify({ n: Object.keys(m).length, whole: c.r >= lost.r }));
    } else if (lost) {
      meta.r++;
      meta.h = h;
      meta.past = s === null ? [] : [meta.r + ':' + h];
      delete meta.lost;
      this.note(meta);
      if (lost.hurt) pref.set('mended', JSON.stringify({ n: Object.keys(p).length, whole: false }));
    }
    if (this.up) queueMicrotask(() => this.look());
  },

  async open(ok, bad) {
    this.ok = ok;
    let slow = false;
    try {
      const s = localStorage.getItem(KEY),
        meta = this.meta();
      if (s === null) {
        meta.lost ??= { r: meta.r };
        this.note(meta);
        slow = true;
      } else if (!unjson(s)) {
        try {
          this.rescue(s);
        } catch {
          // No room beside the damaged log: put its text in the spare before replacing it.
          await spareJob(kv => kv.put(s, 'damaged-' + Date.now()));
          this.patch(s);
        }
        slow = true;
      }
      if (slow) await Promise.race([this.settle(), wait(2500)]);
      this.read();
    } catch {
      return bad(
        'This browser is blocking storage, so nothing can be saved. Check that private browsing is off and cookies are allowed.',
      );
    }
    this.up = true;
    this.tell();
    addEventListener('storage', e => {
      if (e.key !== KEY && e.key !== null) return;
      this.look();
      this.settle();
    });
    if (!slow) this.settle();
  },
  // Something may have changed while this window was not looking
  look() {
    try {
      if (localStorage.getItem(KEY) !== this.seen) this.tell();
    } catch {}
  },
  // Resolves when the log has it, and normally the spare too, which the browser puts on disk at once. Rejects if the log does not.
  async set(id, v) {
    if (!good(v)) throw new Error('Not an entry');
    id ??= Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    this.put(m => {
      m[id] = { ...v, ...extras(isObj(m[id]) ? m[id] : this.cut[id] || {}) };
    });
    await this.soon();
    return id;
  },
  async del(id) {
    this.put(m => {
      if (isObj(m[id])) this.cut[id] = m[id];
      delete m[id];
    });
    await this.soon();
  },
  soon() {
    return Promise.race([this.settle(), wait(250)]);
  },

  /* delete everything, with a way back */
  bin() {
    const b = unjson(localStorage.getItem(BIN));
    if (!b || !unjson(b.text)) return null;
    if (Date.now() - b.at > BINDAYS * 864e5) {
      this.burn();
      return null;
    }
    return b;
  },
  empty() {
    const now = this.read();
    if (!Object.keys(now).length) return () => {};
    const was = localStorage.getItem(BIN),
      b = this.bin(),
      all = { ...(b ? unjson(b.text) : {}), ...now }; // what was deleted before stays recoverable too
    localStorage.setItem(
      BIN,
      JSON.stringify({ at: Date.now(), n: Object.keys(all).length, text: JSON.stringify(all) }),
    );
    this.put(m => {
      for (const i in m) delete m[i];
    });
    return () => {
      this.put(m => {
        for (const i in now) if (!hasKey(m, i)) m[i] = now[i];
      });
      b ? localStorage.setItem(BIN, was) : localStorage.removeItem(BIN);
    };
  },
  refill() {
    const b = this.bin();
    if (!b) return 0;
    const old = unjson(b.text);
    let n = 0;
    this.put(m => {
      for (const i in old)
        if (!hasKey(m, i)) {
          m[i] = old[i];
          n++;
        }
    });
    localStorage.removeItem(BIN);
    return n;
  },
  burn() {
    [BIN, ...Object.keys(localStorage).filter(k => k.startsWith(HURT))].forEach(k => localStorage.removeItem(k));
    spareJob(kv => {
      kv.getAllKeys().onsuccess = e =>
        e.target.result.filter(k => String(k).startsWith('damaged-')).forEach(k => kv.delete(k));
    }).catch(() => {});
  },
};
