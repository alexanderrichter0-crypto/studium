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
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

views.today = () => {
  const now = today();
  const s = state.settings;
  const plans = planner.all();
  const status = planner.status();
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';

  const events = calendarItems().filter((i) => i.date === now && !i.plan);
  const hasIcal = state.events.some((e) => e.source === 'ical');
  const slots = hasIcal ? [] : currentCourses().flatMap((c) => courseSlots(c).filter((sl) => sl.day === weekday(now))
    .map((sl) => ({ title: c.name, start: sl.start, end: sl.end, color: c.color, location: c.room })));
  const dayItems = [...events, ...slots].sort((a, b) => (a.start || '').localeCompare(b.start || ''));

  const regOpen = state.exams.filter((e) => !e.registered && e.regStart && e.regStart <= now && e.regEnd >= now);
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i)).map((d) => ({ d, h: planner.hoursOn(d, plans) }));
  const maxH = Math.max(num(s.hoursPerDay, 4), ...week.map((w) => w.h));
  const streak = planner.streak();
  const total = num(s.targetEcts, 180) || 180;
  const empty = !state.courses.length;

  return `<div class="head"><div><h1>${greet}${s.name ? ', ' + esc(s.name) : ''}</h1><p>${fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="actions">${status ? `<span class="chip ${status.cls}">${status.icon} ${status.label}</span>` : ''}${streak ? `<span class="chip">🔥 ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge</span>` : ''}</div></div>
  ${empty ? `<section class="card mb"><h2>Los geht's</h2><p class="muted">Noch ist alles leer. Lege deinen ersten Kurs an.</p>
    <div class="actions">${MY_PLAN.length ? `<button class="primary" data-act="load-curriculum">Meinen Studienplan laden</button>` : ''}<button data-act="add-course">Kurs selbst anlegen</button></div></section>` : ''}
  ${regOpen.map((e) => `<section class="card mb"><div class="row"><span class="grow"><span class="chip warn">! Anmeldung offen</span><br><b>${esc(e.title)}</b> ${esc(course(e.courseId)?.name || '')}<br><span class="small muted">bis ${fmtDate(e.regEnd)} (${relDays(e.regEnd)}), in u:space anmelden</span></span><button data-act="registered" data-id="${esc(e.id)}">Angemeldet ✓</button></div></section>`).join('')}
  <div class="split"><div class="stack">
    ${(() => { const due = [...new Set(state.cards.map((c) => c.courseId))].filter(course).map((id) => ({ id, t: cards.today(id) })).filter((x) => x.t.due.length + x.t.fresh.length); return due.length ? `<section class="card"><h2>Karten für heute</h2>${due.map((x) => `<div class="row" style="${colorVar(course(x.id).color)}"><span class="bar-v"></span><span class="grow"><b>${esc(course(x.id).name)}</b><br><span class="small muted">${x.t.due.length + x.t.fresh.length} Karten</span></span><button class="primary" data-act="study" data-id="${esc(x.id)}">Lernen</button></div>`).join('')}</section>` : ''; })()}
    <section class="card"><h2>Heute lernen</h2>
      ${work.on(now) ? `<p class="chip warn">${esc(work.on(now).label)}: ${work.describe(work.on(now))}</p>` : ''}
      ${plans.filter((p) => p.quotaToday > 0 || p.loggedToday > 0).map((p) => {
        const c = course(p.exam.courseId);
        const doneToday = p.openToday === 0;
        return `<div class="row" style="${colorVar(c?.color)}"><span class="bar-v"></span><span class="grow"><b>${esc(c?.name || p.exam.title)}</b><br>
          <span class="small muted">${doneToday ? 'Tagesziel erreicht' : `${fmtNum(p.openToday)} ${esc(p.exam.unitLabel || 'Seiten')} offen`} · Prüfung ${relDays(p.exam.date)}</span></span>
          <span class="actions"><input type="checkbox" class="switch big" data-goal="${esc(p.exam.id)}"${doneToday ? ' checked disabled' : ''} aria-label="Tagesziel erledigt">
          <button data-act="log-custom" data-id="${esc(p.exam.id)}" aria-label="Andere Menge eintragen">+</button></span></div>`;
      }).join('') || `<p class="empty">${planner.isRest(now) && plans.length ? 'Heute ist nichts eingeplant.' : 'Kein Pensum. Lege eine Prüfung mit Stoffmenge an, dann verteilt die App den Stoff auf die Tage.'}</p>`}
    </section>
    <section class="card"><h2>Nächste 7 Tage (Lernstunden)</h2>
      <div class="week">${week.map((w) => `<div title="${fmtDate(w.d)}: ${fmtNum(w.h)} h"><div class="col"><span class="small">${w.h ? fmtNum(w.h) : ''}</span><i style="height:${(w.h / maxH) * 90}px"></i></div><span class="small muted">${WEEKDAYS[weekday(w.d)]}</span></div>`).join('')}</div>
    </section>
  </div><div class="stack">
    ${fun.streakCard()}
    <section class="card"><div class="hero">${ring(passedEcts() / total, 'Studienfortschritt')}<div><h2>Studienfortschritt</h2><span class="muted">${fmtNum(passedEcts())} von ${total} ECTS</span></div></div></section>
    <section class="card"><h2>Termine heute</h2>
      ${dayItems.map((i) => `<div class="row" style="${colorVar(i.color ?? 4)}"><span class="bar-v"></span><span class="grow">${esc(i.title)}<br><span class="small muted">${esc([i.start && `${i.start}${i.end ? '–' + i.end : ''}`, i.location].filter(Boolean).join(' · ') || 'ganztägig')}</span></span></div>`).join('') || '<p class="empty">Nichts eingetragen.</p>'}
    </section>
    <section class="card"><h2>Als Nächstes</h2>
      ${deadlines().slice(0, 5).map((d) => `<div class="row" style="${colorVar(d.c?.color)}"><span class="bar-v"></span><span class="grow"><b>${d.what}</b><br><span class="small muted">${esc(d.name)}</span></span><span class="chip">${relDays(d.date)}</span></div>`).join('') || '<p class="empty">Keine Fristen.</p>'}
    </section>
  </div></div>`;
};
