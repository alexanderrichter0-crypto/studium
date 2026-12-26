'use strict';
/* Kochmodus: ein Schritt nach dem anderen, Mengen gleich dabei, Timer laufen auch weiter, wenn man die Seite verlässt. */
const cook = {
  lock: null,
  get at() { return food.ui.cook; },
  dish() { return this.at && food.get(this.at.id); },
  timers() { return food.ui.timers ||= []; },
  start(id, n) {
    if (this.at?.id !== id) food.ui.cook = { id, i: 0, n: n || food.plan().find((x) => x.id === id)?.portions || food.portions(), got: [] };
    else if (n) this.at.n = n;
    food.keep();
    this.open();
  },
  open() {
    if (!this.dish()) { food.ui.cook = null; return; }
    let d = $('#cook');
    if (!d) {
      d = Object.assign(document.createElement('dialog'), { id: 'cook', className: 'cook' });
      d.onclose = () => { this.lock?.release?.().catch(() => {}); this.lock = null; d.remove(); this.bar(); render(); };
      document.body.append(d);
      d.showModal();
      navigator.wakeLock?.request('screen').then((l) => { this.lock = l; }).catch(() => {}); // Bildschirm bleibt an, wo es erlaubt ist
    }
    this.draw();
  },
  /* „25 Minuten“, „6 bis 8 Minuten“ (die kürzere, zum Nachsehen), „1,5 Stunden“ */
  minutes(step) {
    const m = step.match(/(\d+(?:[.,]\d+)?|½|eine halbe|eine)\s*(?:(?:-|–|bis)\s*\d+(?:[.,]\d+)?)?\s*(min|std|stunde)/i);
    if (!m) return 0;
    return ({ '½': 0.5, 'eine halbe': 0.5, eine: 1 }[m[1].toLowerCase()] ?? num(m[1])) * (/^min/i.test(m[2]) ? 1 : 60);
  },
  /* Zutaten, die in diesem Schritt vorkommen */
  uses(d, step) {
    const words = step.toLowerCase().match(/[a-zäöüß]+/g) || [];
    return d.ing.map((x) => amounts.parse(x)).filter((i) => i.n && i.name.toLowerCase().replace(/\(.*?\)/g, '').split(/[\s,-]+/).some((w) => { const k = amounts.key(w); return k.length > 3 && words.some((x) => { const s = amounts.key(x); return s === k || (s.length > 4 && k.startsWith(s.slice(0, 5)) && s.startsWith(k.slice(0, 5))) || (s.length > 3 && k.endsWith(s)); }); }));
  },
  draw() {
    const { i, n, got } = this.at;
    const d = this.dish();
    const steps = d.steps || [];
    const f = n / (d.for || 2);
    const min = i ? this.minutes(steps[i - 1] || '') : 0;
    const uses = i ? this.uses(d, steps[i - 1] || '') : [];
    const running = this.timers().some((t) => t.key === `${d.id}|${i}`);
    $('#cook').innerHTML = `<div class="cook-top"><button data-act="cook-close">Zu</button><b>${esc(d.name)}</b><span class="small muted">${fmtNum(n)} ${n === 1 ? 'Portion' : 'Portionen'}</span></div>
      <div class="cook-dots" aria-hidden="true">${[...steps, 0].map((_, k) => `<i class="${k < i ? 'was' : k === i ? 'now' : ''}"></i>`).join('')}</div>
      <div class="cook-main">${i ? `<p class="muted">Schritt ${i} von ${steps.length}</p><p class="cook-step">${esc(steps[i - 1])}</p>
        ${uses.length ? `<ul class="cook-uses">${uses.map((x) => `<li><b>${esc(amounts.show(x.n * f, x.unit))}</b> ${esc(x.name)}</li>`).join('')}</ul>` : ''}
        ${min && !running ? `<button data-act="cook-timer" data-id="${min}">Timer: ${min >= 60 ? `${fmtNum(min / 60)} Std` : `${fmtNum(min)} Min`}</button>` : ''}`
        : `<p class="cook-step">Alles bereitstellen</p><ul class="ing">${d.ing.map((x, k) => { const z = amounts.parse(x); return `<li${got.includes(k) ? ' class="have"' : ''}><button data-act="cook-got" data-id="${k}" aria-pressed="${got.includes(k)}"><b>${esc(amounts.show(z.n * f, z.unit))}</b><span>${esc(z.name)}</span></button></li>`; }).join('')}</ul>`}</div>
      <div class="cook-timers">${this.list()}</div>
      <div class="cook-nav">${i ? '<button data-act="cook-step" data-id="-1">Zurück</button>' : ''}${i < steps.length ? `<button class="primary" data-act="cook-step" data-id="1">${i ? 'Weiter' : 'Los geht\'s'}</button>` : '<button class="primary" data-act="cook-done">Fertig, Mahlzeit!</button>'}</div>`;
    this.bar();
  },
  step(by) { this.at.i = Math.max(0, Math.min(this.dish().steps.length, this.at.i + by)); food.keep(); this.draw(); $('.cook-main').scrollTop = 0; },
  got(k) { const g = this.at.got; this.at.got = g.includes(k) ? g.filter((x) => x !== k) : [...g, k]; food.keep(); this.draw(); },
  timer(min) {
    const d = this.dish();
    this.timers().push({ key: `${d.id}|${this.at.i}`, id: uid(), name: d.name, step: this.at.i, end: Date.now() + min * 60000 });
    food.keep();
    this.draw();
  },
  stop(id) { food.ui.timers = this.timers().filter((t) => t.id !== id); food.keep(); if ($('#cook')) this.draw(); else this.bar(); },
  left(t) { const s = Math.max(0, Math.ceil((t.end - Date.now()) / 1000)); return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; },
  list() { return this.timers().map((t) => { const over = t.end <= Date.now(); return `<button class="timer${over ? ' over' : ''}" data-act="cook-stop" data-id="${esc(t.id)}" aria-label="${over ? 'Timer bestätigen' : 'Timer abbrechen'}"><b data-left="${esc(t.id)}">${over ? 'Fertig!' : this.left(t)}</b><span>${esc(t.name)}, Schritt ${t.step}</span><small>${over ? 'OK' : '✕'}</small></button>`; }).join(''); },
  /* Laufende Timer schweben unten, solange der Kochmodus zu ist */
  bar() {
    let b = $('#timers');
    if (!b) { b = Object.assign(document.createElement('div'), { id: 'timers', className: 'cook-timers' }); document.body.append(b); }
    b.innerHTML = $('#cook') ? '' : this.list();
  },
  rang: new Map(),
  tick() {
    for (const t of this.timers()) {
      const el = $(`[data-left="${t.id}"]`);
      if (t.end > Date.now()) { if (el) el.textContent = this.left(t); continue; }
      const n = this.rang.get(t.id) || 0;
      if (!n) { if ($('#cook')) this.draw(); else this.bar(); }
      if (n < 60 && n % 3 === 0) { sound.play('chapter'); try { navigator.vibrate?.([300, 150, 300]); } catch { /* egal */ } }
      this.rang.set(t.id, n + 1);
    }
  },
  done() {
    const { id } = this.at;
    food.ui.cook = null;
    food.keep();
    $('#cook').close();
    food.cooked(id);
  },
  /* Hinweis auf Essen und Heute, wenn man mitten im Kochen weggegangen ist */
  resume() { const d = this.dish(); return d ? `<div class="row cook-resume">${pic('koch', 'small')}<span class="grow">Du kochst gerade<br><b>${esc(d.name)}</b></span><button class="primary" data-act="cook-open">Weiter</button><button data-act="cook-forget" aria-label="Kochen abbrechen">✕</button></div>` : ''; },
};
setInterval(() => { if (food.ui.timers?.length) cook.tick(); }, 1000);
document.addEventListener('DOMContentLoaded', () => cook.bar());

const cookActions = {
  'cook-start': (id) => { const n = food.ui.portions; $('#dialog').close(); cook.start(id, n); },
  'cook-open': () => cook.open(),
  'cook-close': () => $('#cook').close(),
  'cook-forget': () => { food.ui.cook = null; render(); },
  'cook-step': (by) => cook.step(Number(by)),
  'cook-got': (k) => cook.got(Number(k)),
  'cook-timer': (min) => cook.timer(Number(min)),
  'cook-stop': (id) => cook.stop(id),
  'cook-done': () => cook.done(),
};
