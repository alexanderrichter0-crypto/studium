'use strict';
const STATUS = { offen: 'offen', laeuft: 'läuft', bestanden: 'bestanden' };

/* 'W2026' + Studiensemester -> Bezeichnung. Wintersemester ab Oktober, Sommersemester ab März. */
function termInfo(n) {
  const m = /^([WS])(\d{4})$/.exec(state.settings.startTerm) || [null, 'W', '2026'];
  const half = Number(m[2]) * 2 + (m[1] === 'W' ? 1 : 0) + (n - 1);
  const year = Math.floor(half / 2);
  return half % 2 ? `WS ${year}/${String(year + 1).slice(2)}` : `SS ${year}`;
}
function currentSemester() {
  const d = new Date();
  const month = d.getMonth() + 1;
  const half = month >= 10 ? d.getFullYear() * 2 + 1 : month >= 3 ? d.getFullYear() * 2 : (d.getFullYear() - 1) * 2 + 1;
  const m = /^([WS])(\d{4})$/.exec(state.settings.startTerm) || [null, 'W', '2026'];
  return Math.max(1, half - (Number(m[2]) * 2 + (m[1] === 'W' ? 1 : 0)) + 1);
}
const semesterCount = () => Math.max(6, currentSemester(), ...state.courses.map((c) => num(c.semester, 1)));
const currentCourses = () => state.courses.filter((c) => c.status === 'laeuft' || (num(c.semester) === currentSemester() && c.status !== 'bestanden'));

function courseSlots(c) {
  return [1, 2].filter((i) => c[`day${i}`] !== undefined && c[`day${i}`] !== '' && c[`start${i}`])
    .map((i) => ({ day: num(c[`day${i}`]), start: c[`start${i}`], end: c[`end${i}`] || '' }));
}

function courseForm(c = {}, defaults = {}) {
  const v = { status: 'offen', ects: 5, semester: currentSemester(), color: state.courses.length % 8, ...defaults, ...c };
  const dayOptions = [['', 'kein Termin'], ...WEEKDAYS.map((d, i) => [i, d])];
  openForm({
    title: c.id ? 'Kurs bearbeiten' : 'Neuer Kurs',
    fields: [
      { key: 'name', label: 'Name', value: v.name, required: true, wide: true },
      { key: 'ects', label: 'ECTS', type: 'number', min: 0, step: '0.5', value: v.ects },
      { key: 'semester', label: 'Studiensemester', type: 'number', min: 1, max: 20, value: v.semester },
      { key: 'status', label: 'Status', type: 'select', options: Object.entries(STATUS), value: v.status },
      { key: 'grade', label: 'Note', type: 'select', options: [['', '–'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']], value: v.grade },
      { key: 'color', label: 'Farbe', type: 'select', options: ['Blau', 'Türkis', 'Gelb', 'Grün', 'Violett', 'Rot', 'Pink', 'Orange'].map((l, i) => [i, l]), value: v.color },
      { key: 'room', label: 'Hörsaal', value: v.room },
      { key: 'lecturer', label: 'Vortragende', value: v.lecturer },
      { key: 'icloud', label: 'iCloud-Ordner (Link)', value: v.icloud, wide: true },
      { key: 'ufind', label: 'u:find-Link', value: v.ufind, wide: true },
      { key: 'moodle', label: 'Moodle-Link', value: v.moodle, wide: true },
      ...[1, 2].flatMap((i) => [
        { key: `day${i}`, label: `Wochentermin ${i}`, type: 'select', options: dayOptions, value: v[`day${i}`] },
        { key: `start${i}`, label: 'von', type: 'time', value: v[`start${i}`] },
        { key: `end${i}`, label: 'bis', type: 'time', value: v[`end${i}`] },
      ]),
      { key: 'notes', label: 'Notizen', type: 'textarea', value: v.notes, wide: true },
    ],
    onSave: (d) => {
      const justPassed = d.status === 'bestanden' && c.status !== 'bestanden';
      const saved = store.upsert('courses', { ...v, ...d, ects: num(d.ects), semester: Math.max(1, Math.round(num(d.semester, 1))), color: num(d.color) });
      if (justPassed) fun.passed(saved);
    },
    onDelete: c.id ? () => { location.hash = '#courses'; store.removeCourse(c.id); } : null,
  });
}

function examForm(e = {}, courseId = '') {
  if (!state.courses.length) return toast('Lege zuerst einen Kurs an');
  const v = { title: 'Klausur', unitLabel: 'Seiten', minPerUnit: 5, done: 0, courseId: courseId || currentCourses()[0]?.id, ...e };
  openForm({
    title: e.id ? 'Prüfung bearbeiten' : 'Neue Prüfung',
    hint: 'Anmeldefristen stehen in u:space. Mit Stoffmenge und Minuten pro Einheit entsteht dein Lernplan.',
    fields: [
      { key: 'courseId', label: 'Kurs', type: 'select', options: [...state.courses].sort((a, b) => a.semester - b.semester).map((c) => [c.id, c.name]), value: v.courseId, wide: true },
      { key: 'title', label: 'Bezeichnung', value: v.title, required: true },
      { key: 'date', label: 'Prüfungstermin', type: 'date', value: v.date, required: true },
      { key: 'time', label: 'Uhrzeit', type: 'time', value: v.time },
      { key: 'room', label: 'Ort', value: v.room },
      { key: 'regStart', label: 'Anmeldung ab', type: 'date', value: v.regStart },
      { key: 'regStartTime', label: 'ab Uhrzeit', type: 'time', value: v.regStartTime },
      { key: 'regEnd', label: 'Anmeldung bis', type: 'date', value: v.regEnd },
      { key: 'regEndTime', label: 'bis Uhrzeit', type: 'time', value: v.regEndTime },
      { key: 'units', label: 'Stoffmenge', type: 'number', min: 0, value: v.units },
      { key: 'unitLabel', label: 'Einheit', type: 'select', options: ['Seiten', 'Folien', 'Kapitel', 'Einheiten'].map((u) => [u, u]), value: v.unitLabel },
      { key: 'minPerUnit', label: 'Minuten pro Einheit', type: 'number', min: 0, step: '0.5', value: v.minPerUnit },
      { key: 'done', label: 'Schon gelernt', type: 'number', min: 0, value: v.done },
      { key: 'registered', label: 'Bin angemeldet', type: 'checkbox', value: v.registered },
    ],
    onSave: (d) => {
      if (d.regStart && d.regEnd && d.regEnd < d.regStart) { toast('Anmeldeende liegt vor dem Beginn'); return false; }
      const units = Math.max(0, num(d.units));
      store.upsert('exams', { ...v, ...d, units, done: Math.min(units, Math.max(0, num(d.done))), minPerUnit: num(d.minPerUnit) });
    },
    onDelete: e.id ? () => { state.logs = state.logs.filter((l) => l.examId !== e.id); store.remove('exams', e.id); } : null,
  });
}

function regChip(e) {
  const now = today();
  if (e.date && e.date < now) return '<span class="chip">vorbei</span>';
  if (e.registered) return '<span class="chip good">✓ angemeldet</span>';
  if (!e.regStart && !e.regEnd) return '<span class="chip">Frist fehlt</span>';
  if (e.regStart && now < e.regStart) return `<span class="chip">Anmeldung ab ${fmtDate(e.regStart)}</span>`;
  if (e.regEnd && now > e.regEnd) return '<span class="chip bad">⚠ Frist verpasst</span>';
  return `<span class="chip warn">! offen${e.regEnd ? ' bis ' + fmtDate(e.regEnd) : ''}</span>`;
}

function examCard(e) {
  const c = course(e.courseId);
  const plan = planner.forExam(e);
  const pct = e.units > 0 ? (e.done || 0) / e.units : 0;
  return `<article class="card" style="${colorVar(c?.color)}">
    <h3><span class="dot"></span> ${esc(c?.name || 'ohne Kurs')}</h3>
    <p class="muted small">${esc(e.title)} · ${e.date ? `${fmtDate(e.date)}${e.time ? ', ' + esc(e.time) : ''} (${relDays(e.date)})` : 'ohne Termin'}${e.room ? ' · ' + esc(e.room) : ''}</p>
    ${regChip(e)}
    ${e.units > 0 ? `<div class="progress"><i style="width:${pct * 100}%"></i></div><p class="small muted">${fmtNum(e.done || 0)} von ${fmtNum(e.units)} ${esc(e.unitLabel)}${plan && plan.remaining ? ` · ${fmtNum(plan.perDay)} pro Lerntag (${fmtNum(plan.hoursPerDay)} h)` : ''}</p>` : '<p class="small muted">Noch keine Stoffmenge eingetragen.</p>'}
    <div class="actions"><button data-act="edit-exam" data-id="${esc(e.id)}">Bearbeiten</button>${e.units > (e.done || 0) ? `<button data-act="log-custom" data-id="${esc(e.id)}">Fortschritt +</button>` : ''}</div></article>`;
}

views.exams = () => {
  const now = today();
  const sorted = [...state.exams].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const upcoming = sorted.filter((e) => !e.date || e.date >= now);
  const past = sorted.filter((e) => e.date && e.date < now).reverse();
  return `<div class="head"><div><h1>Prüfungen</h1><p>Anmeldung, Termin und Stoff an einem Ort</p></div><button class="primary" data-act="add-exam">+ Prüfung</button></div>
    <div class="grid">${upcoming.map(examCard).join('') || '<p class="empty">Noch keine Prüfung eingetragen.</p>'}</div>
    ${past.length ? `<h2 style="margin-top:28px">Vergangen</h2><div class="grid">${past.map(examCard).join('')}</div>` : ''}`;
};

/* Kurs als Ordner: Rückseite in Kursfarbe (oder eigenes Bild), zwei Blätter, Glasklappe vorne */
function folderCard(c) {
  const deck = cards.of(c.id);
  const meta = [`${fmtNum(num(c.ects))} ECTS`, STATUS[c.status] || '', c.grade ? `Note ${c.grade}` : ''].filter(Boolean).join(' · ');
  return `<a class="card course folder" href="#courses/${esc(c.id)}" style="${colorVar(c.color)}"><div class="cover"></div><i class="sheet" aria-hidden="true"></i><i class="sheet two" aria-hidden="true"></i>
    <div class="body"><h3>${esc(c.name)}</h3><span class="small muted">${esc(meta)}</span>
    ${deck.length ? `<div class="progress"><i style="width:${cards.mastery(deck) * 100}%"></i></div><span class="small muted">${deck.length} ${deck.length === 1 ? 'Karte' : 'Karten'} · ${Math.round(cards.mastery(deck) * 100)} % sitzen</span>` : ''}</div></a>`;
}

views.courses = (id) => {
  if (id && course(id)) return courseDetail(course(id));
  const groups = [...new Set(state.courses.map((c) => num(c.semester, 1)))].sort((a, b) => (a === currentSemester() ? -1 : b === currentSemester() ? 1 : a - b));
  return `<div class="head"><div><h1>Kurse</h1><p>Unterlagen und Infos je Kurs</p></div><button class="primary" data-act="add-course">+ Kurs</button></div>
    ${groups.map((g) => `<h2>${g}. Semester · ${termInfo(g)}${g === currentSemester() ? ' (aktuell)' : ''}</h2><div class="grid" style="margin-bottom:24px">
      ${state.courses.filter((c) => num(c.semester, 1) === g).map(folderCard).join('')}</div>`).join('')
      || `<p class="empty">Noch keine Kurse.</p><div class="actions">${MY_PLAN.length ? `<button data-act="load-curriculum">Meinen Studienplan laden</button>` : ''}</div>`}`;
};

