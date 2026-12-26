'use strict';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* Datumswerte sind lokale 'YYYY-MM-DD'-Strings */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const weekday = (s) => (toDate(s).getDay() + 6) % 7; // 0 = Montag
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => toDate(s).toLocaleDateString('de-AT', opts);
const relDays = (s) => {
  const n = diffDays(today(), s);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === -1) return 'gestern';
  return n > 0 ? `in ${n} Tagen` : `vor ${-n} Tagen`;
};
const num = (v, fallback = 0) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : fallback; };
const fmtNum = (n) => n.toLocaleString('de-AT', { maximumFractionDigits: 1 });
const colorVar = (i) => `--cc:var(--c${Math.abs(Math.trunc(num(i))) % 8})`;

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* Rückfrage in einem eigenen Dialog, auch über einem offenen Formular. Ergebnis: true oder false */
function ask(text, yes = 'Ja') {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.innerHTML = `<p>${esc(text).replace(/\n/g, '<br>')}</p><div class="buttons"><button type="button" data-no>Abbrechen</button><button type="button" class="primary" data-yes>${esc(yes)}</button></div>`;
    document.body.append(d);
    let answer = false;
    d.onclose = () => { d.remove(); resolve(answer); };
    $('[data-no]', d).onclick = () => d.close();
    $('[data-yes]', d).onclick = () => { answer = true; d.close(); };
    d.showModal();
  });
}

/* Formular im Dialog. fields: {key,label,type,value,options:[[value,label]],wide,required,min,max,step} */
function openForm({ title, hint = '', fields, onSave, onDelete, saveLabel = 'Speichern' }) {
  const dialog = $('#dialog');
  const field = (f) => {
    const attrs = `name="${f.key}"${f.required ? ' required' : ''}${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step ? ` step="${f.step}"` : ''}`;
    const value = f.value ?? '';
    let control;
    if (f.type === 'select') control = `<select ${attrs}>${f.options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') control = `<textarea ${attrs} rows="3">${esc(value)}</textarea>`;
    else if (f.type === 'checkbox') control = `<input type="checkbox" ${attrs}${value ? ' checked' : ''}>`;
    else control = `<input type="${f.type || 'text'}" ${attrs} value="${esc(value)}">`;
    return `<label class="${f.wide ? 'wide' : ''}">${esc(f.label)}${control}</label>`;
  };
  dialog.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${hint ? `<p class="muted small">${esc(hint)}</p>` : ''}
    <div class="fields">${fields.map(field).join('')}</div>
    <div class="buttons">${onDelete ? '<button type="button" class="danger" data-del>Löschen</button>' : ''}
    <button type="button" data-cancel>Abbrechen</button><button class="primary">${esc(saveLabel)}</button></div></form>`;
  const form = $('form', dialog);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = {};
    for (const f of fields) {
      const el = form.elements[f.key];
      data[f.key] = f.type === 'checkbox' ? el.checked : el.value.trim();
    }
    const result = onSave(data);
    if ((result instanceof Promise ? await result : result) !== false) dialog.close();
  };
  $('[data-cancel]', form).onclick = () => dialog.close();
  const del = $('[data-del]', form);
  if (del) del.onclick = async () => { if (await ask('Wirklich löschen?', 'Löschen')) { dialog.close(); onDelete(); } };
  dialog.showModal();
}

/* Kleines rundes Tuschebild aus img/pic/, rein schmückend */
/* Bilder mit kurzem Video in Dauerschleife; bei „Bewegung reduzieren“ bleibt das Standbild */
const MOVING = ['koch'];
const pic = (name, size = '') => MOVING.includes(name) && !matchMedia('(prefers-reduced-motion: reduce)').matches
  ? `<video class="pic ${size}" src="img/pic/${name}.mp4" poster="img/pic/${name}.jpg" autoplay loop muted playsinline aria-hidden="true"></video>`
  : `<img class="pic ${size}" src="img/pic/${name}.jpg" alt="" decoding="async">`;
const emptyPic = (name, text) => `<div class="empty-pic">${pic(name)}</div><p class="empty">${text}</p>`;

/* Manche Browser starten ein nachträglich eingefügtes Video nicht von selbst */
document.addEventListener('loadeddata', (e) => { if (e.target.matches?.('video.pic')) e.target.play().catch(() => { /* dann bleibt das Standbild */ }); }, true);
