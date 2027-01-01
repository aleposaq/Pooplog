const LOCAL = true,
  KEY = 'poop-log-v1';
const store = {
  read() {
    const v = localStorage.getItem(KEY);
    return v ? JSON.parse(v) : {};
  },
  tell() {
    this.ok(Object.entries(this.read()).map(([id, v]) => ({ ...v, id })));
  },
  put(f) {
    const m = this.read();
    f(m);
    localStorage.setItem(KEY, JSON.stringify(m));
    this.tell();
  },
  async open(ok, bad) {
    this.ok = ok;
    try {
      this.tell();
    } catch {
      return bad('This browser is blocking storage. Turn off Private Browsing.');
    }
    addEventListener('storage', e => {
      if (e.key === KEY) this.tell();
    });
  },
  async set(id, v) {
    id ??= Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    this.put(m => {
      m[id] = v;
    });
    return id;
  },
  async del(id) {
    this.put(m => {
      delete m[id];
    });
  },
};
