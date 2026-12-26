'use strict';
/* Eigene Seite je Kurs mit Reitern: Infos, Unterlagen, Podcasts, Prüfung */
const coursePage = { id: '', tab: 'info', urls: [] };
const COURSE_TABS = [['info', 'Infos'], ['cards', 'Karten'], ['files', 'Unterlagen'], ['audio', 'Podcasts'], ['exam', 'Prüfung']];
const isAudio = (f) => /^audio\/|^video\/mp4$/.test(f.blob.type) || /\.(mp3|m4a|wav|aac|ogg|mp4)$/i.test(f.name);

/* Wo jede Folge stehen geblieben ist (nur Komfort, nur auf diesem Gerät) */
const audioPos = {
  all() { try { return JSON.parse(localStorage.getItem('study.pos')) || {}; } catch { return {}; } },
  set(id, t) { try { localStorage.setItem('study.pos', JSON.stringify({ ...this.all(), [id]: t })); } catch { /* egal */ } },
};

function courseInfo(c) {
  const safeLink = (u) => (/^https:\/\//.test(u || '') ? u : '');
  const slots = courseSlots(c).map((s) => `${WEEKDAYS[s.day]} ${s.start}${s.end ? '–' + s.end : ''}`).join(', ');
  const next = state.events.filter((e) => e.cat === 'vorlesung' && e.date >= today() && feeds.courseFor(e.title)?.id === c.id)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 4);
  const facts = [['Vortragende', c.lecturer], ['Hörsaal', c.room], ['Wochentermine', slots], ['ECTS', fmtNum(num(c.ects))], ['Status', STATUS[c.status]]].filter(([, v]) => v);
  const links = [['iCloud-Ordner', c.icloud], ['u:find', c.ufind], ['Moodle', c.moodle]].filter(([, u]) => safeLink(u));
  return `<div class="split"><section class="card"><h2>Infos</h2>
      ${facts.map(([k, v]) => `<div class="row"><span class="grow muted">${k}</span><span>${esc(v)}</span></div>`).join('')}
      <div class="actions">${links.map(([l, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${l} ↗</a>`).join('')}
        <button data-act="edit-course" data-id="${esc(c.id)}">Infos bearbeiten</button></div></section>
    <div class="stack"><section class="card"><h2>Nächste Vorlesungen</h2>${next.map((e) => `<div class="row"><span class="grow">${fmtDate(e.date)}</span><span class="small muted">${esc([e.start + (e.end ? '–' + e.end : ''), e.location].filter(Boolean).join(' · '))}</span></div>`).join('') || '<p class="empty">Keine im Uni-Kalender.</p>'}</section>
      <section class="card"><h2>Notizen</h2>${c.notes ? `<p style="white-space:pre-wrap">${esc(c.notes)}</p>` : '<p class="empty">Noch nichts. Über „Infos bearbeiten“ eintragen.</p>'}</section></div></div>`;
}

function courseFiles(c, audio) {
  return `<section class="card"><h2>${audio ? 'Podcasts' : 'Unterlagen'}</h2><div id="files"><p class="empty">Lädt …</p></div>
    <label class="btn primary">${audio ? '+ Audio hochladen' : '+ Dateien ablegen'}<input type="file" multiple hidden data-upload="${esc(c.id)}"${audio ? ' accept="audio/*,video/mp4,.m4a,.mp3,.wav"' : ''}></label>
    <p class="small muted">${audio ? 'Zum Beispiel die Audio-Zusammenfassung aus Gemini: dort herunterladen, hier hochladen. ' : ''}Dateien werden mit deinen Geräten abgeglichen, höchstens 50 MB je Datei.</p></section>`;
}

function courseDetail(c) {
  if (coursePage.id !== c.id) Object.assign(coursePage, { id: c.id, tab: 'info' });
  const tab = coursePage.tab;
  const exams = state.exams.filter((e) => e.courseId === c.id);
  if (tab === 'files' || tab === 'audio') queueMicrotask(() => renderFiles(c.id));
  const body = tab === 'info' ? method.box(c.id) + courseInfo(c)
    : tab === 'cards' ? cards.panel(c.id)
    : tab === 'exam' ? `<div class="grid">${exams.map(examCard).join('') || '<section class="card"><p class="empty">Keine Prüfung eingetragen.</p></section>'}</div>`
      : courseFiles(c, tab === 'audio');
  return `<div class="head"><div><p><a href="#courses">← Alle Kurse</a></p><h1 style="${colorVar(c.color)}"><span class="dot"></span> ${esc(c.name)}</h1>
      <p>${fmtNum(num(c.ects))} ECTS · ${c.semester}. Semester · ${STATUS[c.status] || ''}</p></div>
    <div class="actions"><button class="primary" data-act="add-exam" data-id="${esc(c.id)}">+ Prüfung</button></div></div>
    <div class="segmented" role="group" aria-label="Bereich" style="margin-bottom:16px">${COURSE_TABS.map(([k, l]) => `<button data-act="course-tab" data-id="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
    ${body}`;
}

async function renderFiles(courseId) {
  let list;
  try { list = await files.list(courseId); }
  catch { list = null; }
  const el = $('#files');
  if (!el || !location.hash.endsWith(courseId)) return;
  if (!list) { el.innerHTML = '<p class="empty">Dateispeicher ist in diesem Browser nicht verfügbar.</p>'; return; }
  const audio = coursePage.tab === 'audio';
  list = list.filter((f) => isAudio(f) === audio);
  coursePage.urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  el.innerHTML = list.map((f) => `<div class="row"><span class="grow">${esc(f.name)}<br><span class="small muted">${fmtNum(f.size / 1048576)} MB · ${fmtDate(f.added)}</span></span>
    ${audio ? `<select data-rate="${esc(f.id)}" aria-label="Tempo" style="width:auto">${[1, 1.25, 1.5, 2].map((r) => `<option value="${r}">${fmtNum(r)}×</option>`).join('')}</select>` : `<button data-open="${esc(f.id)}">Öffnen</button>`}
    <button class="danger" data-drop="${esc(f.id)}" aria-label="Datei löschen">✕</button></div>
    ${audio ? `<audio controls preload="metadata" data-audio="${esc(f.id)}" style="width:100%;margin:4px 0 14px"></audio>` : ''}`).join('')
    || emptyPic(audio ? 'hund' : 'korb', audio ? 'Noch keine Podcasts.' : 'Noch keine Dateien.');

  $$('[data-audio]', el).forEach((a) => {
    const f = list.find((x) => x.id === a.dataset.audio);
    const url = URL.createObjectURL(f.blob);
    coursePage.urls.push(url);
    a.src = url;
    a.onloadedmetadata = () => { const t = audioPos.all()[f.id]; if (t < a.duration - 5) a.currentTime = t; };
    a.ontimeupdate = () => { if (a.currentTime > 1) audioPos.set(f.id, a.currentTime); };
    a.onplay = () => $$('audio', el).forEach((o) => { if (o !== a) o.pause(); });
  });
  $$('[data-rate]', el).forEach((s) => s.onchange = () => { $(`[data-audio="${s.dataset.rate}"]`, el).playbackRate = Number(s.value); });
  $$('[data-open]', el).forEach((b) => b.onclick = () => {
    const f = list.find((x) => x.id === b.dataset.open);
    const url = URL.createObjectURL(f.blob);
    const a = Object.assign(document.createElement('a'), { href: url });
    // Nur harmlose Typen anzeigen; alles andere (z. B. HTML) wird heruntergeladen
    if (/^(application\/pdf|image\/(png|jpe?g|gif|webp))$/.test(f.blob.type)) a.target = '_blank'; else a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  $$('[data-drop]', el).forEach((b) => b.onclick = async () => {
    if (!await ask('Datei löschen?', 'Löschen')) return;
    await files.remove(b.dataset.drop);
    renderFiles(courseId);
  });
}
