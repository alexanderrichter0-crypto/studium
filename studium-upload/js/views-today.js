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
