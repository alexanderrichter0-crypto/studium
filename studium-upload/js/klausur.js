'use strict';
/* Probeprüfungen: Aufgaben sind Karten mit dem Feld „mock“ (Name der Prüfung) und „pos“ (Reihenfolge).
   Alle Fragen am Stück mit Uhr, danach Ergebnis, Lösungen und die Schwächen je Kapitel. */
const mocks = {
  LEAD: 5, // so viele Tage vorher stehen sie oben auf der Startseite
  KEY: 'study.mock',
  MIN: { 'plan-mark1': 1, 'plan-kore': 5, 'plan-prod1': 2.5 }, // Richtzeit je Frage in Minuten
  r: null,

  list(courseId) {
    const out = new Map();
    for (const c of state.cards) if (c.mock && c.courseId === courseId) out.set(c.mock, [...(out.get(c.mock) || []), c]);
    return [...out].map(([name, tasks]) => [name, tasks.sort((a, b) => a.pos - b.pos)]).sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true }));
  },
  minutes(courseId, n) { return Math.max(5, Math.round(n * (this.MIN[courseId] || 2) / 5) * 5); },
  hot(e) { return !!e.date && diffDays(today(), e.date) <= this.LEAD && this.list(e.courseId).length > 0; },
  saved() { try { return JSON.parse(localStorage.getItem(this.KEY)) || null; } catch { return null; } },
  keep() { try { if (this.r) localStorage.setItem(this.KEY, JSON.stringify(this.r)); else localStorage.removeItem(this.KEY); } catch { /* ohne Speicher geht nur das Fortsetzen nicht */ } },

  rows(e) {
    const list = this.list(e.courseId);
    if (!list.length) return '';
    const open = this.saved();
    return `<div class="mocks">${list.map(([name, tasks]) => {
      const tries = e.mocks?.[name] || [];
      const going = open && open.exam === e.id && open.name === name && !open.done;
      return `<div class="row"><span class="grow"><b>${esc(name)}</b><small>${tasks.length} Fragen, etwa ${this.minutes(e.courseId, tasks.length)} Minuten${tries.length ? ` · zuletzt ${tries.at(-1).pct} %, Bestwert ${Math.max(...tries.map((t) => t.pct))} %` : ''}</small></span>
        <button class="${going || !tries.length ? 'primary' : ''}" data-act="mock" data-id="${esc(`${e.id}|${name}`)}">${going ? 'Weiter' : tries.length ? 'Nochmal' : 'Starten'}</button></div>`;
    }).join('')}</div>`;
  },
  section(e) {
    const rows = this.rows(e);
    if (!rows) return '';
    const hot = this.hot(e);
    return `<section class="card has-pic mb${hot ? ' mock-hot' : ''}" style="${colorVar(course(e.courseId).color)}">${pic('sanduhr', 'corner')}<h2 class="day-head">Probeprüfungen</h2>
      <p class="muted small">${hot ? 'Jetzt ist die beste Zeit dafür: am Stück rechnen, danach nur die Fehler üben.' : `Heb sie dir ruhig auf. ${this.LEAD} Tage vor der Prüfung stehen sie ganz oben.`}</p>${rows}</section>`;
  },

  open(examId, name) {
    const e = state.exams.find((x) => x.id === examId);
    const tasks = (this.list(e.courseId).find(([n]) => n === name) || [])[1];
    if (!tasks) return;
    const old = this.saved();
    this.r = old && old.exam === examId && old.name === name && !old.done ? old
      : { exam: examId, name, left: this.minutes(e.courseId, tasks.length) * 60, done: false, a: {}, order: Object.fromEntries(tasks.filter((t) => t.options).map((t) => [t.id, t.options.length === 2 ? [0, 1] : study.shuffle(t.options.map((_, i) => i))])) };
    study.close();
    const el = document.createElement('div');
    el.className = 'study mock';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', name);
    el.style.cssText = colorVar(course(e.courseId).color);
    document.body.append(el);
    document.body.classList.add('studying');
    this.timer = setInterval(() => this.tick(), 1000);
    this.draw();
    $('[data-m="close"]', el).focus();
  },
  tasks() { return state.cards.filter((c) => c.mock === this.r.name && c.courseId === this.exam().courseId).sort((a, b) => a.pos - b.pos); },
  exam() { return state.exams.find((x) => x.id === this.r.exam); },
  clock() { const s = Math.abs(this.r.left); return `${this.r.left < 0 ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
  tick() {
    if (!this.r || this.r.done || document.hidden) return;
    this.r.left--;
    if (this.r.left % 5 === 0) this.keep();
    const el = $('.mock .clock');
    if (!el) return;
    el.textContent = this.clock();
    el.classList.toggle('late', this.r.left < 0);
    if (this.r.left === 0) toast('Die Richtzeit ist um. Du kannst in Ruhe fertig machen.');
  },
  answered(t) { const a = this.r.a[t.id]; return t.options ? a?.pick !== undefined : !!a?.text?.trim(); },
  /* true, false oder null, solange eine offene Aufgabe noch nicht selbst bewertet ist */
  right(t) { const a = this.r.a[t.id]; return t.options ? !!t.options[a?.pick]?.ok : a?.ok ?? null; },

  task(t, i) {
    const r = this.r;
    const a = r.a[t.id] || {};
    const ok = r.done ? this.right(t) : null;
    const opts = t.options && (r.order[t.id] || t.options.map((_, k) => k)).map((k, n) => {
      const o = t.options[k];
      const cls = r.done ? (o.ok ? 'right' : a.pick === k ? 'wrong' : '') : a.pick === k ? 'picked' : '';
      return `<button class="option ${cls}" data-pick="${k}" aria-pressed="${a.pick === k}"${r.done ? ' disabled' : ''}><b>${t.options.length === 2 ? '' : String.fromCharCode(65 + n)}</b><span>${cards.html(o.t)}</span></button>`;
    }).join('');
    return `<article class="task${ok === true ? ' ok' : ok === false ? ' no' : ''}" data-task="${esc(t.id)}"><p class="nr">Aufgabe ${i + 1}${r.done ? ` · ${esc(t.topic)}` : ''}</p><p class="q">${cards.html(t.front)}</p>
      ${opts ? `<div class="options${t.options.length === 2 ? ' tf' : ''}">${opts}</div>` : r.done ? `<p class="own-answer">${a.text?.trim() ? `Deine Antwort:\n${esc(a.text)}` : 'Keine Antwort eingetragen'}</p>` : `<textarea aria-label="Antwort zu Aufgabe ${i + 1}" placeholder="Soll … AN Haben …">${esc(a.text || '')}</textarea>`}
      ${r.done ? `<div class="back">${cards.html(t.back)}</div>${t.options ? '' : `<div class="actions"><button data-own="1" aria-pressed="${a.ok === true}" class="${a.ok === true ? 'primary' : ''}">Hatte ich richtig</button><button data-own="0" aria-pressed="${a.ok === false}" class="${a.ok === false ? 'primary' : ''}">War falsch</button></div>`}` : ''}</article>`;
  },
  result(tasks) {
    const open = tasks.filter((t) => this.right(t) === null).length;
    const hits = tasks.filter((t) => this.right(t)).length;
    const weak = new Map();
    for (const t of tasks) if (this.right(t) === false) weak.set(t.topic, (weak.get(t.topic) || 0) + 1);
    const top = [...weak].sort((a, b) => b[1] - a[1]).slice(0, 4);
    return `<section class="card result"><p><b>${Math.round(hits / tasks.length * 100)} %</b></p><p>${hits} von ${tasks.length} richtig${open ? `. ${open} ${open === 1 ? 'Aufgabe wartet' : 'Aufgaben warten'} noch: Vergleiche unten selbst mit der Lösung.` : ''}</p>
      ${top.length ? `<p class="small muted">Hier lohnt sich eine Runde: ${top.map(([n, k]) => `${esc(n)} (${k})`).join(', ')}</p>` : ''}</section>`;
  },
  draw() {
    const el = $('.study.mock');
    if (!el || !this.r) return;
    const r = this.r;
    const tasks = this.tasks();
    const wrong = r.done ? tasks.filter((t) => this.right(t) === false).length : 0;
    const top = $('.sheet-body', el)?.scrollTop || 0;
    el.style.setProperty('--mood', r.done ? tasks.filter((t) => this.right(t)).length / tasks.length : 0);
    el.innerHTML = `<header><button data-m="close" aria-label="Schließen">✕</button><b>${esc(`${course(this.exam().courseId).name}: ${r.name}`)}</b>${r.done ? '' : `<span class="clock${r.left < 0 ? ' late' : ''}">${this.clock()}</span>`}</header>
      <div class="sheet-body"><div class="sheet-in">${r.done ? `<div class="mock-result">${this.result(tasks)}</div>` : ''}${tasks.map((t, i) => this.task(t, i)).join('')}</div></div>
      <footer>${r.done ? `<button class="primary" data-m="${wrong ? 'practice' : 'close'}">${wrong ? `${wrong} Fehler üben` : 'Fertig'}</button>` : `<button class="primary" data-m="submit">${this.label(tasks)}</button>`}</footer>`;
    $('.sheet-body', el).scrollTop = top;
  },
  label(tasks) { const n = tasks.filter((t) => this.answered(t)).length; return n === tasks.length ? 'Abgeben' : `Abgeben (${n} von ${tasks.length} beantwortet)`; },
  relabel() { const b = $('.mock [data-m="submit"]'); if (b) b.textContent = this.label(this.tasks()); },

  async submit() {
    const tasks = this.tasks();
    const missing = tasks.filter((t) => !this.answered(t)).length;
    if (missing && !await ask(`${missing} ${missing === 1 ? 'Frage ist' : 'Fragen sind'} noch leer. Trotzdem abgeben?`, 'Abgeben')) return;
    if (!this.r) return;
    this.r.done = true;
    for (const t of tasks) if (!t.options && !this.answered(t)) this.r.a[t.id] = { ok: false };
    this.r.at = Date.now();
    this.keep();
    study.log(tasks.length - missing);
    this.score(true);
    this.draw();
    $('.mock .sheet-body').scrollTop = 0;
  },
  /* Ergebnis an der Prüfung merken, sobald alles bewertet ist */
  score(party) {
    const tasks = this.tasks();
    if (tasks.some((t) => this.right(t) === null)) return;
    const pct = Math.round(tasks.filter((t) => this.right(t)).length / tasks.length * 100);
    const e = this.exam();
    const tries = (e.mocks?.[this.r.name] || []).filter((x) => x.at !== this.r.at);
    e.mocks = { ...e.mocks, [this.r.name]: [...tries, { at: this.r.at, date: today(), pct }].slice(-10) };
    store.save();
    if (party) sound.play(pct >= 50 ? 'chapter' : 'ok');
  },
  close() {
    clearInterval(this.timer);
    if (this.r?.done) { this.r = null; this.keep(); } else this.keep();
    this.r = null;
    $('.study.mock')?.remove();
    document.body.classList.remove('studying');
    render();
  },
  practice() {
    const wrong = this.tasks().filter((t) => this.right(t) === false);
    this.close();
    study.run(wrong, { practice: true });
  },
};

document.addEventListener('click', (e) => {
  if (!mocks.r || !e.target.closest('.study.mock')) return;
  const b = e.target.closest('button');
  if (!b) return;
  const id = b.closest('[data-task]')?.dataset.task;
  if (b.dataset.m === 'close') return mocks.close();
  if (b.dataset.m === 'submit') return mocks.submit();
  if (b.dataset.m === 'practice') return mocks.practice();
  if (b.dataset.pick !== undefined && !mocks.r.done) {
    mocks.r.a[id] = { pick: Number(b.dataset.pick) };
    for (const x of b.parentElement.children) { const on = x === b; x.classList.toggle('picked', on); x.setAttribute('aria-pressed', on); }
    mocks.keep();
    mocks.relabel();
  } else if (b.dataset.own !== undefined) {
    mocks.r.a[id] = { ...mocks.r.a[id], ok: b.dataset.own === '1' };
    mocks.keep();
    mocks.score(false);
    mocks.draw();
  }
});
document.addEventListener('input', (e) => {
  const id = e.target.closest?.('.mock [data-task]')?.dataset.task;
  if (!id || !mocks.r) return;
  mocks.r.a[id] = { text: e.target.value };
  mocks.keep();
  mocks.relabel();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mocks.r && !$('dialog[open]')) mocks.close(); });
