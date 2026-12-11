'use strict';
const planUi = { semester: null };

views.semester = () => {
  const n = planUi.semester ?? currentSemester();
  const list = state.courses.filter((c) => num(c.semester, 1) === n);
  const ects = list.reduce((s, c) => s + num(c.ects), 0);
  const passed = list.filter((c) => c.status === 'bestanden').reduce((s, c) => s + num(c.ects), 0);
  const exams = state.exams.filter((e) => list.some((c) => c.id === e.courseId)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const slots = list.flatMap((c) => courseSlots(c).map((s) => ({ ...s, c })));
  const others = state.courses.filter((c) => num(c.semester, 1) !== n && c.status !== 'bestanden').sort((a, b) => a.semester - b.semester);

  return `<div class="head"><div><h1>Semesterplaner</h1><p>${n}. Semester · ${termInfo(n)}</p></div>
    <div class="actions"><select data-semester aria-label="Semester wählen">${Array.from({ length: semesterCount() }, (_, i) => i + 1).map((i) => `<option value="${i}"${i === n ? ' selected' : ''}>${i}. Sem. · ${termInfo(i)}</option>`).join('')}</select>
    <button class="primary" data-act="add-course" data-id="${n}">+ Kurs</button></div></div>
  <div class="stats">
    <div class="card stat"><b>${fmtNum(ects)}</b><span>ECTS geplant (Richtwert 30)</span></div>
    <div class="card stat"><b>${fmtNum(ects * 25)} h</b><span>Arbeitsaufwand (25 h je ECTS)</span></div>
    <div class="card stat"><b>${fmtNum(passed)}</b><span>ECTS bestanden</span></div>
    <div class="card stat"><b>${exams.length}</b><span>Prüfungen eingetragen</span></div></div>
  ${ects > 33 ? '<p class="chip warn mb">! Deutlich über 30 ECTS, plane das bewusst</p>' : ''}
  <div class="split"><div class="stack">
    <section class="card"><h2>Kurse</h2>${list.map((c) => `<div class="row" style="${colorVar(c.color)}"><span class="bar-v"></span><span class="grow">${esc(c.name)}<br><span class="small muted">${fmtNum(num(c.ects))} ECTS · ${STATUS[c.status] || ''}</span></span><button data-act="edit-course" data-id="${esc(c.id)}">Bearbeiten</button></div>`).join('') || '<p class="empty">Noch nichts geplant.</p>'}
      ${others.length ? `<select data-pull="${n}" aria-label="Kurs in dieses Semester holen"><option value="">Kurs aus anderem Semester hierher holen …</option>${others.map((c) => `<option value="${esc(c.id)}">${c.semester}. Sem.: ${esc(c.name)}</option>`).join('')}</select>` : ''}</section>
    <section class="card"><h2>Wochenplan</h2>${slots.length ? `<div class="timetable">${WEEKDAYS.slice(0, 5).map((d, i) => `<div><b>${d}</b>${slots.filter((s) => s.day === i).sort((a, b) => a.start.localeCompare(b.start)).map((s) => `<div class="slot" style="${colorVar(s.c.color)}"><b>${esc(s.start)}${s.end ? '–' + esc(s.end) : ''}</b><br>${esc(s.c.name)}</div>`).join('')}</div>`).join('')}</div>` : '<p class="empty">Trag bei den Kursen Wochentermine ein, dann entsteht hier dein Stundenplan.</p>'}</section>
  </div>
  <section class="card"><h2>Prüfungen im Semester</h2>${exams.map((e) => `<div class="row" style="${colorVar(course(e.courseId)?.color)}"><span class="bar-v"></span><span class="grow">${esc(course(e.courseId)?.name)}<br><span class="small muted">${esc(e.title)} · ${e.date ? fmtDate(e.date) : 'ohne Termin'}</span></span>${regChip(e)}</div>`).join('') || '<p class="empty">Keine.</p>'}</section></div>`;
};

/* Voraussetzung nicht erfüllt: weder bestanden noch in einem früheren Semester geplant */
function prerequisiteMissing(c) {
  if (!c.after || c.status === 'bestanden') return null;
  const pre = state.courses.find((x) => x.tpl === c.after);
  return pre && pre.status !== 'bestanden' && num(pre.semester) >= num(c.semester) ? pre : null;
}

views.studies = () => {
  const total = num(state.settings.targetEcts, 180) || 180;
  const planned = state.courses.reduce((s, c) => s + num(c.ects), 0);
  const cur = currentSemester();

  return `<div class="head"><div><h1>Studienplaner</h1><p>Module per Ziehen oder über „Bearbeiten“ in ein anderes Semester schieben</p></div>
    <div class="actions">${MY_PLAN.length ? `<button data-act="load-curriculum">Meinen Studienplan laden</button>` : ''}<button class="primary" data-act="add-course">+ Modul</button></div></div>
  <div class="stats">
    <div class="card stat"><b>${fmtNum(passedEcts())} / ${total}</b><span>ECTS bestanden</span><div class="progress"><i style="width:${Math.min(100, passedEcts() / total * 100)}%"></i></div></div>
    <div class="card stat"><b>${fmtNum(planned)}</b><span>ECTS im Plan</span></div></div>
  <div class="board">${Array.from({ length: semesterCount() + 1 }, (_, i) => i + 1).map((n) => {
    const list = state.courses.filter((c) => num(c.semester, 1) === n);
    return `<div class="sem${n === cur ? ' current' : ''}" data-sem="${n}"><h3>${n}. Semester</h3><span class="small muted">${termInfo(n)} · ${fmtNum(list.reduce((s, c) => s + num(c.ects), 0))} ECTS</span>
      ${list.map((c) => {
        const pre = prerequisiteMissing(c);
        return `<button class="module" draggable="true" data-act="edit-course" data-id="${esc(c.id)}" style="${colorVar(c.color)}">${c.status === 'bestanden' ? '✓ ' : c.status === 'laeuft' ? '● ' : ''}${esc(c.name)}<span>${fmtNum(num(c.ects))} ECTS${c.module ? ' · ' + esc(c.module) : ''}${c.grade ? ' · Note ' + esc(c.grade) : ''}</span>${pre ? `<span style="color:var(--warn)">! erst ${esc(pre.name)}</span>` : ''}</button>`;
      }).join('')}</div>`;
  }).join('')}</div>
  ${fun.badges()}
  <p class="small muted">Verbindlich ist der Studienplan im <a href="https://mtbl.univie.ac.at/storage/media/mtbl02/2025_2026/2025_2026_219.pdf" target="_blank" rel="noopener">Mitteilungsblatt</a>.</p>`;
};
