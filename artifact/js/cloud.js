'use strict';
/* Speichern im Claude-Konto (Datenbank dieser Seite, privater Bereich je Person).
   Die Daten liegen in Paketen („buckets“), weil ein Dokument höchstens 256 KB haben darf.
   Zusammengeführt wird je Eintrag gegen den zuletzt gemeinsamen Stand, damit Handy und PC sich nichts überschreiben. */
const LISTS = ['courses', 'exams', 'events', 'logs', 'work', 'cards', 'files', 'sport', 'chats', 'recipes'];
const BUCKETS = { courses: 2, exams: 2, events: 24, logs: 6, work: 1, cards: 48, files: 6, sport: 2, chats: 8, recipes: 4 };
const BASE_KEY = 'study.base';

/* Dienste der Claude-Seite; null heißt: hier nicht verfügbar */
const service = (name) => Promise.resolve(window.claude?.use?.(name) ?? null).catch(() => null);

const plain = (v) => JSON.parse(JSON.stringify(v));
/* Gleicher Inhalt, auch wenn die Datenbank die Schlüssel anders sortiert zurückgibt */
const stable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const same = (a, b) => stable(a) === stable(b);

function mergeStates(base, local, remote) {
  const out = {};
  for (const list of LISTS) {
    const was = new Map((base?.[list] || []).map((x) => [x.id, x]));
    const mine = new Map((local[list] || []).map((x) => [x.id, x]));
    const theirs = new Map((remote[list] || []).map((x) => [x.id, x]));
    out[list] = [];
    // hiesige Reihenfolge zuerst, damit sich auf dem Bildschirm nichts umsortiert
    for (const id of new Set([...mine.keys(), ...theirs.keys()])) {
      const b = was.get(id);
      const m = mine.get(id);
      const t = theirs.get(id);
      let pick;
      if (m && t) pick = !b || same(m, b) ? t : m;
      else if (m) pick = b && same(m, b) ? undefined : m; // dort gelöscht
      else pick = b && same(t, b) ? undefined : t; // hier gelöscht
      if (pick) out[list].push(pick);
    }
  }
  out.settings = {};
  for (const k of new Set([...Object.keys(local.settings || {}), ...Object.keys(remote.settings || {})])) {
    const b = base?.settings?.[k];
    const m = local.settings?.[k];
    const t = remote.settings?.[k];
    const pick = t === undefined ? m : m === undefined ? t : base && !same(m, b) ? m : t;
    if (pick !== undefined) out.settings[k] = pick;
  }
  return out;
}

const bucketOf = (list, id) => {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${list}-${h % BUCKETS[list]}`;
};
function toBuckets(data) {
  const out = new Map([['settings', { settings: data.settings }]]);
  for (const list of LISTS) {
    for (const x of data[list] || []) {
      const key = bucketOf(list, x.id);
      if (!out.has(key)) out.set(key, { items: [] });
      out.get(key).items.push(x);
    }
  }
  for (const [key, b] of out) if (b.items) out.set(key, { items: b.items.sort((x, y) => (String(x.id) < String(y.id) ? -1 : 1)) });
  return out;
}

const cloud = {
  note: 'Verbinde …',
  get status() { return this.note; },
  /* Probleme beim Speichern stehen sichtbar oben, alles andere nur in den Einstellungen */
  set status(text) {
    this.note = text;
    const el = $('#netz');
    el.textContent = text;
    el.hidden = !/nicht|Keine|voll|nur auf/.test(text);
  },
  ready: false, // erster bestätigter Stand vom Server ist da
  offline: false, // hier gibt es keinen Speicher im Konto
  slow: false,
  busy: false,
  again: false,
  timer: 0,
  col: null,
  remote: new Map(), // Paket -> { rev, items | settings }
  base: undefined,
  on() { return true; },

  async start() {
    this.base = (() => { try { return JSON.parse(localStorage.getItem(BASE_KEY)); } catch { return null; } })();
    const slow = setTimeout(() => { this.slow = true; this.status = 'Keine Verbindung zum Speicher, Änderungen bleiben vorerst auf diesem Gerät'; calmRender(); }, 10000);
    const [db, user] = await Promise.all([service('db'), service('user')]);
    const id = await user?.id?.().catch(() => null);
    if (!db || !id) {
      clearTimeout(slow);
      this.offline = true;
      this.status = 'Speichert nur auf diesem Gerät';
      return calmRender();
    }
    if (this.base && this.base.user !== id) this.base = null;
    this.user = id;
    this.col = db.collection(`data/users/${id}`);
    this.col.onSnapshot((snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return; // nur bestätigte Stände zählen
      clearTimeout(slow);
      this.slow = false;
      snap.docs.forEach((d) => this.absorb(d));
      this.ready = true;
      this.sync();
    }, () => { clearTimeout(slow); this.ready = false; this.offline = true; this.status = 'Speicher nicht erreichbar, bitte Seite neu laden'; calmRender(); });
  },
  /* Ältere Fassungen eines Pakets werden nie übernommen */
  absorb(d) {
    const data = d.exists ? d.data() : null;
    if (!data || (this.remote.get(d.id)?.rev || 0) > (data.rev || 0)) return false;
    if (same(this.remote.get(d.id), data)) return false;
    this.remote.set(d.id, plain(data));
    return true;
  },
  remoteState() {
    const out = { settings: this.remote.get('settings')?.settings || {} };
    for (const list of LISTS) out[list] = [];
    for (const [key, b] of this.remote) if (b.items) out[key.split('-')[0]]?.push(...b.items);
    return plain(out);
  },

  changed() {
    clearTimeout(this.timer);
    if (this.offline) return;
    this.status = 'Speichert …';
    this.timer = setTimeout(() => this.sync(), 1200);
  },
  async sync() {
    if (!this.ready) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    let failed = false;
    try {
      await files.pushOpen();
      await this.syncState();
      this.status = `Gespeichert um ${new Date().toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}`;
    } catch (e) {
      failed = true;
      this.status = e?.code === 'quota_exceeded' ? 'Speicher ist voll' : 'Speichern hat nicht geklappt, wird wiederholt';
      console.warn('Abgleich:', e?.code || '', e?.message || e);
    }
    this.busy = false;
    if (failed) { clearTimeout(this.timer); this.timer = setTimeout(() => this.sync(), 30000); }
    else if (this.again) { this.again = false; this.changed(); }
  },

  async syncState(tries = 4) {
    let base = this.base?.data || null;
    // Leerer Stand ohne „Alles löschen“ (z. B. neuer Browser) darf im Konto nichts löschen
    if (!state.courses.length && !state.cards.length && !keep.get('study.wiped')) base = null;
    const snapshot = plain(state);
    const merged = plain(normalize(mergeStates(base, snapshot, this.remoteState())));

    const seen = new Map(this.remote); // Grundlage dieser Zusammenführung
    const target = toBuckets(merged);
    for (const key of this.remote.keys()) if (!target.has(key)) target.set(key, { items: [] });
    const open = [...target].filter(([key, b]) => {
      const { rev, ...old } = this.remote.get(key) || {};
      return !same(old, b);
    });
    // Kurz vorher frisch nachsehen: Ein anderes Gerät könnte dieselben Pakete geändert haben
    let stale = false;
    await inTurns(open, 5, async ([key]) => {
      const d = await this.col.doc(key).get();
      if (d.metadata.fromCache) throw new Error('offline');
      this.absorb(d);
      if (this.remote.get(key) !== seen.get(key)) stale = true;
    });
    if (stale) {
      if (tries > 1) return this.syncState(tries - 1);
      throw new Error('gleichzeitig geändert');
    }
    await inTurns(open, 4, async ([key, b]) => {
      const doc = plain({ ...b, rev: (this.remote.get(key)?.rev || 0) + 1 });
      await this.col.doc(key).set(doc);
      this.remote.set(key, doc);
    });

    this.base = { user: this.user, data: plain(merged) }; // eigene Kopie, sonst ändert jede Eingabe die Vergleichsbasis mit
    keep.del('study.wiped');
    // Währenddessen hier Geändertes bleibt erhalten
    const next = same(state, snapshot) ? merged : normalize(mergeStates(snapshot, state, merged));
    const news = !same(next, state);
    if (news) state = next;
    this.saveLocal();
    if (news || !this.painted) { this.painted = true; calmRender(); }
  },
  /* Beide Stände nur gemeinsam ablegen; passt es nicht, lieber gar keinen gemeinsamen Stand merken */
  saveLocal() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      if (this.base) localStorage.setItem(BASE_KEY, JSON.stringify(this.base));
    } catch { try { localStorage.removeItem(BASE_KEY); localStorage.removeItem(STORE_KEY); } catch { /* nur Zwischenspeicher */ } }
  },
};

/* Kleinigkeiten nur für dieses Gerät */
const keep = {
  mem: {},
  get(k) { try { return localStorage.getItem(k) ?? this.mem[k]; } catch { return this.mem[k]; } },
  set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, v); } catch { /* bleibt im Arbeitsspeicher */ } },
  del(k) { delete this.mem[k]; try { localStorage.removeItem(k); } catch { /* egal */ } },
};

/* Mehrere Aufgaben, höchstens n gleichzeitig */
async function inTurns(list, n, fn) {
  const queue = [...list];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => { while (queue.length) await fn(queue.shift()); }));
}

/* Neu zeichnen, aber nie mitten im Tippen, Lernen oder in einem Formular */
const isBusy = () => study.s || $('dialog[open]') || $('.reader') || document.activeElement?.matches?.('main input, main textarea, main select');
function calmRender() {
  clearTimeout(calmRender.timer);
  if (isBusy()) { calmRender.timer = setTimeout(calmRender, 1500); return; }
  render();
}

document.addEventListener('visibilitychange', () => { if (cloud.ready) { clearTimeout(cloud.timer); cloud.sync(); } });
window.addEventListener('online', () => cloud.sync());

store.save = function () {
  cloud.saveLocal();
  cloud.changed();
  render();
};
