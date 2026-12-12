'use strict';
const CAL_CATS = { vorlesung: ['Vorlesungen', 0], pruefung: ['Prüfungen', 5], frist: ['Anmeldefristen', 2], arbeit: ['Arbeit', 7], lernen: ['Lernen', 1], podcast: ['Podcast', 4], privat: ['Privat', 6], frei: ['Ferien & Uni', 3] };
const HOUR_PX = 52;

const calPref = (() => { try { return JSON.parse(localStorage.getItem('study.cal')) || {}; } catch { return {}; } })();
const calUi = {
  month: today().slice(0, 7),
  selected: today(),
  view: calPref.view || (matchMedia('(max-width: 760px)').matches ? 'day' : 'week'),
  hidden: new Set(calPref.hidden || []),
  savePref() { try { localStorage.setItem('study.cal', JSON.stringify({ view: this.view, hidden: [...this.hidden] })); } catch { /* nur Komfort */ } },
  select(date) { this.selected = date; this.month = date.slice(0, 7); },
  step(dir) {
    if (!dir) return this.select(today());
    if (this.view === 'day') return this.select(addDays(this.selected, dir));
    if (this.view === 'week') return this.select(addDays(this.selected, 7 * dir));
    const d = toDate(`${this.month}-01`);
    d.setMonth(d.getMonth() + dir);
    this.select(`${iso(d).slice(0, 7)}-01`);
  },
};

/* Gespeicherte Termine, Prüfungen und Fristen (auch für die Heute-Ansicht) */
/* Lernplan als Kalendereinträge: wird live aus dem Planer berechnet, nichts gespeichert */
function planItems() {
  return planner.all().flatMap((p) => {
    const c = course(p.exam.courseId);
    if (!c) return [];
    return p.days.map((date) => {
      const min = Math.round(p.hoursOn(date) * 60);
      if (!min) return null;
      const topic = state.events.find((e) => e.prompt && e.date === date && e.course === c.id)?.title.replace(/^🎧 [^:]+: /, '');
      const n = Math.max(1, Math.round(min / (p.exam.minPerUnit || 1)));
      const unit = p.exam.unitLabel || 'Seiten';
      const amount = `${n} ${n === 1 ? unit.replace(/n$/, '') : unit} · ${min < 90 ? min + ' min' : fmtNum(min / 60) + ' h'}`;
      return { date, start: '', plan: true, cat: 'lernen', color: c.color, courseId: c.id, title: `📚 ${c.name.replace(/^(VO|UK|KU|UE) /, '')}${topic ? ': ' + topic : ''}`, location: amount };
    }).filter(Boolean);
  });
}

function calendarItems() {
  const items = state.events.map((e) => {
    const cat = e.prompt ? 'podcast' : CAL_CATS[e.cat] ? e.cat : (e.source === 'ical' ? 'vorlesung' : 'privat');
    return { ...e, cat, color: e.color ?? CAL_CATS[cat][1], eventId: e.id };
  });
  for (const e of state.exams) {
    const name = course(e.courseId)?.name || e.title;
    if (e.date) items.push({ date: e.date, start: e.time || '', title: `Prüfung: ${name}`, location: e.room, cat: 'pruefung', color: 5, examId: e.id });
    if (e.regStart) items.push({ date: e.regStart, title: `Anmeldung ab${e.regStartTime ? ' ' + e.regStartTime : ''}: ${name}`, cat: 'frist', color: 2, examId: e.id });
    if (e.regEnd) items.push({ date: e.regEnd, title: `Anmeldeschluss${e.regEndTime ? ' ' + e.regEndTime : ''}: ${name}`, cat: 'frist', color: 2, examId: e.id });
  }
  for (const m of MILESTONES) items.push({ date: m.date, title: m.title, cat: 'frist', color: 2, milestone: m.info });
  return [...planItems(), ...items].sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
}

/* Wochentermine der Kurse gelten nur in der Vorlesungszeit des aktuellen Semesters */
function inCurrentTerm(date) {
  const winter = termInfo(currentSemester()).startsWith('WS');
  const month = Number(date.slice(5, 7));
  const nearNow = Math.abs(diffDays(today(), date)) < 150;
  return nearNow && (winter ? [10, 11, 12, 1].includes(month) : [3, 4, 5, 6].includes(month));
}

/* Alle sichtbaren Einträge eines Tages: zusätzlich Arbeit und Wochentermine */
function itemsFor(date, all) {
  const list = all.filter((i) => i.date === date);
  for (const w of state.work) {
    if (date < w.from || (w.to && date > w.to) || (w.days.length && !w.days.includes(weekday(date)))) continue;
    list.push({ date, title: w.label, start: w.start || '', end: w.end || '', location: work.describe(w), cat: 'arbeit', color: 7, workId: w.id });
  }
  if (inCurrentTerm(date) && !state.events.some((e) => e.source === 'ical')) {
    for (const c of currentCourses()) for (const s of courseSlots(c)) {
      if (s.day === weekday(date)) list.push({ date, title: c.name, start: s.start, end: s.end, location: c.room, cat: 'vorlesung', color: c.color, courseId: c.id });
    }
  }
  return list.filter((i) => !calUi.hidden.has(i.cat)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
}

function eventForm(e = {}) {
  const v = { date: calUi.selected, cat: 'privat', ...e };
  openForm({
    title: e.id ? 'Termin bearbeiten' : 'Neuer Termin',
    fields: [
      { key: 'title', label: 'Titel', value: v.title, required: true, wide: true },
      { key: 'date', label: 'Datum', type: 'date', value: v.date, required: true },
      { key: 'cat', label: 'Kategorie', type: 'select', options: ['privat', 'lernen', 'vorlesung', 'arbeit'].map((k) => [k, CAL_CATS[k][0]]), value: v.cat },
      { key: 'start', label: 'von', type: 'time', value: v.start },
      { key: 'end', label: 'bis', type: 'time', value: v.end },
      { key: 'location', label: 'Ort', value: v.location, wide: true },
    ],
    onSave: (d) => { calUi.select(d.date); store.upsert('events', { source: 'manual', ...v, ...d }); },
    onDelete: e.id ? () => store.remove('events', e.id) : null,
  });
}

async function importIcs(file) {
  const events = ical.parse(await file.text());
  if (!events.length) return toast('Keine Termine in der Datei gefunden');
  state.events = [...state.events.filter((e) => e.source !== 'ical' || e.feed), ...events];
  store.save();
  toast(`${events.length} Uni-Termine importiert`);
}

const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const timeLabel = (i) => (i.start ? `${i.start}${i.end ? '–' + i.end : ''}` : 'ganztägig');

/* Eintrag als pastellfarbener Block; Klick öffnet das passende Formular */
const NOT_PLAN = ['vorlesung', 'arbeit', 'privat', 'frei'];
const onlyPlan = () => NOT_PLAN.every((k) => calUi.hidden.has(k));

/* Wohin ein Klick führt: zur passenden Seite; eigene Termine und Arbeitstage bleiben zum Bearbeiten */
function calTarget(i) {
  if (i.milestone) return ['milestone', i.date];
  if (i.prompt) return ['goto-podcast', i.eventId];
  if (i.plan) return ['goto-course', i.courseId + '|cards'];
  if (i.workId) return ['edit-work', i.workId];
  if (i.examId) return ['goto-course', state.exams.find((e) => e.id === i.examId)?.courseId + '|exam'];
  if (i.courseId) return ['goto-course', i.courseId + '|info'];
  if (i.source === 'manual') return ['edit-event', i.eventId];
  const c = feeds.courseFor(i.title);
  return c ? ['goto-course', c.id + '|info'] : ['cal-info', i.eventId];
}

function calBlock(i, style = '', cls = '') {
  const [act, id] = calTarget(i);
  return `<button class="block ${cls}" data-act="${act}" data-id="${esc(id)}" style="${colorVar(i.color)};${style}" title="${esc([i.title, timeLabel(i), i.location].filter(Boolean).join(' · '))}">
    <b>${esc(i.title)}</b><span>${esc([i.start ? timeLabel(i) : '', i.location].filter(Boolean).join(' · '))}</span></button>`;
}

/* Überlappende Termine nebeneinander legen */
function layoutDay(items) {
  const timed = items.filter((i) => i.start).map((i) => {
    const from = minutes(i.start);
    const to = i.end && minutes(i.end) > from ? minutes(i.end) : from + 60;
    return { i, from, to };
  }).sort((a, b) => a.from - b.from);
  let cluster = [];
  let end = -1;
  const flush = () => { const n = Math.max(0, ...cluster.map((x) => x.col)) + 1; cluster.forEach((x) => { x.cols = n; }); cluster = []; };
  for (const x of timed) {
    if (x.from >= end) flush();
    const used = new Set(cluster.filter((o) => o.to > x.from).map((o) => o.col));
    x.col = 0;
    while (used.has(x.col)) x.col++;
    cluster.push(x);
    end = Math.max(end, x.to);
  }
  flush();
  return timed;
}

function timeGrid(days, all) {
  const perDay = days.map((d) => ({ d, items: itemsFor(d, all) }));
  const timed = perDay.map((p) => layoutDay(p.items));
  const flat = timed.flat();
  const first = Math.min(8, ...flat.map((x) => Math.floor(x.from / 60)));
  const last = Math.max(20, ...flat.map((x) => Math.ceil(x.to / 60)));
  const hours = Array.from({ length: Math.min(24, last) - first }, (_, i) => first + i);
  const cols = `--days:${days.length}`;
  return `<div class="tg-scroll"><div class="tg${days.length > 1 ? ' week-view' : ''}" style="${cols}">
    <div class="tg-corner small muted">ganztägig</div>
    ${days.map((d) => `<button class="tg-head${d === today() ? ' today' : ''}${d === calUi.selected ? ' selected' : ''}" data-act="open-day" data-id="${d}">${WEEKDAYS[weekday(d)]} <b>${Number(d.slice(8))}</b></button>`).join('')}
    <div class="tg-corner"></div>
    ${perDay.map((p) => `<div class="tg-allday">${p.items.filter((i) => !i.start).map((i) => calBlock(i, '', 'flat')).join('')}</div>`).join('')}
    <div class="tg-hours">${hours.map((h) => `<div style="height:${HOUR_PX}px">${String(h).padStart(2, '0')}:00</div>`).join('')}</div>
    ${timed.map((list, n) => `<div class="tg-col${work.on(days[n])?.hours === 0 ? ' off' : ''}">
      ${hours.map((h) => `<button class="tg-slot" style="height:${HOUR_PX}px" data-act="cal-slot" data-id="${days[n]}|${h}" aria-label="Termin am ${fmtDate(days[n])} um ${h} Uhr anlegen"></button>`).join('')}
      ${list.map((x) => calBlock(x.i, `top:${((x.from / 60) - first) * HOUR_PX}px;height:${Math.max(24, ((x.to - x.from) / 60) * HOUR_PX - 3)}px;left:${(x.col / x.cols) * 100}%;width:calc(${100 / x.cols}% - 4px)`, 'timed')).join('')}
    </div>`).join('')}</div></div>`;
}

function monthCells() {
  const first = `${calUi.month}-01`;
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function monthGrid(all) {
  return `<div class="month">${WEEKDAYS.map((d) => `<div class="dow">${d}</div>`).join('')}
    ${monthCells().map((d) => {
      const list = itemsFor(d, all);
      const w = work.on(d);
      return `<button class="day${w ? (w.hours > 0 ? ' work' : ' work nofree') : ''}${d.startsWith(calUi.month) ? '' : ' other'}${d === today() ? ' today' : ''}${d === calUi.selected ? ' selected' : ''}" data-act="pick-day" data-id="${d}" aria-label="${fmtDate(d)}, ${list.length} Einträge">
        <span class="num">${Number(d.slice(8))}</span>${list.slice(0, 3).map((i) => `<span class="ev" style="${colorVar(i.color)}">${esc(i.title)}</span>`).join('')}${list.length > 3 ? `<span class="ev">+${list.length - 3}</span>` : ''}
        <span class="dots">${list.slice(0, 3).map((i) => `<span class="dot" style="${colorVar(i.color)}"></span>`).join('')}</span></button>`;
    }).join('')}</div>
    <h2 class="day-title">${fmtDate(calUi.selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    <div class="day-list">${itemsFor(calUi.selected, all).map((i) => calBlock(i, '', 'flat')).join('') || '<p class="empty">Keine Einträge.</p>'}</div>`;
}

function calTitle() {
  if (calUi.view === 'day') return fmtDate(calUi.selected, { weekday: 'long', day: 'numeric', month: 'long' });
  if (calUi.view === 'month') return fmtDate(`${calUi.month}-01`, { month: 'long', year: 'numeric' });
  const monday = addDays(calUi.selected, -weekday(calUi.selected));
  return `${fmtDate(monday, { day: 'numeric', month: 'short' })} – ${fmtDate(addDays(monday, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

views.calendar = () => {
  const all = calendarItems();
  const monday = addDays(calUi.selected, -weekday(calUi.selected));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const body = calUi.view === 'month' ? monthGrid(all) : timeGrid(calUi.view === 'week' ? week : [calUi.selected], all);

  return `<div class="head slim"><div><h1>Kalender</h1><p>${fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="actions"><button data-act="add-work">+ Arbeitstage</button><button class="primary" data-act="add-event">+ Termin</button></div></div>
  <div class="cal-layout">
    <aside class="card cal-side">
      <div class="mini">
        <div class="mini-head"><b>${fmtDate(`${calUi.month}-01`, { month: 'long', year: 'numeric' })}</b><span><button data-act="mini" data-id="-1" aria-label="Voriger Monat">‹</button><button data-act="mini" data-id="1" aria-label="Nächster Monat">›</button></span></div>
        <div class="mini-grid">${WEEKDAYS.map((d) => `<span class="muted">${d[0]}</span>`).join('')}
          ${monthCells().map((d) => `<button class="${d.startsWith(calUi.month) ? '' : 'other'}${d === today() ? ' today' : ''}${d === calUi.selected ? ' selected' : ''}" data-act="pick-day" data-id="${d}" aria-label="${fmtDate(d)}">${Number(d.slice(8))}</button>`).join('')}</div>
      </div>
      <h3 class="cats-title">Kategorien</h3>
      <button class="ics" data-act="cal-plan">${onlyPlan() ? 'Alles zeigen' : 'Nur Lernplan'}</button>
      <div class="cats">${Object.entries(CAL_CATS).map(([key, [label, color]]) => `<label style="${colorVar(color)}"><input type="checkbox" data-cat="${key}"${calUi.hidden.has(key) ? '' : ' checked'}><span class="dot"></span>${label}</label>`).join('')}</div>
      <button class="ics" data-act="feeds">Uni-Kalender verbinden</button>
      ${feeds.urls().length ? `<button class="ics" data-act="feed-sync">Jetzt aktualisieren</button>` : ''}
      <label class="btn ics">Uni-Kalender (.ics) importieren<input type="file" accept=".ics,text/calendar" hidden data-ics></label>
    </aside>
    <section class="card cal-main">
      <div class="cal-bar">
        <h2>${calTitle()}</h2>
        <div class="actions">
          <div class="segmented" role="group" aria-label="Ansicht">${[['day', 'Tag'], ['week', 'Woche'], ['month', 'Monat']].map(([v, l]) => `<button data-act="cal-view" data-id="${v}" aria-pressed="${calUi.view === v}">${l}</button>`).join('')}</div>
          <button data-act="cal-step" data-id="-1" aria-label="Zurück">‹</button><button data-act="cal-step" data-id="0">Heute</button><button data-act="cal-step" data-id="1" aria-label="Weiter">›</button>
        </div>
      </div>${body}
    </section>
  </div>`;
};
