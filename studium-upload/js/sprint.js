'use strict';
/* Sprint statt Tagesplan: Jede Prüfung wird erst ein paar Tage vorher aktiv. Davor wird nichts verlangt.
   Im Sprint gibt es eine Checkliste je Kapitel ohne Datum; die Reihenfolge ist frei. */
const sprint = {
  ui: { exam: '', all: false },

  /* Voreinstellung je Stoffart, pro Prüfung änderbar */
  days(e) {
    const own = Math.round(num(e.sprintDays));
    if (own > 0) return own;
    return { rechnen: 21, buchen: 21, verfahren: 14, modelle: 14, recht: 14 }[TYPE_OF[e.courseId]] || 7;
  },
  start(e) { return addDays(e.date, -this.days(e)); },
  upcoming() { return state.exams.filter((e) => e.date && e.date >= today() && course(e.courseId)).sort((a, b) => a.date.localeCompare(b.date)); },
  undated() { return state.exams.filter((e) => !e.date && course(e.courseId)); },
  /* Nächste Prüfung eines Kurses, auch wenn der Termin noch fehlt */
  next(courseId) { return this.upcoming().find((e) => e.courseId === courseId) || this.undated().find((e) => e.courseId === courseId); },
  active() { return this.upcoming().filter((e) => this.start(e) <= today()); },
  hasCalc(e) { return ['rechnen', 'buchen', 'verfahren'].includes(TYPE_OF[e.courseId]); },

  /* Eine Karte sitzt, wenn sie zuletzt gewusst wurde; golden ist sie nach drei Stufen im Wiederholungsplan */
  knows: (c) => !!c.reps && (c.step || 0) >= 1 && !cards.isHard(c),
  gold: (c) => (c.step || 0) >= 3 && !cards.isHard(c),

  chapters(e) {
    const names = [...new Set([...cards.of(e.courseId).map((c) => c.topic || ''), ...(e.chapters || [])])].filter(Boolean);
    return names.map((name) => {
      const deck = cards.of(e.courseId).filter((c) => c.topic === name);
      const known = deck.filter(this.knows).length;
      const check = e.checks?.[name] || {};
      const share = deck.length ? known / deck.length : 0;
      const parts = [['script', check.script ? 1 : 0, 1]];
      if (deck.length) parts.push(['cards', Math.min(1, share / 0.8), 2]);
      if (this.hasCalc(e)) parts.push(['calc', check.calc ? 1 : 0, 1]);
      const ready = parts.reduce((s, p) => s + p[1] * p[2], 0) / parts.reduce((s, p) => s + p[2], 0);
      return { name, total: deck.length, known, script: !!check.script, calc: !!check.calc, cardsDone: deck.length > 0 && share >= 0.8, ready, done: ready >= 0.999 };
    });
  },
  readiness(e) {
    const list = this.chapters(e);
    return list.length ? list.reduce((s, c) => s + c.ready, 0) / list.length : 0;
  },

  toggle(examId, name, key) {
    const e = state.exams.find((x) => x.id === examId);
    if (!e) return;
    const now = e.checks?.[name] || {};
    e.checks = { ...e.checks, [name]: { ...now, [key]: !now[key] } };
    store.save();
    if (e.checks[name][key]) { sound.play('ok'); this.celebrate(); }
  },
  /* Neu geschaffte Kapitel feiern. Einmal verdiente Punkte bleiben, auch wenn eine Karte wieder wackelt. */
  celebrate() {
    for (const e of this.upcoming()) {
      const fresh = this.chapters(e).filter((c) => c.done && !(e.wins || []).includes(c.name));
      if (!fresh.length) continue;
      e.wins = [...(e.wins || []), ...fresh.map((c) => c.name)];
      store.save();
      sound.play('chapter');
      const left = this.chapters(e).filter((c) => !c.done).length;
      fun.party({ icon: pic('torii'), title: 'Kapitel geschafft!', text: `${fresh.map((c) => c.name).join(', ')}. ${left ? `Noch ${left} bis zur Prüfung.` : 'Das war das letzte!'} +1 Punkt für deine Belohnung.` });
      return true;
    }
    return false;
  },

  /* Kleine Runde: Wackliges und Fälliges zuerst, dann Neues aus dem nächsten offenen Kapitel */
  round(examId, n) {
    const e = state.exams.find((x) => x.id === examId);
    const deck = cards.of(e.courseId);
    const due = deck.filter((c) => c.reps && (c.due <= today() || cards.isHard(c)));
    const open = this.chapters(e).filter((c) => !c.cardsDone).map((c) => c.name);
    const fresh = deck.filter((c) => !c.reps).sort((a, b) => open.indexOf(a.topic) - open.indexOf(b.topic));
    const rest = deck.filter((c) => c.reps && !due.includes(c));
    const queue = [...study.shuffle(due), ...fresh, ...study.shuffle(rest)].slice(0, n);
    if (!queue.length) return toast('Zu diesem Fach gibt es noch keine Karten');
    study.run(queue);
  },

  /* ---- Belohnungen: Kapitel zahlen Punkte ein ---- */
  rewards() { return state.settings.rewards || [{ id: 'chill', name: 'Halber Tag nur chillen, ohne schlechtes Gewissen', cost: 3 }, { id: 'steak', name: 'Steak am Wochenende', cost: 5 }]; },
  points() { return state.exams.reduce((s, e) => s + (e.wins || []).length, 0) - num(state.settings.rewardSpent); },
  redeem(id) {
    const r = this.rewards().find((x) => x.id === id);
    if (!r || this.points() < r.cost) return;
    state.settings.rewardSpent = num(state.settings.rewardSpent) + r.cost;
    store.save();
    sound.play('chapter');
    fun.party({ icon: pic(this.rewardPic(r.name)), title: 'Gönn dir!', text: `${r.name}. Das hast du dir wirklich verdient.` });
  },
  rewardPic(name) { return /steak|grill|burger/i.test(name) ? 'steak' : /chill|frei|pause|schlaf|nichts/i.test(name) ? 'matte' : 'tee'; },
  rewardForm() {
    const list = this.rewards();
    openForm({
      title: 'Deine Belohnungen',
      hint: 'Jedes geschaffte Kapitel gibt einen Punkt. Leere Zeilen fallen weg.',
      fields: [0, 1, 2, 3].flatMap((i) => [
        { key: `n${i}`, label: `Belohnung ${i + 1}`, value: list[i]?.name },
        { key: `c${i}`, label: 'kostet Kapitel', type: 'number', min: 1, value: list[i]?.cost ?? 3 }]),
      onSave: (d) => {
        state.settings.rewards = [0, 1, 2, 3].filter((i) => d[`n${i}`]).map((i) => ({ id: list[i]?.id || uid(), name: d[`n${i}`], cost: Math.max(1, Math.round(num(d[`c${i}`], 3))) }));
        store.save();
      },
    });
  },
  rewardCard() {
    const have = this.points();
    return `<section class="card"><h2 class="day-head small-head">Belohnung</h2><p class="muted small">${have} ${have === 1 ? 'Punkt' : 'Punkte'} gespart. Jedes Kapitel gibt einen.</p>
      ${this.rewards().map((r) => `<div class="reward">${pic(this.rewardPic(r.name), 'small')}<span class="grow"><b>${esc(r.name)}</b><span class="progress"><i style="width:${Math.min(100, Math.max(0, have) / r.cost * 100)}%"></i></span></span>
        ${have >= r.cost ? `<button class="primary" data-act="redeem" data-id="${esc(r.id)}">Einlösen</button>` : `<small class="muted">noch ${r.cost - have}</small>`}</div>`).join('')}
      <button data-act="rewards">Ändern</button></section>`;
  },

  /* ---- Startseite im Sprint ---- */
  hero(e) {
    const c = course(e.courseId);
    const left = diffDays(today(), e.date);
    const list = this.chapters(e);
    const open = list.filter((x) => !x.done).length;
    const pct = Math.round(this.readiness(e) * 100);
    const pace = !open ? 'Alles durch. Nur noch locker wiederholen.'
      : left <= 1 ? `${open} ${open === 1 ? 'Kapitel ist' : 'Kapitel sind'} offen. Nimm dir das wichtigste vor.`
        : open <= left ? `${open} Kapitel offen. Ein Kapitel an ${open} der ${left} Tage reicht.`
          : `${open} Kapitel offen, also etwa ${fmtNum(open / left)} am Tag.`;
    return `<section class="sprint mb" style="${colorVar(c.color)}">
      <div class="sprint-art" style="background-image:url('${artUrl(c.id)}')"></div>
      <div class="sprint-days"><b>${left}</b><span>${left === 1 ? 'Tag' : 'Tage'} bis<br><strong>${esc(c.name)}</strong></span></div>
      <div class="sprint-ready"><p><b>${pct} %</b> prüfungsreif</p><div class="progress"><i style="width:${pct}%"></i></div><p class="small">${pace}</p></div>
      <div class="sprint-go"><button class="primary go" data-act="sprint-round" data-id="${esc(e.id)}|10">10 Karten, los</button>
        <button data-act="sprint-round" data-id="${esc(e.id)}|3">Nur 3 Karten</button><button data-act="teacher" data-id="${esc(c.id)}">Lehrer fragen</button></div>
    </section>`;
  },
  checklist(e) {
    const list = this.chapters(e).sort((a, b) => a.done - b.done);
    const shown = this.ui.all ? list : list.slice(0, 3);
    const tick = (c, key, label, on) => `<button class="tick${on ? ' on' : ''}" data-act="tick" data-id="${esc(`${e.id}|${key}|${c.name}`)}" aria-pressed="${on}"><i aria-hidden="true">${on ? '✓' : ''}</i>${label}</button>`;
    return `<section class="card" style="${colorVar(course(e.courseId).color)}"><h2 class="day-head">Kapitel</h2>
      ${shown.map((c) => `<div class="chapter${c.done ? ' done' : ''}"><h3>${esc(c.name)}</h3><div class="ticks">
        ${tick(c, 'script', 'Skript durchgeschaut', c.script)}
        ${c.total ? `<button class="tick${c.cardsDone ? ' on' : ''}" data-act="chapter-cards" data-id="${esc(`${e.id}|${c.name}`)}"><i aria-hidden="true">${c.cardsDone ? '✓' : ''}</i>Karten ${c.known} von ${c.total}</button>` : ''}
        ${this.hasCalc(e) ? tick(c, 'calc', 'Aufgaben gerechnet', c.calc) : ''}</div></div>`).join('')
        || '<p class="empty">Noch keine Kapitel. Sie entstehen aus deinen Karten, oder du trägst sie selbst ein.</p>'}
      <div class="actions">${list.length > 3 ? `<button data-act="chapters-all">${this.ui.all ? 'Weniger zeigen' : `Alle ${list.length} Kapitel zeigen`}</button>` : ''}<button data-act="chapter-add" data-id="${esc(e.id)}">+ Kapitel</button></div></section>`;
  },
  chapterForm(examId) {
    const e = state.exams.find((x) => x.id === examId);
    openForm({ title: 'Kapitel eintragen', hint: 'Ein Kapitel pro Zeile.', fields: [{ key: 'list', label: 'Kapitel', type: 'textarea', wide: true, value: (e.chapters || []).join('\n') }],
      onSave: (d) => { e.chapters = [...new Set(d.list.split('\n').map((x) => x.trim()).filter(Boolean))]; store.save(); } });
  },

  /* ---- Startseite in der freien Zeit ---- */
  prep(e) {
    const c = course(e.courseId);
    const checks = [
      ['Angemeldet', !!e.registered, 'edit-exam', e.id],
      ['Unterlagen hochgeladen', state.files.some((f) => f.courseId === c.id), 'goto-course', `${c.id}|files`],
      ['Karten angelegt', cards.of(c.id).length > 0, 'deck', c.id],
      ['Podcast-Folgen bereit', state.events.some((x) => x.prompt && x.course === c.id), 'goto-course', `${c.id}|audio`],
    ];
    return `<div class="prep" style="${colorVar(c.color)}">${thumb(c.id)}<div class="grow"><b>${esc(c.name)}</b><small>Sprint ab ${fmtDate(this.start(e), { day: 'numeric', month: 'long' })}, Prüfung am ${fmtDate(e.date, { day: 'numeric', month: 'long' })}</small>
      <div class="ticks">${checks.map(([l, ok, act, id]) => (ok ? `<span class="tick on"><i aria-hidden="true">✓</i>${l}</span>` : `<button class="tick" data-act="${act}" data-id="${esc(id)}"><i aria-hidden="true"></i>${l}</button>`)).join('')}</div></div></div>`;
  },
  free(list) {
    const next = [...list].sort((a, b) => this.start(a).localeCompare(this.start(b)))[0];
    return `<section class="sprint free mb"><div class="sprint-art" style="background-image:url('${artUrl('today')}')"></div>
      <div class="sprint-days">${next ? `<b>${diffDays(today(), this.start(next))}</b><span>${diffDays(today(), this.start(next)) === 1 ? 'Tag' : 'Tage'} frei, dann<br><strong>${esc(course(next.courseId).name)}</strong></span>` : '<span><strong>Du hast frei.</strong><br>Es steht keine Prüfung an.</span>'}</div>
      <div class="sprint-ready"><p>${next ? 'Jetzt musst du nichts lernen. Wenn du magst, leg schon alles bereit, dann geht der Sprint sofort los.' : 'Trag deine nächste Prüfung ein, dann meldet sich der Planer rechtzeitig.'}</p></div>
      ${next ? '' : '<div class="sprint-go"><button class="primary" data-act="add-exam">Prüfung eintragen</button></div>'}</section>`;
  },

  /* Was du schon kannst: zählt nur hoch, reißt nie ab */
  proud() {
    const known = cards.all().filter(this.knows).length;
    const gold = cards.all().filter(this.gold).length;
    const answers = state.logs.filter((l) => l.examId === 'cards').reduce((s, l) => s + l.units, 0);
    const days = new Set(state.logs.filter((l) => l.units > 0).map((l) => l.date)).size;
    if (!answers) return '';
    return `<section class="card proud"><h2 class="day-head small-head">Das kannst du schon</h2><div class="proud-row"><p><b>${known}</b>Karten sitzen</p><p class="gold"><b>${gold}</b>davon golden</p><p><b>${answers}</b>Fragen beantwortet</p></div>
      <p class="small muted">${days} ${days === 1 ? 'Lerntag' : 'Lerntage'} bisher. Pausen ziehen nichts ab.</p></section>`;
  },
};

/* Kurze Töne (ElevenLabs), in den Einstellungen abschaltbar */
const sound = {
  cache: {},
  play(name) {
    if (state.settings.sound === false) return;
    const a = this.cache[name] ??= new Audio(`snd/${name}.mp3`);
    a.volume = 0.5;
    a.currentTime = 0;
    a.play().catch(() => { /* Browser erlaubt Ton erst nach Antippen */ });
  },
};

/* Ein Hinweis passend zur Tageszeit, höchstens einer auf einmal */
function nudge() {
  const now = new Date();
  const hour = now.getHours();
  const inSprint = sprint.active().length > 0;
  const job = work.on(today());
  const episode = podcastNext();
  if (hour >= 8 && hour < 10 && episode) return { img: 'hund', title: 'Hunderunde?', text: `Nimm die Folge „${podcastTitle(episode)}“ mit.`, action: `<button data-act="goto-podcast" data-id="${esc(episode.id)}">Zur Folge</button>` };
  if (!inSprint) return null;
  if (job && hour < 17) return { title: 'Arbeitstag', text: 'Tagsüber musst du nichts lernen. Heute Abend reicht eine Runde.', action: '' };
  if (!job && hour < 13) return { title: 'Freier Tag', text: 'Gegen 14 Uhr eine Runde, dann Sport, abends vielleicht noch ein bisschen.', action: '' };
  if (hour >= 18) return { img: 'laterne', title: 'Deine beste Zeit', text: 'Eine Runde von 45 Minuten, danach ist Schluss, wenn du willst.', action: '' };
  return null;
}

views.today = () => {
  const now = today();
  const upcoming = sprint.upcoming();
  const active = sprint.active();
  const exam = active.find((e) => e.id === sprint.ui.exam) || active[0];
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'Noch wach' : hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const tip = nudge();
  const events = calendarItems().filter((i) => i.date === now && !i.prompt && !i.sprint).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const regs = state.exams.filter((e) => !e.registered && e.regStart && e.regStart <= now && e.regEnd >= now);
  const later = upcoming.filter((e) => !active.includes(e));
  if (!state.courses.length) return `<div class="head"><div><h1>${greet}</h1></div></div><section class="card"><h2>Los geht's</h2><p class="muted">Lege deinen ersten Kurs an.</p><button class="primary" data-act="add-course">Kurs anlegen</button></section>`;

  return `<div class="head plain"><div><h1>${greet}${state.settings.name ? ', ' + esc(state.settings.name) : ''}</h1><p>${fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></div>
  ${regs.map((e) => `<section class="card mb"><div class="row"><span class="grow"><b>Anmeldung offen: ${esc(course(e.courseId)?.name || e.title)}</b><br><span class="small muted">bis ${fmtDate(e.regEnd)}, ${relDays(e.regEnd)}, in u:space</span></span><button class="primary" data-act="registered" data-id="${esc(e.id)}">Bin angemeldet</button></div></section>`).join('')}
  ${active.length > 1 ? `<div class="segmented exam-pick mb" role="group" aria-label="Prüfung wählen">${active.map((e) => `<button data-act="pick-exam" data-id="${esc(e.id)}" aria-pressed="${e === exam}">${esc(course(e.courseId).name)}</button>`).join('')}</div>` : ''}
  ${exam ? sprint.hero(exam) : sprint.free(upcoming)}
  ${exam && mocks.hot(exam) ? mocks.section(exam) : ''}
  ${tip ? `<section class="hint mb">${tip.img ? pic(tip.img, 'small') : ''}<span class="grow"><b>${tip.title}</b> ${esc(tip.text)}</span>${tip.action}</section>` : ''}
  <div class="split"><div class="stack">
    ${exam ? sprint.checklist(exam) : ''}
    ${exam && !mocks.hot(exam) ? mocks.section(exam) : ''}
    ${!exam && later.length ? `<section class="card"><h2 class="day-head">Bereitlegen</h2>${later.slice(0, 4).map((e) => sprint.prep(e)).join('')}</section>` : ''}
    ${sprint.undated().length ? `<section class="card"><h2 class="day-head small-head">Wann ist die Prüfung?</h2>${sprint.undated().map((e) => `<div class="row"><span class="grow">${esc(course(e.courseId).name)}</span><button data-act="edit-exam" data-id="${esc(e.id)}">Termin eintragen</button></div>`).join('')}<p class="small muted">Dann weiß ich, wann dein Sprint beginnt.</p></section>` : ''}
    ${sport.card()}
  </div><div class="stack">
    ${sprint.proud()}
    ${food.card()}
    ${sprint.rewardCard()}
    ${events.length ? `<section class="card"><h2 class="day-head small-head">Heute im Kalender</h2>${events.map((i) => `<div class="row"><span class="grow">${esc(i.title)}</span><span class="small muted">${esc([i.start, i.location].filter(Boolean).join(' · '))}</span></div>`).join('')}</section>` : ''}
    <section class="card"><h2 class="day-head small-head">Termine</h2>${deadlines().slice(0, 4).map((d) => `<div class="due" style="${colorVar(d.c?.color)}">${dateBlock(d.date)}<span class="grow"><b>${esc(d.what)}</b><small>${esc(d.c?.name || d.name)}</small></span><span class="count">${relDays(d.date)}</span></div>`).join('') || emptyPic('katze', 'Keine Fristen.')}</section>
  </div></div>`;
};
