'use strict';
/* Einzige Stelle, die Daten liest und schreibt. Hier wird später die Synchronisierung angebunden. */
const STORE_KEY = 'study.v1';
const emptyState = () => ({
  courses: [], exams: [], events: [], logs: [], work: [], cards: [], recipes: [], files: [], sport: [],
  settings: { name: '', startTerm: 'S2026', targetEcts: 180, hoursPerDay: 4, restDays: [6], buffer: 2 },
});

function normalize(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of ['courses', 'exams', 'events', 'logs', 'work', 'cards', 'recipes', 'files', 'sport']) if (Array.isArray(raw[key])) base[key] = raw[key];
  Object.assign(base.settings, raw.settings || {});
  return base;
}

let state = (() => {
  try { return normalize(JSON.parse(localStorage.getItem(STORE_KEY))); }
  catch { return emptyState(); }
})();

const store = {
  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch { toast('Speichern fehlgeschlagen: Speicher voll oder blockiert'); }
    cloud.changed();
    render();
  },
  replace(raw) { state = normalize(raw); this.save(); },
  upsert(list, item) {
    if (!item.id) item.id = uid();
    const i = state[list].findIndex((x) => x.id === item.id);
    if (i < 0) state[list].push(item); else state[list][i] = item;
    this.save();
    return item;
  },
  remove(list, id) { state[list] = state[list].filter((x) => x.id !== id); this.save(); },
  removeCourse(id) {
    const examIds = state.exams.filter((e) => e.courseId === id).map((e) => e.id);
    state.courses = state.courses.filter((c) => c.id !== id);
    state.exams = state.exams.filter((e) => e.courseId !== id);
    state.cards = state.cards.filter((c) => c.courseId !== id);
    state.logs = state.logs.filter((l) => !examIds.includes(l.examId));
    files.removeCourse(id).catch(() => {});
    files.removeCourse(`card:${id}`).catch(() => {});
    this.save();
  },
  loadCurriculum() {
    const have = new Set(state.courses.map((c) => c.tpl).filter(Boolean));
    const added = MY_PLAN.filter(([key]) => !have.has(key)).map(([tpl, semester, name, ects, module, color, after, status, notes]) =>
      ({ id: `plan-${tpl}`, tpl, semester, name, ects, module, color, after: after || '', status: status || 'offen', grade: '', notes: notes || '' }));
    state.settings.startTerm = PLAN_START;
    state.courses.push(...added);
    this.save();
    return added.length;
  },
};
const course = (id) => state.courses.find((c) => c.id === id);

/* Dateien liegen in IndexedDB, weil localStorage dafür zu klein ist. */
const files = {
  db: null,
  open() {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('study-files', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'id' }).createIndex('courseId', 'courseId');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', mode);
      const req = fn(tx.objectStore('files'));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  },
  /* Das Verzeichnis steht in state.files (wird abgeglichen), der Inhalt je Gerät in IndexedDB */
  local(id) { return this.run('readonly', (s) => s.get(id)); },
  async get(id) {
    const here = await this.local(id);
    if (here) return here;
    const meta = state.files.find((f) => f.id === id);
    if (!meta || !cloud.on()) return null;
    const entry = { ...meta, blob: await cloud.download(meta) };
    await this.run('readwrite', (s) => s.put(entry));
    return entry;
  },
  async list(courseId) {
    const found = await Promise.all(state.files.filter((f) => f.courseId === courseId).map((f) => this.get(f.id).catch(() => null)));
    return found.filter(Boolean);
  },
  async put(entry) {
    await this.run('readwrite', (s) => s.put(entry));
    const { blob, ...meta } = entry;
    state.files = [...state.files.filter((f) => f.id !== meta.id), { ...meta, size: blob.size, type: blob.type, up: false }];
    store.save();
  },
  add(courseId, file) { return this.put({ id: uid(), courseId, name: file.name, added: today(), size: file.size, blob: file }); },
  async remove(id) {
    await this.run('readwrite', (s) => s.delete(id));
    if (!state.files.some((f) => f.id === id)) return;
    state.files = state.files.filter((f) => f.id !== id);
    store.save();
    await cloud.removeFile(id);
  },
  async removeCourse(courseId) { for (const f of state.files.filter((x) => x.courseId === courseId)) await this.remove(f.id); },
  clear() { return this.run('readwrite', (s) => s.clear()); },
  /* Einmalig: schon vorhandene Dateien ins Verzeichnis aufnehmen */
  async adopt() {
    if (localStorage.getItem('study.adopted')) return;
    const all = await this.run('readonly', (s) => s.getAll());
    const known = new Set(state.files.map((f) => f.id));
    for (const { blob, ...meta } of all) {
      if (!known.has(meta.id)) state.files.push({ name: 'Bild', added: today(), ...meta, size: blob.size, type: blob.type, up: false });
    }
    localStorage.setItem('study.adopted', '1');
    store.save();
  },
};
