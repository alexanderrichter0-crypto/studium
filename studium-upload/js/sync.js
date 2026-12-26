'use strict';
/* Login und Abgleich mit Supabase.
   Zusammengeführt wird je Eintrag gegen den zuletzt gemeinsamen Stand: Wer etwas geändert hat, gewinnt;
   haben beide Geräte denselben Eintrag geändert, gewinnt das Gerät, das gerade abgleicht. */
const LISTS = ['courses', 'exams', 'events', 'logs', 'work', 'cards', 'files', 'sport'];
const SESSION_KEY = 'study.session';
const BASE_KEY = 'study.base';

const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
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
    for (const id of new Set([...theirs.keys(), ...mine.keys()])) {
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
  const keys = new Set([...Object.keys(local.settings || {}), ...Object.keys(remote.settings || {})]);
  for (const k of keys) {
    const b = base?.settings?.[k];
    const m = local.settings?.[k];
    const t = remote.settings?.[k];
    const pick = t === undefined ? m : m === undefined ? t : base && !same(m, b) ? m : t;
    if (pick !== undefined) out.settings[k] = pick;
  }
  return out;
}

const cloud = {
  session: readJson(SESSION_KEY),
  status: '',
  busy: false,
  again: false,
  timer: 0,
  on() { return !!this.session; },

  async request(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
    if (auth) await this.refresh();
    const isBlob = body instanceof Blob;
    const res = await fetch(CLOUD.url + path, {
      method,
      headers: { apikey: CLOUD.key, ...(auth ? { Authorization: `Bearer ${this.session.access_token}` } : {}), ...(body && !isBlob ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body && !isBlob ? JSON.stringify(body) : body,
    });
    if (!res.ok) throw Object.assign(new Error(`${res.status} ${await res.text().catch(() => '')}`), { status: res.status });
    return res;
  },

  keep(data) {
    this.session = { access_token: data.access_token, refresh_token: data.refresh_token, expires: Date.now() + (data.expires_in - 60) * 1000, id: data.user.id, email: data.user.email };
    localStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
  },
  async refresh() {
    if (!this.session) throw Object.assign(new Error('abgemeldet'), { status: 401 });
    if (Date.now() < this.session.expires) return;
    try {
      const res = await this.request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: this.session.refresh_token }, auth: false });
      this.keep(await res.json());
    } catch (e) {
      if (e.status === 400 || e.status === 401) this.logout();
      throw e;
    }
  },
  async login(email, password) {
    const res = await this.request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false });
    const data = await res.json();
    // anderes Konto als bisher: gemeinsamen Stand vergessen, sonst würde falsch gelöscht
    if (readJson(BASE_KEY)?.user !== data.user.id) localStorage.removeItem(BASE_KEY);
    this.keep(data);
    await this.sync();
  },
  logout() {
    this.session = null;
    this.status = '';
    localStorage.removeItem(SESSION_KEY);
    study.close();
    $('#dialog').close();
    render();
  },

  /* Nach jeder Änderung, kurz gesammelt */
  changed() {
    if (!this.on()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.sync(), 1500);
  },

  async sync() {
    if (!this.on()) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      await this.upload();
      await this.syncState();
      this.status = `Abgeglichen um ${new Date().toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}`;
    } catch (e) {
      this.status = e.status === 404 ? 'Datenbank fehlt: setup.sql ausführen' : 'Abgleich fehlgeschlagen, wird später wiederholt';
      console.warn('Abgleich:', e.message);
    }
    this.busy = false;
    if (this.again) { this.again = false; this.changed(); }
  },

  async syncState(tries = 3) {
    const res = await this.request('/rest/v1/app_state?select=data,updated_at');
    const [row] = await res.json();
    const stored = readJson(BASE_KEY);
    let base = stored?.data || null;
    // Leerer Stand ohne „Alles löschen“ (z. B. Speicher beschädigt) darf online nichts löschen
    const empty = !state.courses.length && !state.cards.length;
    if (empty && !localStorage.getItem('study.wiped')) base = null;

    const snapshot = JSON.parse(JSON.stringify(state));
    const merged = row ? normalize(mergeStates(base, snapshot, row.data)) : snapshot;
    if (!row || !same(merged, row.data)) {
      const body = { data: merged, updated_at: new Date().toISOString() };
      const headers = { Prefer: 'return=representation' };
      const write = row
        // nur schreiben, wenn seit dem Lesen kein anderes Gerät geschrieben hat
        ? await this.request(`/rest/v1/app_state?user_id=eq.${this.session.id}&updated_at=eq.${encodeURIComponent(row.updated_at)}`, { method: 'PATCH', body, headers })
        : await this.request('/rest/v1/app_state', { method: 'POST', body, headers });
      if (!(await write.json()).length) {
        if (tries > 1) return this.syncState(tries - 1);
        throw new Error('gleichzeitig geändert');
      }
    }
    localStorage.setItem(BASE_KEY, JSON.stringify({ user: this.session.id, data: merged }));
    localStorage.removeItem('study.wiped');

    // Währenddessen hier Geändertes bleibt erhalten
    const next = same(state, snapshot) ? merged : normalize(mergeStates(snapshot, state, merged));
    if (same(next, state)) return;
    state = next;
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    if (!study.s && !$$('audio').some((a) => !a.paused)) render();
  },

  path(id) { return `/storage/v1/object/files/${this.session.id}/${encodeURIComponent(id)}`; },
  /* Dateien hochladen, die noch nicht online sind */
  async upload() {
    for (const meta of state.files.filter((f) => !f.up)) {
      const entry = await files.local(meta.id);
      if (!entry) continue; // liegt auf einem anderen Gerät
      if (entry.blob.size > 50 * 1048576) continue;
      await this.request(this.path(meta.id), { method: 'POST', body: entry.blob, headers: { 'x-upsert': 'true', 'Content-Type': entry.blob.type || 'application/octet-stream' } });
      const current = state.files.find((f) => f.id === meta.id);
      if (current) { current.up = true; localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    }
  },
  async download(meta) {
    const res = await this.request(this.path(meta.id));
    const blob = await res.blob();
    return meta.type ? new Blob([blob], { type: meta.type }) : blob;
  },
  async removeFile(id) {
    if (this.on()) await this.request(this.path(id), { method: 'DELETE' }).catch(() => {});
  },

  /* Anmeldebildschirm statt der App; wird nicht neu aufgebaut, solange man tippt */
  gate() {
    if ($('#gate')) return;
    $('#nav').innerHTML = '';
    $('#main').innerHTML = `<form id="gate" class="card gate"><div class="gate-icon" aria-hidden="true">🎓</div><h1>Studium</h1><p class="muted small">Bitte anmelden</p>
      <label>E-Mail<input name="email" type="email" autocomplete="username" required></label>
      <label>Passwort<input name="password" type="password" autocomplete="current-password" required></label>
      <p class="small" data-error style="color:var(--bad)"></p><button class="primary">Anmelden</button></form>`;
    const form = $('#gate');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = $('button', form);
      button.disabled = true;
      try {
        await this.login(form.elements.email.value.trim(), form.elements.password.value);
        render();
      } catch (err) {
        button.disabled = false;
        $('[data-error]', form).textContent = err.status === 400 ? 'E-Mail oder Passwort stimmen nicht.' : 'Keine Verbindung. Versuch es gleich noch einmal.';
      }
    };
  },

  loginForm() {
    const dialog = $('#dialog');
    dialog.innerHTML = `<form><h2>Anmelden</h2><p class="muted small">Dein App-Login aus Supabase. Danach sind alle Geräte gleich.</p>
      <div class="fields"><label class="wide">E-Mail<input name="email" type="email" autocomplete="username" required></label>
      <label class="wide">Passwort<input name="password" type="password" autocomplete="current-password" required></label></div>
      <p class="small" data-error style="color:var(--bad)"></p>
      <div class="buttons"><button type="button" data-cancel>Abbrechen</button><button class="primary">Anmelden</button></div></form>`;
    const form = $('form', dialog);
    $('[data-cancel]', form).onclick = () => dialog.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = $('.primary', form);
      button.disabled = true;
      try {
        await this.login(form.elements.email.value.trim(), form.elements.password.value);
        dialog.close();
        render();
        toast(this.status);
      } catch (err) {
        button.disabled = false;
        $('[data-error]', form).textContent = err.status === 400 ? 'E-Mail oder Passwort stimmen nicht.' : 'Keine Verbindung. Versuch es gleich noch einmal.';
      }
    };
    dialog.showModal();
  },
};

/* Abgleichen beim Start, beim Zurückkommen und jede Minute, aber nicht mitten im Formular */
const syncIfIdle = () => { if (!document.hidden && !$('dialog[open]') && !study.s) cloud.sync(); };
document.addEventListener('visibilitychange', syncIfIdle);
window.addEventListener('online', syncIfIdle);
setInterval(syncIfIdle, 60000);
