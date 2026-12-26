'use strict';
/* Anpassungen für die Claude-Seite und Start */
COURSE_TABS.splice(COURSE_TABS.findIndex(([k]) => k === 'audio'), 1);
feeds.sync = async () => {}; // Kalender-Links darf die Seite nicht abrufen, .ics-Dateien gehen

const gotoCourse = actions['goto-course'];
Object.assign(actions, {
  'goto-course': (id) => (id.endsWith('|audio') ? (location.hash = '#podcast') : gotoCourse(id)),
  'script-open': (id) => { const [file, page] = id.split('|'); openReader(file, Number(page) || 1); },
  'script-read': (id) => reading.run(id),
  'script-drop': async (id) => { if (await ask('Skript löschen? Deine Karten daraus bleiben.', 'Löschen')) { await files.remove(id); renderFiles(); } },
  'parts-take': (id) => reading.take(id),
  'part-cards': (id) => { const [file, i] = id.split('|'); makeCards(file, Number(i)); },
  'part-explain': (id) => {
    const [file, i] = id.split('|');
    const f = state.files.find((x) => x.id === file);
    teacher.pick(f.courseId);
    Object.assign(teacher, { file, page: 0, mode: 'einfach' });
    teacher.open();
    teacher.send(`Erklär mir das Kapitel „${f.outline[i].name}“ einfach, Schritt für Schritt.`);
  },
  'teacher-again': () => teacher.answer(),
  'teacher-deeper': () => teacher.deeper(),
  'teacher-stop': () => teacher.stop(),
  'teacher-new': async () => { if (await ask('Gespräch löschen und neu anfangen?', 'Neu anfangen')) teacher.clear(); },
  'teacher-card-off': () => { teacher.card = null; teacher.draw(); },
  'teacher-gemini': () => teacher.forGemini(),
  'desk-undo': (id) => desk.undo(id),
  plan: () => teacher.open(''),
  export: async () => {
    const downloads = await service('downloads');
    if (!downloads) return toast('Speichern als Datei geht hier nicht');
    downloads.save({ filename: `studium-sicherung-${today()}.json`, data: new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }) })
      .then(() => toast('Sicherung gespeichert'), () => toast('Nicht gespeichert'));
  },
  wipe: async () => {
    if (!await ask('Alle Kurse, Prüfungen, Termine, Karten und Dateien löschen? Das gilt für alle Geräte und lässt sich nicht rückgängig machen.', 'Alles löschen')) return;
    $('#dialog').close();
    const stored = state.files.flatMap((f) => [f.asset, f.textAsset]).filter(Boolean);
    files.clear();
    keep.set('study.wiped', '1');
    store.replace(null);
    const assets = await service('assets');
    for (const id of stored) await assets?.delete(id).catch(() => {});
  },
  'sync-now': async () => { await cloud.sync(); $('#dialog').close(); toast(cloud.status); },
});

/* Sicherung aus dem alten Planer: Dateien stecken dort nicht drin, also auch keine leeren Einträge übernehmen */
const replaceAll = store.replace;
store.replace = function (raw) {
  const mine = new Set(state.files.map((f) => f.id));
  if (raw) raw = { ...raw, files: [...state.files, ...(raw.files || []).filter((f) => f.asset && !mine.has(f.id))] };
  replaceAll.call(this, raw);
};

/* Karten-Dialog: zuerst der Weg über das eigene Skript */
const importOld = cards.importForm;
cards.importForm = function (courseId) {
  importOld.call(this, courseId);
  $('#dialog h2').insertAdjacentHTML('afterend', '<div class="own"><p>Claude macht dir Karten aus deinem Skript, Kapitel für Kapitel.</p><button type="button" class="primary" data-go>Zum Skript</button></div><p class="muted small">Oder mit NotebookLM:</p>');
  $('#dialog [data-go]').onclick = () => { $('#dialog').close(); actions['goto-course'](`${courseId}|files`); };
};

/* Solange noch nichts da ist */
function startPage(greet) {
  if (!cloud.ready && !cloud.offline && !cloud.slow) return `<div class="head plain"><div><h1>${greet}</h1></div></div><p class="empty">Deine Daten werden geladen …</p>`;
  return `<div class="head plain"><div><h1>${greet}, los geht's</h1></div></div>
    <section class="card mb"><h2>Du hast schon einen Planer?</h2><p class="muted">Dort unter Einstellungen auf „Sicherung speichern“ tippen und die Datei hier laden. Kurse, Prüfungen und Karten sind dann da, Skripte lädst du neu hoch.</p><label class="btn primary">Sicherung laden<input type="file" accept=".json,application/json" hidden data-import></label></section>
    <section class="card"><h2>Oder neu anfangen</h2><p class="muted">Schreib Claude einfach, welche Kurse und Prüfungen du hast. Er trägt alles ein.</p><div class="actions"><button data-act="plan">Claude eintragen lassen</button><button data-act="add-course">Selbst eintragen</button></div></section>`;
}

/* Eine neue Fassung der Seite lädt sie neu: angefangenen Text behalten */
window.claude?.hot?.snapshot?.(() => ({ draft: teacher.draft, course: teacher.course, mode: teacher.mode }));
const boot = (saved) => {
  if (saved?.draft) Object.assign(teacher, saved);
  render();
  enter();
  cloud.start();
  service('tts').then((t) => { voice.tts = t; });
  service('dictation').then((d) => {
    if (!d) return;
    voice.dict = d;
    d.onFinal(({ text }) => { const el = $('#ask'); teacher.draft = (teacher.draft + text).trimStart(); if (el) el.value = teacher.draft; });
    d.onState(({ state: s }) => { voice.on = s !== 'idle'; const b = $('[data-act="teacher-mic"]'); if (b) { b.textContent = voice.on ? 'Fertig' : 'Sprechen'; b.setAttribute('aria-pressed', voice.on); } });
    if (location.hash === '#teacher') calmRender();
  });
};
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
