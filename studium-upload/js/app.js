'use strict';
const icon = (d) => `<svg class="ic-${ICONS[d] ? d : 'x'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[d] || `<path d="${d}"/>`}</svg>`;
const PAGES = [
  ['today', 'Heute'],
  ['cards', 'Karten'],
  ['teacher', 'Lehrer'],
  ['podcast', 'Podcast'],
  ['food', 'Essen'],
  ['courses', 'Kurse'],
  ['exams', 'Prüfungen'],
  ['calendar', 'Kalender'],
  ['semester', 'Semester'],
  ['studies', 'Studium'],
];
const MAIN = 4; // so viele Punkte stehen am Handy unten, der Rest unter „Mehr“
views.more = () => `<div class="head plain"><div><h1>Mehr</h1></div></div><section class="card more-list">${PAGES.slice(MAIN).map(([p, l]) => `<a href="#${p}">${icon(p)}${l}</a>`).join('')}<a href="#" data-act="settings">${icon('settings')}Einstellungen</a>${theme.picker()}</section>`;

function route() {
  const [page, id] = location.hash.slice(1).split('/');
  return { page: page === 'more' || PAGES.some(([p]) => p === page) ? page : 'today', id };
}

let lastPage = '';
function render() {
  theme.apply();
  // ohne Anmeldung wird nichts von den Daten angezeigt
  document.body.classList.toggle('locked', !cloud.on());
  if (!cloud.on()) return cloud.gate();
  const { page, id } = route();
  document.body.dataset.page = page;
  $('#nav').innerHTML = `<div class="brand">studium</div>${PAGES.map(([p, label], i) => `<a href="#${p}" class="${i >= MAIN ? 'extra' : ''}${p === page && p !== lastPage ? ' play' : ''}"${p === page ? ' aria-current="page"' : ''}>${icon(p)}<span>${label}</span></a>`).join('')}
    <a href="#more" class="mehr"${page === 'more' || PAGES.findIndex(([p]) => p === page) >= MAIN ? ' aria-current="page"' : ''}>${icon('more')}<span>Mehr</span></a>
    ${theme.nav()}
    <a href="#" class="settings" data-act="settings" aria-label="Einstellungen">${icon('settings')}<span>Einstellungen</span></a>`;
  lastPage = page;
  const board = $('.board');
  const scroll = board?.scrollLeft;
  $('#main').innerHTML = views[page](id);
  if (!$('#main .head.plain')) covers.decorate(page, id);
  if (scroll && $('.board')) $('.board').scrollLeft = scroll;
}

function settingsForm() {
  const s = state.settings;
  const terms = [];
  for (let y = 2018; y <= new Date().getFullYear() + 1; y++) terms.push([`S${y}`, `SS ${y}`], [`W${y}`, `WS ${y}/${String(y + 1).slice(2)}`]);
  openForm({
    title: 'Einstellungen',
    hint: 'Wann ein Sprint beginnt, stellst du bei jeder Prüfung ein.',
    fields: [
      { key: 'name', label: 'Vorname', value: s.name },
      { key: 'startTerm', label: 'Studienbeginn', type: 'select', options: terms, value: s.startTerm },
      { key: 'targetEcts', label: 'ECTS gesamt', type: 'number', min: 1, value: s.targetEcts },
      { key: 'sportGoal', label: 'Sport pro Woche', type: 'number', min: 1, max: 7, value: sport.goal() },
      ...PLACES.map(([id, name]) => ({ key: `free_${id}`, label: `Freibesuche im Monat: ${name}`, type: 'number', min: 0, value: sport.limit(id), wide: true })),
      { key: 'theme', label: 'Ansicht', type: 'select', options: theme.names, value: s.theme || 'auto' },
      { key: 'sound', label: 'Töne beim Lernen', type: 'checkbox', value: s.sound !== false, wide: true },
    ],
    onSave: (d) => {
      state.settings = { ...s,
        name: d.name, startTerm: d.startTerm, targetEcts: num(d.targetEcts, 180), sportGoal: num(d.sportGoal, 3), sound: d.sound, theme: d.theme,
        ...Object.fromEntries(PLACES.map(([id]) => [`free_${id}`, Math.max(0, num(d[`free_${id}`]))])),
      };
      store.save();
    },
  });
  $('#dialog .buttons').insertAdjacentHTML('beforebegin', `<div class="actions" style="margin-bottom:12px">${cloud.on() ? `<span class="small muted">${esc(cloud.session.email)} · ${esc(cloud.status)}</span><button type="button" data-act="sync-now">Jetzt abgleichen</button><button type="button" data-act="logout">Abmelden</button>` : '<button type="button" class="primary" data-act="login">Anmelden und abgleichen</button>'}</div>
  <p class="small muted">Sicherung enthält alles außer den abgelegten Dateien.</p>
    <div class="actions" style="margin-bottom:16px"><button type="button" data-act="export">Sicherung speichern</button><label class="btn">Sicherung laden<input type="file" accept=".json,application/json" hidden data-import></label><button type="button" class="danger" data-act="wipe">Alles löschen</button></div>`);
}

const actions = {
  ...foodActions,
  settings: () => settingsForm(),
  evening: () => evening.open(),
  'sprint-round': (id) => { const [exam, n] = id.split('|'); sprint.round(exam, Number(n)); },
  'pick-exam': (id) => { sprint.ui.exam = id; sprint.ui.all = false; render(); },
  tick: (id) => { const [exam, key, ...name] = id.split('|'); sprint.toggle(exam, name.join('|'), key); },
  'chapter-cards': (id) => {
    const [examId, ...rest] = id.split('|');
    const e = state.exams.find((x) => x.id === examId);
    const deck = cards.of(e.courseId).filter((c) => c.topic === rest.join('|'));
    const open = deck.filter((c) => !sprint.knows(c));
    study.run(study.shuffle(open.length ? open : deck).slice(0, 15), { practice: !open.length });
  },
  'chapters-all': () => { sprint.ui.all = !sprint.ui.all; render(); },
  'chapter-add': (id) => sprint.chapterForm(id),
  rewards: () => sprint.rewardForm(),
  redeem: (id) => sprint.redeem(id),
  'sport-done': () => sport.log(false),
  'sport-mini': () => sport.log(true),
  'sport-undo': () => sport.undo(),
  'sport-other': () => { const k = Object.keys(SPORT); sport.pick = k[(k.indexOf(sport.idea().kind) + 1) % k.length]; render(); },
  heard: (id) => { const e = state.events.find((x) => x.id === id); e.heard = !e.heard; store.save(); if (e.heard) sound.play('ok'); },
  teacher: (id) => teacher.open(id),
  'teacher-mode': (id) => { teacher.mode = id; render(); },
  'teacher-quick': (text) => teacher.send(text),
  'teacher-mic': () => teacher.listen(),
  'teacher-say': (i) => teacher.say(teacher.chat[i].text),
  'teacher-prompt': () => navigator.clipboard.writeText(TEACHER_PROMPT).then(() => toast('Anweisung kopiert'), () => toast('Kopieren hat nicht geklappt')),
  'card-remove': (id) => cards.remove(id),
  'card-reset': (id) => cards.reset(id),
  milestone: (date) => toast(MILESTONES.find((m) => m.date === date).info),
  'extra-cards': (id) => extra.add(id),
  'method-prompt': (id) => method.explain(id),
  'load-curriculum': () => { const n = store.loadCurriculum(); toast(n ? `${n} Einträge aus deinem Plan hinzugefügt` : 'Der Plan ist schon geladen'); },
  'add-course': (id) => courseForm({}, id ? { semester: Number(id) } : {}),
  'edit-course': (id) => courseForm(course(id)),
  'add-exam': (id) => examForm({}, id),
  'edit-exam': (id) => examForm(state.exams.find((e) => e.id === id)),
  registered: (id) => { const e = state.exams.find((x) => x.id === id); e.registered = true; store.upsert('exams', e); },
  'log-today': (id) => { const p = planner.forExam(state.exams.find((e) => e.id === id)); if (p) planner.log(id, p.openToday); },
  'log-custom': (id) => {
    const e = state.exams.find((x) => x.id === id);
    openForm({
      title: 'Fortschritt eintragen',
      fields: [{ key: 'units', label: `Gelernte ${e.unitLabel}`, type: 'number', min: 0.5, step: '0.5', required: true, wide: true }],
      onSave: (d) => planner.log(id, num(d.units)),
    });
  },
  mock: (id) => mocks.open(...id.split('|')),
  theme: (id) => { state.settings.theme = id; store.save(); render(); },
  login: () => cloud.loginForm(),
  logout: () => { cloud.logout(); $('#dialog').close(); toast('Abgemeldet'); },
  'sync-now': async () => { await cloud.sync(); $('#dialog').close(); toast(cloud.status); },
  'pod-open': (id) => { podcastUi.open.has(id) ? podcastUi.open.delete(id) : podcastUi.open.add(id); render(); },
  'copy-prompt': async (id) => {
    const [eventId, key] = id.split(':');
    try { await navigator.clipboard.writeText(state.events.find((e) => e.id === eventId)[key] + (key === 'prompt' ? `\n${PODCAST_ADDON}` : '')); toast('Prompt kopiert'); }
    catch { toast('Kopieren ging nicht. Halte den Text gedrückt und kopiere ihn.'); }
  },
  feeds: () => feeds.form(),
  'feed-sync': () => feeds.sync(true),
  'course-tab': (id) => { coursePage.tab = id; render(); },
  study: (id) => study.start(id),
  recap: () => study.recap(),
  practice: (id) => study.start(id, 'all'),
  hard: (id) => study.start(id, 'hard'),
  'card-add': (id) => cards.form(null, id),
  'card-edit': (id) => { const c = state.cards.find((x) => x.id === id); cards.form(c, c.courseId); },
  'card-import': (id) => cards.importForm(id),
  'card-more': () => { cardsUi.limit += 200; render(); },
  deck: (id) => { Object.assign(coursePage, { id, tab: 'cards' }); location.hash = '#courses/' + id; },
  'add-event': () => eventForm(),
  'add-work': () => work.form(),
  'edit-work': (id) => work.form(state.work.find((w) => w.id === id)),
  'edit-event': (id) => eventForm(state.events.find((e) => e.id === id)),
  'pick-day': (id) => { calUi.select(id); render(); },
  'open-day': (id) => { calUi.select(id); calUi.view = 'day'; calUi.savePref(); render(); },
  'day-jump': (id) => { calUi.select(id); calUi.view = 'day'; calUi.savePref(); location.hash = '#calendar'; },
  'cal-view': (id) => { calUi.view = id; calUi.savePref(); render(); },
  'cal-step': (step) => { calUi.step(Number(step)); render(); },
  mini: (step) => {
    const d = toDate(`${calUi.month}-01`);
    d.setMonth(d.getMonth() + Number(step));
    calUi.month = iso(d).slice(0, 7);
    render();
  },
  'cal-slot': (id) => {
    const [date, h] = id.split('|');
    const hh = (n) => `${String(Math.min(23, n)).padStart(2, '0')}:00`;
    calUi.select(date);
    eventForm({ date, start: hh(Number(h)), end: hh(Number(h) + 1) });
  },
  'cal-plan': () => {
    const on = !onlyPlan();
    NOT_PLAN.forEach((k) => (on ? calUi.hidden.add(k) : calUi.hidden.delete(k)));
    calUi.savePref();
    render();
  },
  'goto-course': (id) => {
    const [courseId, tab] = id.split('|');
    if (!course(courseId)) return;
    Object.assign(coursePage, { id: courseId, tab });
    location.hash = '#courses/' + courseId;
  },
  'goto-podcast': (id) => {
    podcastUi.open.add(id);
    location.hash = '#podcast';
    setTimeout(() => document.getElementById('pod-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  },
  'cal-info': (id) => {
    const e = state.events.find((x) => x.id === id);
    if (e) toast([e.title, e.start, e.location].filter(Boolean).join(' · '));
  },
  export: () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `studium-sicherung-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  },
  wipe: async () => {
    if (!await ask('Alle Kurse, Prüfungen, Termine und Dateien löschen? Angemeldet gilt das für alle Geräte und lässt sich nicht rückgängig machen.', 'Alles löschen')) return;
    $('#dialog').close();
    state.files.forEach((f) => cloud.removeFile(f.id));
    localStorage.setItem('study.wiped', '1');
    files.clear().catch(() => {});
    store.replace(null);
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  e.preventDefault();
  actions[el.dataset.act]?.(el.dataset.id);
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.matches('[data-goal]')) {
    const box = t.getBoundingClientRect();
    fun.confetti(box.right - 20, box.top + box.height / 2, 30);
    setTimeout(() => actions['log-today'](t.dataset.goal), 550); // erst den Schalter ausschwingen lassen
  } else if (t.matches('[data-cat]')) {
    calUi.hidden[t.checked ? 'delete' : 'add'](t.dataset.cat);
    calUi.savePref();
    render();
  } else if (t.matches('[data-semester]')) { planUi.semester = Number(t.value); render(); }
  else if (t.matches('[data-pull]') && t.value) { const c = course(t.value); c.semester = Number(t.dataset.pull); store.upsert('courses', c); }
  else if (t.matches('[data-cover]') && t.files[0]) await covers.set(t.dataset.cover, t.files[0]);
  else if (t.matches('[data-upload]')) {
    const id = t.dataset.upload;
    try { for (const f of t.files) await files.add(id, f); toast('Abgelegt'); }
    catch { toast('Datei konnte nicht gespeichert werden'); }
    renderFiles(id);
  } else if (t.matches('[data-ics]') && t.files[0]) await importIcs(t.files[0]);
  else if (t.matches('[data-import]') && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text());
      if (!Array.isArray(data.courses)) throw new Error('format');
      if (!await ask('Aktuelle Daten durch die Sicherung ersetzen?', 'Ersetzen')) return;
      $('#dialog').close();
      store.replace(data);
      toast('Sicherung geladen');
    } catch { toast('Das ist keine gültige Sicherung'); }
  }
});

/* Ziehen und Ablegen im Studienplaner (Maus; am Handy über „Bearbeiten“) */
document.addEventListener('dragstart', (e) => { const m = e.target.closest?.('.module'); if (m) e.dataTransfer.setData('text/plain', m.dataset.id); });
document.addEventListener('dragover', (e) => { const s = e.target.closest?.('.sem'); if (s) { e.preventDefault(); s.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const s = e.target.closest?.('.sem'); if (s && !s.contains(e.relatedTarget)) s.classList.remove('over'); });
document.addEventListener('drop', (e) => {
  const s = e.target.closest?.('.sem');
  if (!s) return;
  e.preventDefault();
  const c = course(e.dataTransfer.getData('text/plain'));
  if (c) { c.semester = Number(s.dataset.sem); store.upsert('courses', c); }
});

function enter() {
  const main = $('#main');
  main.classList.add('enter');
  clearTimeout(enter.timer);
  enter.timer = setTimeout(() => main.classList.remove('enter'), 1400);
}
window.addEventListener('hashchange', () => { render(); enter(); window.scrollTo(0, 0); });
window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) { state = normalize(JSON.parse(e.newValue)); render(); } });
render();
enter();
// erst Dateiverzeichnis und Abgleich, dann Uni-Kalender, damit nichts überschrieben wird
files.adopt().catch(() => {}).then(() => cloud.sync()).then(() => { if (Date.now() - (Date.parse(state.settings.lastSync) || 0) > 6 * 3600e3) feeds.sync(false); });
