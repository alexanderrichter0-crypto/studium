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

  const next = exams.find((e) => e.date >= today());

  return `<div class="head"><div><h1>Semester</h1><p>${n}. Semester · ${termInfo(n)}</p></div>
    <div class="actions"><select data-semester aria-label="Semester wählen">${Array.from({ length: semesterCount() }, (_, i) => i + 1).map((i) => `<option value="${i}"${i === n ? ' selected' : ''}>${i}. Sem. · ${termInfo(i)}</option>`).join('')}</select>
    <button class="primary" data-act="add-course" data-id="${n}">+ Kurs</button></div></div>
  ${next ? `<a class="countdown mb" href="#exams" style="${colorVar(course(next.courseId)?.color)}">${thumb(next.courseId, 'count-img')}<span class="count-text"><small>Nächste Prüfung</small><b>${Math.max(0, diffDays(today(), next.date))}</b><em>${diffDays(today(), next.date) === 1 ? 'Tag' : 'Tage'} bis ${esc(course(next.courseId)?.name)}</em></span></a>` : ''}
  <div class="figures mb">
    <p><b>${fmtNum(ects)}</b><span>ECTS geplant von 30</span></p>
    <p><b>${fmtNum(ects * 25)}</b><span>Stunden Aufwand</span></p>
    <p><b>${fmtNum(passed)}</b><span>ECTS bestanden</span></p>
    <p><b>${exams.length}</b><span>Prüfungen</span></p></div>
  ${ects > 33 ? '<p class="chip warn mb">! Deutlich über 30 ECTS, plane das bewusst</p>' : ''}
  ${method.semester(list)}
  <div class="split"><div class="stack">
    <section class="card"><h2 class="day-head">Kurse</h2>${list.map((c) => `<div class="due" style="${colorVar(c.color)}">${thumb(c.id)}<span class="grow"><b>${esc(c.name)}</b><small>${fmtNum(num(c.ects))} ECTS · ${STATUS[c.status] || ''}</small></span><button data-act="edit-course" data-id="${esc(c.id)}">Bearbeiten</button></div>`).join('') || '<p class="empty">Noch nichts geplant.</p>'}
      ${others.length ? `<select data-pull="${n}" aria-label="Kurs in dieses Semester holen"><option value="">Kurs aus anderem Semester hierher holen …</option>${others.map((c) => `<option value="${esc(c.id)}">${c.semester}. Sem.: ${esc(c.name)}</option>`).join('')}</select>` : ''}</section>
    <section class="card"><h2>Wochenplan</h2>${slots.length ? `<div class="timetable">${WEEKDAYS.slice(0, 5).map((d, i) => `<div><b>${d}</b>${slots.filter((s) => s.day === i).sort((a, b) => a.start.localeCompare(b.start)).map((s) => `<div class="slot" style="${colorVar(s.c.color)}"><b>${esc(s.start)}${s.end ? '–' + esc(s.end) : ''}</b><br>${esc(s.c.name)}</div>`).join('')}</div>`).join('')}</div>` : '<p class="empty">Trag bei den Kursen Wochentermine ein, dann entsteht hier dein Stundenplan.</p>'}</section>
  </div>
  <section class="card"><h2 class="day-head small-head">Prüfungen</h2>${exams.map((e) => `<div class="due" style="${colorVar(course(e.courseId)?.color)}">${e.date ? dateBlock(e.date) : ''}<span class="grow"><b>${esc(course(e.courseId)?.name)}</b><small>${esc(e.title)}${e.date ? ' · ' + relDays(e.date) : ''}</small>${regChip(e)}</span></div>`).join('') || '<p class="empty">Keine.</p>'}</section></div>`;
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

  const sum = (list) => list.reduce((s, c) => s + num(c.ects), 0);
  const passed = passedEcts();
  const running = sum(state.courses.filter((c) => c.status === 'laeuft'));
  const open = Math.max(0, total - passed - running);
  const pct = (v) => Math.min(100, (v / total) * 100);

  return `<div class="head"><div><h1>Studium</h1><p>Module per Ziehen oder über Antippen in ein anderes Semester schieben</p></div>
    <div class="actions">${MY_PLAN.length ? `<button data-act="load-curriculum">Meinen Studienplan laden</button>` : ''}<button class="primary" data-act="add-course">+ Modul</button></div></div>
  <section class="ects mb">
    <div class="ects-main"><small>ECTS bestanden</small><p><b>${fmtNum(passed)}</b><span>von ${total}</span></p></div>
    <div class="ects-side"><b>${Math.round(pct(passed))} %</b><span>geschafft · noch ${fmtNum(Math.max(0, total - passed))} ECTS</span></div>
    <div class="ects-bar" role="img" aria-label="${fmtNum(passed)} bestanden, ${fmtNum(running)} laufen, ${fmtNum(open)} offen">
      <i class="done" style="width:${pct(passed)}%"></i><i class="run" style="width:${Math.min(pct(running), 100 - pct(passed))}%"></i><i class="rest"></i></div>
    <ul class="ects-key"><li class="done">bestanden <b>${fmtNum(passed)}</b></li><li class="run">läuft gerade <b>${fmtNum(running)}</b></li><li class="rest">offen <b>${fmtNum(open)}</b></li><li>im Plan <b>${fmtNum(planned)}</b></li></ul>
  </section>
  <div class="board">${Array.from({ length: semesterCount() + 1 }, (_, i) => i + 1).map((n) => {
    const list = state.courses.filter((c) => num(c.semester, 1) === n);
    const done = list.length && list.every((c) => c.status === 'bestanden');
    // jedes Semester bekommt das Bild eines anderen seiner Kurse, damit sich wenig wiederholt
    const art = list.length ? artUrl(list[(n - 1) % list.length].id) : '';
    const share = list.length ? (sum(list.filter((c) => c.status === 'bestanden')) / (sum(list) || 1)) * 100 : 0;
    return `<div class="sem${n === cur ? ' current' : ''}${done ? ' complete' : ''}" data-sem="${n}">
      <header${art ? ` style="background-image:url('${art}')"` : ''}><b>${n}</b>${n === cur ? '<em>jetzt</em>' : done ? '<em>✓ fertig</em>' : ''}</header>
      <div class="sem-info"><h3>${n}. Semester</h3><span>${termInfo(n)} · ${fmtNum(sum(list))} ECTS</span><i><u style="width:${share}%"></u></i></div>
      ${list.map((c) => {
        const pre = prerequisiteMissing(c);
        return `<button class="module ${c.status === 'bestanden' ? 'passed' : c.status === 'laeuft' ? 'running' : ''}" draggable="true" data-act="edit-course" data-id="${esc(c.id)}" style="${colorVar(c.color)}">${thumb(c.id)}<span class="grow">${esc(c.name)}<span>${fmtNum(num(c.ects))} ECTS${c.status === 'bestanden' ? ' · ✓ bestanden' : c.status === 'laeuft' ? ' · läuft' : ''}${c.grade ? ' · Note ' + esc(c.grade) : ''}</span>${pre ? `<span class="pre">! erst ${esc(pre.name)}</span>` : ''}</span></button>`;
      }).join('') || '<p class="empty">Noch frei. Zieh ein Modul hierher.</p>'}</div>`;
  }).join('')}</div>
  ${fun.badges()}
  <p class="small muted">Verbindlich ist der Studienplan im <a href="https://mtbl.univie.ac.at/storage/media/mtbl02/2025_2026/2025_2026_219.pdf" target="_blank" rel="noopener">Mitteilungsblatt</a>.</p>`;
};
