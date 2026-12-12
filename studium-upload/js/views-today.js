'use strict';
const views = {};

const ring = (pct, label) => {
  const r = 45;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return `<svg class="ring" viewBox="0 0 104 104" role="img" aria-label="${esc(label)}"><circle class="track" cx="52" cy="52" r="${r}"/>
    ${p > 0 ? `<circle class="value" cx="52" cy="52" r="${r}" stroke-dasharray="${c * p} ${c}" transform="rotate(-90 52 52)"/>` : ''}
    <text x="52" y="52">${Math.round(p * 100)}%</text></svg>`;
};

/* Kursbild und Datumsblock, auf mehreren Seiten verwendet */
const artUrl = (id) => new URL(`img/art/${artName(id)}.jpg`, location.href).href;
const thumb = (id, cls = '') => `<span class="thumb ${cls}" style="background-image:url('${artUrl(id)}')" aria-hidden="true"></span>`;
const dateBlock = (date) => `<span class="datebox"><b>${Number(date.slice(8))}</b><small>${fmtDate(date, { month: 'short' })}</small></span>`;

const passedEcts = () => state.courses.filter((c) => c.status === 'bestanden').reduce((s, c) => s + num(c.ects), 0);

/* Nächste Fristen: Anmeldebeginn, Anmeldeende, Prüfung */
function deadlines() {
  const now = today();
  const out = [];
  for (const e of state.exams) {
    const c = course(e.courseId);
    const name = `${e.title}${c ? ' · ' + c.name : ''}`;
    if (!e.registered && e.regStart >= now) out.push({ date: e.regStart, what: 'Anmeldung öffnet', name, e, c });
    if (!e.registered && e.regEnd >= now) out.push({ date: e.regEnd, what: 'Anmeldeschluss', name, e, c });
    if (e.date >= now) out.push({ date: e.date, what: 'Prüfung', name, e, c });
  }
  for (const m of MILESTONES) if (m.date >= now) out.push({ date: m.date, what: m.title, name: m.info });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* Wochenleiste: sieben Tage ab heute, Punkte in den Kursfarben, Antippen öffnet den Tag im Kalender */
function weekStrip(now) {
  const all = calendarItems();
  return `<div class="strip mb">${Array.from({ length: 7 }, (_, i) => addDays(now, i)).map((d) => {
    const colors = [...new Set(all.filter((x) => x.date === d && (x.plan || x.cat === 'pruefung')).map((x) => x.color))].slice(0, 3);
    return `<button data-act="day-jump" data-id="${d}" class="${d === now ? 'now' : ''}" aria-label="${fmtDate(d)}"><small>${WEEKDAYS[weekday(d)]}</small><b>${Number(d.slice(8))}</b>
      <span>${colors.map((c) => `<i style="${colorVar(c)}"></i>`).join('')}</span></button>`;
  }).join('')}</div>`;
}

/* Der Tagesablauf: Podcast, Lernpensum, Karten und Termine in einer Liste */
function dayPlan(now, plans, dayItems) {
  const out = [];
  for (const e of state.events.filter((x) => x.prompt && x.date === now)) {
    out.push({ kind: 'podcast', icon: 'podcast', color: 4, time: 'früh', title: e.title.replace(/^🎧 /, ''), sub: 'Überblick beim Gassigehen: achte auf die zwei Fragen',
      action: `<button data-act="goto-podcast" data-id="${esc(e.id)}">Öffnen</button>` });
  }
  for (const p of plans.filter((x) => x.quotaToday > 0 || x.loggedToday > 0)) {
    const c = course(p.exam.courseId);
    const done = p.openToday === 0;
    const unit = p.exam.unitLabel || 'Seiten';
    out.push({ courseId: c?.id, kind: 'learn', icon: 'M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zm0 0v13', color: c?.color, done, time: 'lernen', title: c?.name || p.exam.title,
      sub: `${done ? 'Tagesziel erreicht' : `${fmtNum(p.openToday)} ${unit} offen`} · Prüfung ${relDays(p.exam.date)}`,
      action: `<button data-act="log-custom" data-id="${esc(p.exam.id)}" aria-label="Andere Menge eintragen">+</button><input type="checkbox" class="switch big" data-goal="${esc(p.exam.id)}"${done ? ' checked disabled' : ''} aria-label="Tagesziel erledigt">` });
  }
  const learning = cards.learning();
  const recap = [];
  for (const id of [...new Set(state.cards.map((c) => c.courseId))].filter(course)) {
    const t = cards.today(id);
    const n = t.due.length + t.fresh.length;
    if (!t.subject) recap.push(...t.due);
    else if (n) out.push({ courseId: id, kind: 'cards', icon: 'M7 7h13v13H7zM4 17V4h13', color: course(id).color, time: 'Karten', title: course(id).name, sub: `${n} ${n === 1 ? 'Karte' : 'Karten'}${learning.planned ? ' zum Stoff von heute' : ''} · ${t.due.length} wiederholen, ${t.fresh.length} neu`,
      action: `<button class="primary" data-act="study" data-id="${esc(id)}">Lernen</button>` });
  }
  if (recap.length && learning.day) out.push({ kind: 'recap', icon: 'cards', color: 4, time: 'Recap', title: 'Kurz wiederholen', sub: `${recap.length} ${recap.length === 1 ? 'Karte' : 'Karten'} von früheren Lerntagen`,
    action: '<button data-act="recap">Starten</button>' });
  const tonight = evening.count();
  if (tonight) out.push({ kind: 'evening', icon: 'evening', color: 4, time: 'abends', title: 'Abendrunde', sub: `Noch einmal abrufen, was heute dran war · ${tonight} ${tonight === 1 ? 'Karte' : 'Karten'}`,
    action: '<button class="primary" data-act="evening">Starten</button>' });
  for (const i of dayItems) {
    out.push({ kind: 'event', icon: i.cat === 'pruefung' ? 'M9 11l3 3 8-8M20 12v7H4V5h11' : 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', color: i.color ?? 4, time: i.start || 'Tag', title: i.title,
      sub: [i.start && `${i.start}${i.end ? '–' + i.end : ''}`, i.location].filter(Boolean).join(' · ') || 'ganztägig', action: '' });
  }
  return out;
}

/* Ein Vorschlag, womit man jetzt weitermacht */
function nextStep(list, plans, hour) {
  const podcast = list.find((x) => x.kind === 'podcast');
  if (podcast && hour < 11) return { text: `Starte mit dem Podcast: ${podcast.title}`, action: podcast.action };
  const night = list.find((x) => x.kind === 'evening');
  if (night && hour >= 18) return { text: 'Zeit für die Abendrunde: noch einmal abrufen, was heute dran war.', action: night.action };
  const learn = list.find((x) => x.kind === 'learn' && !x.done);
  if (learn) return { text: `Als Nächstes ${learn.title}: ${learn.sub}.`, action: '' };
  const deck = list.find((x) => x.kind === 'cards');
  if (deck) return { text: `Noch ${deck.sub.split(' · ')[0]} in ${deck.title}.`, action: deck.action };
  if (list.some((x) => x.kind === 'learn')) return { text: 'Für heute ist alles erledigt. Gönn dir die Pause.', action: '' };
  const recap = list.find((x) => x.kind === 'recap');
  if (recap) return { text: `Noch ${recap.sub}.`, action: recap.action };
  const first = [...plans.flatMap((p) => p.days), ...state.events.filter((e) => e.prompt).map((e) => e.date)].sort().find((d) => d > today());
  return { text: first ? `Heute ist nichts geplant. Weiter geht es am ${fmtDate(first, { weekday: 'long', day: 'numeric', month: 'long' })}.` : 'Lege eine Prüfung mit Stoffmenge an, dann entsteht dein Lernplan.', action: '' };
}

views.today = () => {
  const now = today();
  const s = state.settings;
  const plans = planner.all();
  const status = planner.status();
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';

  const events = calendarItems().filter((i) => i.date === now && !i.plan && !i.prompt);
  const hasIcal = state.events.some((e) => e.source === 'ical');
  const slots = hasIcal ? [] : currentCourses().flatMap((c) => courseSlots(c).filter((sl) => sl.day === weekday(now))
    .map((sl) => ({ title: c.name, start: sl.start, end: sl.end, color: c.color, location: c.room })));
  const dayItems = [...events, ...slots].sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const list = dayPlan(now, plans, dayItems);
  const next = nextStep(list, plans, hour);

  const regOpen = state.exams.filter((e) => !e.registered && e.regStart && e.regStart <= now && e.regEnd >= now);
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i)).map((d) => ({ d, h: planner.hoursOn(d, plans) }));
  const maxH = Math.max(num(s.hoursPerDay, 4), ...week.map((w) => w.h));
  const streak = planner.streak();
  const total = num(s.targetEcts, 180) || 180;
  const empty = !state.courses.length;

  return `<div class="head"><div><h1>${greet}${s.name ? ', ' + esc(s.name) : ''}</h1><p>${fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="actions">${status ? `<span class="chip ${status.cls}">${status.icon} ${status.label}</span>` : ''}${streak ? `<span class="chip">🔥 ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge</span>` : ''}</div></div>
  ${empty ? `<section class="card mb"><h2>Los geht's</h2><p class="muted">Noch ist alles leer. Lege deinen ersten Kurs an.</p>
    <div class="actions">${MY_PLAN.length ? `<button class="primary" data-act="load-curriculum">Meinen Studienplan laden</button>` : ''}<button data-act="add-course">Kurs selbst anlegen</button></div></section>` : weekStrip(now)}
  ${regOpen.map((e) => `<section class="card mb"><div class="row"><span class="grow"><span class="chip warn">! Anmeldung offen</span><br><b>${esc(e.title)}</b> ${esc(course(e.courseId)?.name || '')}<br><span class="small muted">bis ${fmtDate(e.regEnd)} (${relDays(e.regEnd)}), in u:space anmelden</span></span><button data-act="registered" data-id="${esc(e.id)}">Angemeldet ✓</button></div></section>`).join('')}
  <div class="split"><div class="stack">
    ${empty ? '' : `<section class="card tip"><div class="grow"><b>Dein nächster Schritt</b><p>${esc(next.text)}</p></div>${next.action}</section>`}
    ${empty ? '' : method.tip()}
    <section class="card"><h2 class="day-head">Dein Tag</h2>
      ${work.on(now) ? `<p class="chip warn">${esc(work.on(now).label)}: ${work.describe(work.on(now))}</p>` : ''}
      ${list.length ? `<ol class="timeline">${list.map((x) => `<li class="${x.done ? 'done' : ''}" style="${colorVar(x.color)}"><span class="when">${esc(x.time)}</span>${x.courseId ? thumb(x.courseId, 'pill') : `<span class="pill" aria-hidden="true">${icon(x.icon)}</span>`}
        <span class="what"><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span><span class="do">${x.action}</span></li>`).join('')}</ol>` : '<p class="empty">Heute ist nichts eingeplant.</p>'}
    </section>
    <section class="card"><h2>Nächste 7 Tage (Lernstunden)</h2>
      <div class="week">${week.map((w) => `<div title="${fmtDate(w.d)}: ${fmtNum(w.h)} h"><div class="col"><span class="small">${w.h ? fmtNum(w.h) : ''}</span><i style="height:${(w.h / maxH) * 90}px"></i></div><span class="small muted">${WEEKDAYS[weekday(w.d)]}</span></div>`).join('')}</div>
    </section>
  </div><div class="stack">
    ${fun.streakCard()}
    <section class="card"><div class="hero">${ring(passedEcts() / total, 'Studienfortschritt')}<div><h2>Studienfortschritt</h2><span class="muted">${fmtNum(passedEcts())} von ${total} ECTS</span></div></div></section>
    <section class="card"><h2 class="day-head small-head">Als Nächstes</h2>
      ${deadlines().slice(0, 5).map((d) => `<div class="due" style="${colorVar(d.c?.color)}">${dateBlock(d.date)}<span class="grow"><b>${d.what}</b><small>${esc(d.c?.name || d.name)}</small></span><span class="count">${relDays(d.date)}</span></div>`).join('') || '<p class="empty">Keine Fristen.</p>'}
    </section>
  </div></div>`;
};
