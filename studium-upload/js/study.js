'use strict';
/* Lernmodus im Vollbild: antippen zum Umdrehen, wischen oder Tasten zum Bewerten */
const GRADES = [[1, 'Nochmal'], [2, 'Schwer'], [3, 'Gut'], [4, 'Leicht']];

const study = {
  s: null,

  start(courseId, mode = 'plan') {
    let queue;
    if (mode === 'plan') { const t = cards.today(courseId); queue = [...this.shuffle(t.due), ...t.fresh]; }
    else queue = this.shuffle(cards.of(courseId).filter((c) => mode === 'all' || cards.isHard(c)));
    if (!queue.length) return toast('Keine Karten dafür');
    this.run(queue, { practice: mode !== 'plan' });
  },
  /* Fällige Karten der Fächer, die heute nicht dran sind */
  recap() {
    const queue = [...new Set(cards.all().map((c) => c.courseId))].filter(course).map((id) => cards.today(id)).filter((t) => !t.subject).flatMap((t) => t.due);
    if (!queue.length) return toast('Nichts zu wiederholen');
    this.run(this.shuffle(queue));
  },
  /* Eine Runde mit beliebigen Karten, auch aus mehreren Kursen */
  run(queue, { practice = false, evening: eve = false } = {}) {
    this.close();
    // practice: freies Üben verändert den Wiederholungsplan nicht
    this.s = { evening: eve, practice, queue: queue.map((c) => c.id), total: queue.length, done: 0, right: 0, answered: 0, flipped: false, history: [], again: new Set(), combo: 0, best: 0, golden: 0 };
    const el = document.createElement('div');
    el.className = 'study';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', eve ? 'Abendrunde' : `Lernen: ${course(queue[0].courseId).name}`);
    document.body.append(el);
    document.body.classList.add('studying');
    this.show();
  },
  shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },
  card() { return this.s && state.cards.find((c) => c.id === this.s.queue[0]); },

  show() {
    const s = this.s;
    s.flipped = false;
    s.picked = new Set();
    this.forget();
    const card = this.card();
    s.options = card?.options ? this.shuffle(card.options) : null;
    // bei mehr als zwei Antworten erst selbst überlegen (aktives Erinnern), dann auswählen
    s.shown = !s.options || s.options.length <= 2;
    this.draw();
  },
  draw() {
    const s = this.s;
    const el = $('.study');
    const card = this.card();
    if (!card) return this.finish();
    el.style.cssText = `${colorVar(course(card.courseId).color)};--mood:${(s.done / s.total).toFixed(2)}`;
    const isCloze = /\{\{.+?\}\}/.test(card.front);
    const options = s.options && s.options.map((o, i) => {
      const cls = s.flipped ? (o.ok ? 'right' : s.picked.has(i) ? 'wrong' : '') : s.picked.has(i) ? 'picked' : '';
      return `<button class="option ${cls}" data-opt="${i}" aria-pressed="${s.picked.has(i)}"${s.flipped ? ' disabled' : ''}><b>${String.fromCharCode(65 + i)}</b><span>${cards.html(o.t)}</span></button>`;
    }).join('');
    el.innerHTML = `<header><button data-s="close" aria-label="Schließen">✕</button>
        <div class="progress"><i style="width:${(s.done / s.total) * 100}%"></i></div>
        <span class="small muted">${s.done}/${s.total}</span>${s.combo > 1 ? `<span class="streaknum" title="richtig in Folge">${s.combo}×</span>` : ''}
        <button data-s="undo" aria-label="Rückgängig"${s.history.length ? '' : ' disabled'}>↩</button><button data-s="edit" aria-label="Karte bearbeiten">✎</button></header>
      <div class="stage"><article class="flash${s.flipped ? ' flipped' : ''}${sprint.gold(card) ? ' golden' : ''}">
        <div class="flash-art" style="background-image:url('${artUrl(card.courseId)}')"></div>
        <p class="kicker"><span>${esc(s.evening ? `${course(card.courseId).name} · ${card.topic || 'Abendrunde'}` : card.topic || course(card.courseId).name)}</span>${cards.isNew(card) ? '<em>neu</em>' : cards.isHard(card) ? '<em>schwierig</em>' : ''}${sprint.gold(card) ? '<em class="goldy">golden</em>' : ''}${s.practice ? '<em>Übung</em>' : ''}</p>
        <div class="front">${cards.html(card.front, isCloze && !s.flipped ? 'hide' : '')}</div>
        ${card.frontImg ? `<img class="card-img" data-img="${esc(card.frontImg)}" alt="Bild zur Frage">` : ''}
        ${!options ? '' : s.shown || s.flipped ? `<div class="options">${options}</div>` : '<p class="small muted think">Erst im Kopf beantworten, dann die Antworten ansehen.</p>'}
        ${s.flipped && (card.back || card.backImg) ? `<hr><div class="back">${cards.html(card.back)}</div>${card.backImg ? `<img class="card-img" data-img="${esc(card.backImg)}" alt="Bild zur Antwort">` : ''}` : ''}
        ${s.mine ? `<div class="mine"><span class="small muted">Dein Versuch</span><img class="card-img" src="${s.mine}" alt="Deine Zeichnung"></div>` : ''}
      </article></div>
      <footer>${s.flipped ? '' : `<button class="scratch" data-s="sketch">✍️ ${s.mine ? 'Neu rechnen' : 'Selbst rechnen oder zeichnen'}</button>`}${s.flipped ? `<div class="grades">${GRADES.map(([g, l]) => {
    const days = srs.interval(card, g, today(), cards.examDate(card.courseId));
    return `<button class="g${g}${s.suggest === g ? ' suggest' : ''}" data-grade="${g}"><b>${l}</b><small>${g === 1 || (g === 2 && !s.again.has(card.id)) ? 'gleich nochmal' : s.practice ? 'Übung' : (s.evening && ((card.first || today()) === today() || g === 2)) || days === 1 ? 'morgen' : srs.plan(card, g, today(), cards.examDate(card.courseId)).step > srs.LADDER.length && cards.examDate(card.courseId) ? 'vor der Prüfung' : `in ${days} Tagen`}</small></button>`;
  }).join('')}</div><button class="scratch" data-s="ask">Versteh ich nicht, Lehrer fragen</button>` : `<button class="primary flip" data-s="flip">${!s.options ? 'Umdrehen' : s.shown ? 'Antwort prüfen' : 'Antworten zeigen'}</button>`}</footer>`;
    this.swipe($('.flash', el));
    pics.paint(el);
  },

  /* Eigener Versuch vor dem Umdrehen: wird neben der Lösung gezeigt, nicht gespeichert */
  async scratch() {
    const s = this.s;
    const card = this.card();
    const blob = await sketch({ title: 'Dein Versuch' });
    if (!blob || this.s !== s || this.card() !== card) return;
    this.forget();
    s.mine = URL.createObjectURL(blob);
    this.draw();
  },
  forget() { if (this.s?.mine) URL.revokeObjectURL(this.s.mine); if (this.s) this.s.mine = ''; },

  flip() {
    const s = this.s;
    if (!s || s.flipped) return;
    if (!s.shown) { s.shown = true; return this.draw(); }
    s.flipped = true;
    s.suggest = 0;
    if (s.options) s.suggest = s.options.every((o, i) => o.ok === s.picked.has(i)) ? 3 : 1;
    this.draw();
  },
  pick(i) {
    const s = this.s;
    if (!s?.options || !s.shown || s.flipped || !s.options[i]) return;
    s.picked[s.picked.has(i) ? 'delete' : 'add'](i);
    this.draw();
  },
  grade(g) {
    const s = this.s;
    const card = this.card();
    if (!card || !s.flipped) return;
    s.history.push({ card: { ...card }, queue: [...s.queue], done: s.done, right: s.right, answered: s.answered, again: new Set(s.again), logged: !s.practice, combo: s.combo });
    let gold = false;
    const seen = s.again.has(card.id);
    // Nochmal kommt immer wieder, Schwer einmal in derselben Runde
    const repeat = g === 1 || (g === 2 && !seen);
    s.answered++;
    if (g > 1) s.right++;
    s.queue.shift();
    if (repeat) { s.again.add(card.id); s.queue.splice(Math.min(s.queue.length, 4 + Math.floor(Math.random() * 3)), 0, card.id); }
    else s.done++;
    if (g < 3) card.hard = true;
    else if (!seen) card.hard = false;
    if (!s.practice) {
      const next = srs.answer(card, g, today(), cards.examDate(card.courseId));
      // Abendrunde: neuer und wackliger Stoff kommt nach dem Schlafen gleich morgen noch einmal
      if (s.evening) { next.eve = today(); if (next.first === today() || g < 3) next.due = addDays(today(), 1); if (next.first === today()) next.step = 0; }
      state.cards[state.cards.indexOf(card)] = next;
      gold = sprint.gold(next) && !sprint.gold(card);
      this.log(1);
    }
    s.combo = g >= 3 ? s.combo + 1 : 0;
    s.best = Math.max(s.best, s.combo);
    if (gold) s.golden++;
    this.show();
    this.cheer(g, gold);
  },
  undo() {
    const s = this.s;
    const last = s?.history.pop();
    if (!last) return;
    Object.assign(s, { queue: last.queue, done: last.done, right: last.right, answered: last.answered, again: last.again, combo: last.combo });
    const i = state.cards.findIndex((c) => c.id === last.card.id);
    if (i >= 0) state.cards[i] = last.card;
    if (last.logged) this.log(-1);
    this.show();
  },
  /* Rückmeldung nach jeder guten Antwort: Ton, Combo alle fünf, goldene Karte */
  cheer(g, gold) {
    const el = $('.study');
    const s = this.s;
    if (!el || !s || g < 3) return;
    const big = s.combo > 0 && s.combo % 5 === 0;
    const lines = { 5: '5 in Folge, läuft!', 10: '10 in Folge, wer bist du?', 15: '15 in Folge, unaufhaltsam!', 20: '20 in Folge, Prüfung, zieh dich warm an!' };
    const text = gold ? 'Goldene Karte! Die sitzt wirklich.' : big ? lines[s.combo] || `${s.combo} in Folge!` : '';
    sound.play(gold ? 'gold' : big ? 'combo' : 'ok');
    if (!text) return;
    el.insertAdjacentHTML('beforeend', `<div class="combo${gold ? ' goldy' : ''}" role="status">${gold ? pic('gold', 'small') : ''}${text}</div>`);
    const note = el.lastElementChild;
    setTimeout(() => note.remove(), 1700);
    if (big) fun.confetti(innerWidth / 2, 120, 24 + s.combo * 2);
  },
  /* Zählt für Serie und Abzeichen: ein Eintrag pro Tag */
  log(n) {
    let entry = state.logs.find((l) => l.examId === 'cards' && l.date === today());
    if (!entry) state.logs.push(entry = { id: uid(), examId: 'cards', date: today(), units: 0 });
    entry.units = Math.max(0, entry.units + n);
    store.save();
  },

  finish() {
    const s = this.s;
    const rate = s.answered ? Math.round((s.right / s.answered) * 100) : 0;
    const known = cards.all().filter(sprint.knows).length;
    this.close();
    if (!s.practice && sprint.celebrate()) return render();
    sound.play('combo');
    fun.party({
      icon: pic(s.evening ? 'laterne' : 'karten'), title: s.evening ? `Abendrunde fertig: ${s.total} Karten` : `${s.total} Karten geschafft!`,
      text: `${rate >= 50 ? `${rate} % gewusst` : 'Dranbleiben zählt mehr als die Quote'}${s.best > 2 ? `, beste Serie ${s.best}` : ''}${s.golden ? `, ${s.golden} neu golden` : ''}. Insgesamt sitzen schon ${known} Karten. So viel weißt du bereits!`,
    });
    render();
  },
  close() { this.forget(); $('.study')?.remove(); document.body.classList.remove('studying'); this.s = null; },
  refresh() { if (this.s) { const c = this.card(); this.s.options = c?.options ? this.shuffle(c.options) : null; this.s.picked = new Set(); this.draw(); } },
  drop(id) {
    if (!this.s) return;
    const before = this.s.queue.length;
    this.s.queue = this.s.queue.filter((x) => x !== id);
    if (this.s.queue.length < before) this.s.total--;
    this.s.history = [];
    this.show();
  },

  /* Nach dem Umdrehen: rechts = Gut, links = Nochmal */
  swipe(el) {
    let x0 = null;
    let y0 = 0;
    let dx = 0;
    el.onpointerdown = (e) => { if (!e.target.closest('button')) { x0 = e.clientX; y0 = e.clientY; dx = 0; } };
    el.onpointermove = (e) => {
      if (x0 === null || !this.s.flipped) return;
      dx = e.clientX - x0;
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - y0)) return;
      el.setPointerCapture(e.pointerId);
      el.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
      el.dataset.swipe = dx > 90 ? 'yes' : dx < -90 ? 'no' : '';
    };
    el.onpointercancel = () => { x0 = null; el.style.transform = ''; el.dataset.swipe = ''; };
    el.onpointerup = (e) => {
      if (x0 === null) return;
      const moved = Math.hypot(e.clientX - x0, e.clientY - y0);
      x0 = null;
      if (!this.s.flipped) { if (moved < 8 && (!this.s.options || !this.s.shown)) this.flip(); return; }
      if (Math.abs(dx) > 90) return this.grade(dx > 0 ? 3 : 1);
      el.style.transform = '';
      el.dataset.swipe = '';
    };
  },
};

document.addEventListener('click', (e) => {
  if (!study.s || !e.target.closest('.study')) return;
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.grade) study.grade(Number(b.dataset.grade));
  else if (b.dataset.opt) study.pick(Number(b.dataset.opt));
  else if (b.dataset.s === 'flip') study.flip();
  else if (b.dataset.s === 'sketch') study.scratch();
  else if (b.dataset.s === 'undo') study.undo();
  else if (b.dataset.s === 'ask') { const c = study.card(); study.close(); teacher.open(c.courseId, c); }
  else if (b.dataset.s === 'edit') cards.form(study.card(), study.card().courseId);
  else if (b.dataset.s === 'close') { study.close(); render(); }
});

/* Leertaste/Enter dreht um oder wählt „Gut“, 1–4 bewertet bzw. kreuzt an */
document.addEventListener('keydown', (e) => {
  const s = study.s;
  if (!s || $('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const n = Number(e.key);
  if (e.key === 'Escape') { study.close(); render(); }
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (s.flipped) study.grade(s.suggest || 3); else study.flip(); }
  else if (n >= 1 && n <= 9) { if (s.flipped && n <= 4) study.grade(n); else if (!s.flipped) study.pick(n - 1); }
  else if (e.key === 'Backspace') study.undo();
});
