'use strict';
/* Essen: Zeit und Richtung antippen, drei Ideen, fertige Einkaufsliste. Neues sucht der Koch (Claude) im Netz. */
const FOOD_TIMES = [[15, 'Schnell', 'bis 15 Min'], [30, 'Normal', 'bis 30 Min'], [60, 'Gemütlich', 'bis 1 Std'], [999, 'Egal', 'auch lange']];
const FOOD_ASKS = ['Etwas ganz Neues', 'Neues mit Hendl', 'Vegetarisch und sättigend', 'Burger mal anders'];

const food = {
  ui: { time: 30, dir: '', veg: false, seen: [], pick: [], key: '', draft: '', busy: false, live: '', error: '', found: [], ctl: null, portions: 0 },
  prefs() { return { people: 2, extraDays: [], no: '', rather: '', shop: 'Supermarkt', ...state.settings.foodPrefs }; },
  plan() { return state.settings.foodPlan || []; },
  list() { return state.settings.foodList || []; },
  log() { return state.settings.foodLog || []; },
  set(patch) { Object.assign(state.settings, patch); store.save(); },
  get(id) { return DISHES.find((d) => d.id === id) || this.ui.found.find((d) => d.id === id) || this.plan().find((p) => p.dish?.id === id)?.dish; },
  extra() { return this.prefs().extraDays.includes(weekday(today())); },
  portions() { return this.prefs().people * (this.extra() ? 2 : 1); },

  /* „Pilze“ findet auch „Pilz“ und „Champignons“ steht einfach mit in der Liste */
  hits(text, dish) {
    const hay = `${dish.name} ${dish.kurz} ${dish.ing.join(' ')}`.toLowerCase();
    return text.toLowerCase().split(/[,;\n]+/).map((w) => w.trim().replace(/(en|e|n)$/, '')).filter((w) => w.length > 2).some((w) => hay.includes(w));
  },
  pool() {
    const { time, dir, veg } = this.ui;
    const p = this.prefs();
    return DISHES.filter((d) => d.min <= time && (!dir || d.dir === dir) && !(veg && d.meat) && !this.hits(p.no, d));
  },
  /* Drei Ideen: möglichst verschieden, nichts von letzter Woche, höchstens zwei mit Fleisch (nach einem Fleischtag nur eine) */
  roll(next) {
    const pool = this.pool();
    if (next) this.ui.seen.push(...this.ui.pick);
    if (pool.filter((d) => !this.ui.seen.includes(d.id)).length < Math.min(3, pool.length)) this.ui.seen = next ? [...this.ui.pick] : [];
    const recent = this.log().filter((l) => l.date > addDays(today(), -8)).map((l) => l.id);
    const planned = this.plan().map((x) => x.id);
    const last = this.log().at(-1);
    const maxMeat = last && last.date >= addDays(today(), -1) && last.meat ? 1 : 2;
    const score = (d) => Math.random() - (this.ui.seen.includes(d.id) ? 4 : 0) - (recent.includes(d.id) || planned.includes(d.id) ? 3 : 0) - (this.hits(this.prefs().rather, d) ? 0.8 : 0) + (this.extra() && d.keeps ? 0.6 : 0);
    const order = pool.map((d) => [score(d), d]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    const out = [];
    const take = (ok) => { for (const d of order) if (out.length < 3 && !out.includes(d) && ok(d)) out.push(d); };
    take((d) => (this.ui.dir || !out.some((x) => x.dir === d.dir)) && !(d.meat && out.filter((x) => x.meat).length >= maxMeat));
    take(() => true);
    this.ui.pick = out.map((d) => d.id);
  },
  picks() {
    const key = JSON.stringify([today(), this.ui.time, this.ui.dir, this.ui.veg, this.prefs()]);
    if (key !== this.ui.key) { this.ui.key = key; this.roll(false); }
    return this.ui.pick.map((id) => this.get(id)).filter(Boolean);
  },

  parse(text) {
    const home = text.startsWith('~');
    const m = text.replace(/^~/, '').match(/^([\d.,]+)?\s*(g|kg|ml|l|EL|TL|Stk|Dosen?|Zehen?|Pkg|Bund|Glas|Scheiben)?\s*(@?)(.+)$/);
    return { home, n: m[1] ? num(m[1]) : 0, unit: (m[2] || '').replace('Zehen', 'Zehe').replace('Dosen', 'Dose'), asia: !!m[3], name: m[4].trim() };
  },
  amount(n, unit) { return [n ? fmtNum(Math.round(n * 10) / 10) : '', unit === 'Stk' ? '' : unit === 'Zehe' && n > 1 ? 'Zehen' : unit === 'Dose' && n > 1 ? 'Dosen' : unit].filter(Boolean).join(' '); },
  line(i, f) { return `${this.amount(i.n * f, i.unit)} ${i.name}`.trim(); },

  /* Vormerken: Gericht kommt auf den Plan, die Zutaten auf die Liste, Gleiches wird zusammengezählt */
  choose(id) {
    const dish = this.get(id);
    if (!dish) return;
    const portions = this.ui.portions || this.portions();
    const list = plain$(this.list());
    for (const i of dish.ing.map((x) => this.parse(x)).filter((x) => !x.home)) {
      const n = i.n * portions / (dish.for || 2);
      const old = list.find((x) => !x.done && x.name === i.name && x.unit === i.unit && x.n && n);
      if (old) { old.n += n; old.of = [...new Set([...(old.of || []), id])]; } else list.push({ id: uid(), name: i.name, unit: i.unit, n, asia: i.asia, done: false, of: [id] });
    }
    const own = DISHES.some((d) => d.id === id);
    this.set({ foodList: list, foodPlan: [...this.plan().filter((x) => x.id !== id), { id, portions, ...(own ? {} : { dish }) }] });
    $('#dialog').close();
    sound.play('ok');
    toast('Vorgemerkt, Zutaten stehen auf der Liste');
  },
  cooked(id) {
    const d = this.get(id);
    this.set({ foodPlan: this.plan().filter((x) => x.id !== id), foodLog: [...this.log(), { id, date: today(), name: d?.name || '', meat: !!d?.meat }].slice(-40) });
    sound.play('ok');
    toast('Mahlzeit!');
  },
  /* Von der Liste geht nur, was allein zu diesem Gericht gehört */
  drop(id) {
    this.set({ foodPlan: this.plan().filter((x) => x.id !== id), foodList: this.list().filter((x) => x.done || !(x.of?.length === 1 && x.of[0] === id)) });
  },

  links(d) {
    const q = encodeURIComponent(`${d.name} Rezept`);
    const a = (href, label) => `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
    return a(`https://www.tiktok.com/search?q=${q}`, 'TikTok') + a(`https://www.instagram.com/explore/search/keyword/?q=${q}`, 'Instagram') + a(`https://www.youtube.com/results?search_query=${q}`, 'YouTube');
  },
  open(id, portions) {
    const d = this.get(id);
    if (!d) return;
    const planned = this.plan().find((x) => x.id === id);
    const n = this.ui.portions = Math.max(1, Math.min(12, portions || planned?.portions || this.portions()));
    const f = n / (d.for || 2);
    const ing = d.ing.map((x) => this.parse(x));
    const shop = ing.filter((i) => !i.home);
    const home = ing.filter((i) => i.home);
    const dialog = $('#dialog');
    dialog.innerHTML = `<div class="dish"><h2>${esc(d.name)}</h2><p class="muted">${esc(d.kurz)}</p>
      <div class="portion"><button data-act="food-n" data-id="${esc(id)}|${n - 1}" aria-label="Eine Portion weniger"${n < 2 ? ' disabled' : ''}>−</button><b>${n} ${n === 1 ? 'Portion' : 'Portionen'}</b><button data-act="food-n" data-id="${esc(id)}|${n + 1}" aria-label="Eine Portion mehr">+</button><span class="small muted">${food.mins(d)}</span></div>
      <h3>Einkaufen</h3><ul>${shop.map((i) => `<li>${esc(this.line(i, f))}${i.asia ? ' <small>Asia-Laden</small>' : ''}</li>`).join('')}</ul>
      ${home.length ? `<p class="small muted">Hast du wohl daheim: ${home.map((i) => esc(this.line(i, f))).join(', ')}, Öl, Salz, Pfeffer</p>` : ''}
      ${d.steps?.length ? `<h3>So geht's</h3><ol>${d.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${d.url ? `<p><a class="btn primary" href="${esc(d.url)}" target="_blank" rel="noopener">Rezept öffnen: ${esc(d.quelle)}</a></p>` : d.web ? '<p class="small muted">Dazu habe ich keine geprüfte Seite. Such es am besten als Video.</p>' : ''}
      <h3>Als Video suchen</h3><div class="actions">${this.links(d)}</div>
      <div class="buttons"><button data-act="food-close">Zu</button>${planned ? '' : `<button class="primary" data-act="food-choose" data-id="${esc(id)}">Das koche ich</button>`}</div></div>`;
    if (!dialog.open) dialog.showModal();
  },
  mins(d) { return d.min >= 100 ? `${fmtNum(d.min / 60)} Std` : `${d.min} Min`; },

  /* ---- Koch: sucht echte Rezepte. Es gehen nur Geschmack und Zeit mit, nichts Persönliches. ---- */
  async cook(text) {
    text = text.trim();
    if (!text || this.ui.busy) return;
    const p = this.prefs();
    const ctl = new AbortController();
    Object.assign(this.ui, { draft: text, busy: true, error: '', ctl });
    render();
    try {
      if (typeof claude$ !== 'function') throw new Error('Der Koch antwortet nur im Planer bei Claude.');
      const sample = await claude$();
      const web = !!(await sample.limits().catch(() => null))?.webSearch;
      const known = [...this.ui.found.map((d) => d.name), ...this.log().slice(-8).map((l) => l.name)].filter(Boolean);
      const res = await sample(`Du schlägst Gerichte zum Kochen daheim vor. Wunsch: „${text}“

Rahmen: ${this.ui.time < 999 ? `höchstens ${this.ui.time} Minuten` : 'Zeit ist egal'}${this.ui.dir ? `, Richtung ${FOOD_DIRS.find(([k]) => k === this.ui.dir)[1]}` : ''}${this.ui.veg ? ', ohne Fleisch' : ', nicht alle mit Fleisch'}. Herd, Ofen und Mikrowelle sind da. Mittelscharf ist gut. Zutaten aus einem normalen österreichischen Supermarkt oder einem Asia-Laden. Der Wunsch geht vor.
${p.no ? `Kommt nie vor, auch nicht als Sauce oder Paste: ${p.no}.\n` : ''}${p.rather ? `Lieber vermeiden: ${p.rather}.\n` : ''}${known.length ? `Nicht noch einmal: ${known.join(', ')}.\n` : ''}
${web ? 'Suche im Netz nach echten Rezepten mit vielen guten Bewertungen oder von bekannten Kochseiten. Nimm nur Gerichte, zu denen du in den Suchergebnissen eine Rezeptseite gefunden hast, und gib genau deren Adresse an. Erfinde keine Adresse und keine Bewertung.' : 'Nimm nur bekannte, bewährte Gerichte. Lass url leer.'}

Antworte am Ende nur mit einem JSON-Array aus genau 3 möglichst verschiedenen Gerichten:
[{"name":"kurzer Name auf Deutsch","kurz":"warum das gut ist, höchstens 9 Wörter","minuten":25,"fleisch":false,"url":"https://…","zutaten":["300 g Hendlfilet","1 Stk Zwiebel","400 ml @Kokosmilch","~2 EL Sojasauce"]}]
Zutaten für 2 Personen, mit Menge zuerst, Einheiten nur g, ml, EL, TL, Stk, Dose, Zehe, Pkg, Bund. „@“ vor den Namen, wenn es das eher im Asia-Laden gibt. „~“ ganz vorne, wenn man es meistens daheim hat. Keine Kochschritte.`, { ...THINKS, cache: false, signal: ctl.signal, ...(web ? { webSearch: true } : {}) });
      const found = this.read(res.text, res.sources || []);
      if (!found.length) throw new Error('Da kam nichts Brauchbares. Frag es noch einmal anders.');
      this.ui.found = found;
      this.ui.draft = '';
    } catch (e) {
      if (e?.code !== 'cancelled') this.ui.error = typeof claudeError === 'function' ? claudeError(e) : e.message;
    }
    this.ui.busy = false;
    if (route().page === 'food') render();
  },
  /* Verlinkt wird nur, was wirklich in den Suchergebnissen stand */
  read(text, sources) {
    let raw = [];
    try { raw = JSON.parse(text.slice(text.indexOf('[{'), text.lastIndexOf(']') + 1)); } catch { return []; }
    const bare = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
    const no = this.prefs().no;
    return (Array.isArray(raw) ? raw : []).slice(0, 3).map((x) => {
      const src = sources.find((s) => /^https:\/\//.test(s?.url || '') && bare(s.url) === bare(x?.url));
      return { id: `web-${uid()}`, web: true, name: String(x?.name || '').slice(0, 80), kurz: String(x?.kurz || '').slice(0, 120), min: Math.max(5, Math.round(num(x?.minuten, 30))), meat: !!x?.fleisch, dir: '', steps: [],
        ing: (Array.isArray(x?.zutaten) ? x.zutaten : []).map((z) => String(z).slice(0, 90)).filter((z) => z.replace(/[~@\s]/g, '')).slice(0, 24), url: src?.url || '', quelle: src ? bare(src.url).split('/')[0] : '' };
    }).filter((d) => d.name && d.ing.length && !this.hits(no, d));
  },

  form() {
    const p = this.prefs();
    openForm({
      title: 'Was passt euch?',
      hint: 'Gilt für die Ideen und für den Koch.',
      fields: [
        { key: 'people', label: 'Personen', type: 'number', min: 1, max: 8, value: p.people },
        { key: 'shop', label: 'Dein Supermarkt', value: p.shop },
        { key: 'no', label: 'Kommt nie auf den Tisch (mit Komma)', value: p.no, wide: true },
        { key: 'rather', label: 'Lieber selten (mit Komma)', value: p.rather, wide: true },
        ...WEEKDAYS.map((d, i) => ({ key: `d${i}`, label: `${d}: auch für morgen kochen`, type: 'checkbox', value: p.extraDays.includes(i) })),
      ],
      onSave: (d) => this.set({ foodPrefs: { people: Math.max(1, Math.round(num(d.people, 2))), shop: d.shop || 'Supermarkt', no: d.no, rather: d.rather, extraDays: WEEKDAYS.map((_, i) => i).filter((i) => d[`d${i}`]) } }),
    });
  },

  tile(d) {
    return `<button class="dish-tile" data-act="food-open" data-id="${esc(d.id)}"><small>${d.web ? (d.url ? esc(d.quelle) : 'Idee vom Koch') : esc(FOOD_DIRS.find(([k]) => k === d.dir)[1])}</small><b>${esc(d.name)}</b><span>${esc(d.kurz)}</span><em>${this.mins(d)}${d.meat ? '' : ' · ohne Fleisch'}${this.extra() && d.keeps ? ' · gut für morgen' : ''}</em></button>`;
  },
  planned() {
    return this.plan().map((x) => { const d = this.get(x.id); return d ? `<div class="row"><button class="link grow" data-act="food-open" data-id="${esc(x.id)}"><b>${esc(d.name)}</b><br><small class="muted">${this.mins(d)}, ${x.portions} ${x.portions === 1 ? 'Portion' : 'Portionen'}</small></button><button data-act="food-cooked" data-id="${esc(x.id)}">Gekocht</button><button data-act="food-drop" data-id="${esc(x.id)}" aria-label="${esc(d.name)} streichen">✕</button></div>` : ''; }).join('');
  },
  shopping() {
    const list = this.list();
    const group = (title, items) => (items.length ? `<h3>${esc(title)}</h3>${[...items].sort((a, b) => a.done - b.done).map((i) => `<button class="shop${i.done ? ' done' : ''}" data-act="food-tick" data-id="${esc(i.id)}" aria-pressed="${i.done}"><i aria-hidden="true">${i.done ? '✓' : ''}</i><span>${esc(i.name)}</span><small>${esc(this.amount(i.n, i.unit))}</small></button>`).join('')}` : '');
    return `<section class="card"><h2 class="day-head">Einkaufen</h2>${list.length ? group(this.prefs().shop, list.filter((i) => !i.asia)) + group('Asia-Laden', list.filter((i) => i.asia)) : emptyPic('korb', 'Nichts zu holen.')}
      <form id="food-add" class="talk-form"><input name="t" placeholder="Noch etwas dazu" aria-label="Noch etwas auf die Liste" autocomplete="off"><button>Dazu</button></form>
      ${list.some((i) => i.done) ? '<div class="actions"><button data-act="food-clear">Abgehaktes weg</button></div>' : ''}</section>`;
  },
  /* Kleine Karte auf „Heute“ */
  card() {
    const x = this.plan()[0];
    const d = x && this.get(x.id);
    const open = this.list().filter((i) => !i.done).length;
    return `<section class="card"><h2 class="day-head small-head">Essen</h2>${d ? `<p><b>${esc(d.name)}</b><br><span class="small muted">${this.mins(d)}${open ? `, noch ${open} Sachen zu holen` : ', alles da'}</span></p><div class="actions"><button data-act="food-open" data-id="${esc(d.id)}">Rezept</button><button data-act="food-go">Liste</button><button data-act="food-cooked" data-id="${esc(d.id)}">Gekocht</button></div>`
      : `<p>Wie viel Zeit hast du heute zum Kochen?</p><div class="actions">${FOOD_TIMES.map(([t, l]) => `<button data-act="food-quick" data-id="${t}">${l}</button>`).join('')}</div>`}</section>`;
  },
};
const plain$ = (v) => JSON.parse(JSON.stringify(v));

views.food = () => {
  const u = food.ui;
  const picks = food.picks();
  const plan = food.planned();
  return `<div class="head plain"><div><h1>Essen</h1><p>${food.extra() ? 'Heute gleich für morgen mitkochen.' : 'Drei Ideen, eine nehmen, fertig.'}</p></div><button data-act="food-prefs">Was passt euch?</button></div>
    <div class="split"><div class="stack"><section class="card"><h2 class="day-head">Worauf hast du Lust?</h2>
      <div class="segmented food-time" role="group" aria-label="Zeit">${FOOD_TIMES.map(([t, l, s]) => `<button data-act="food-time" data-id="${t}" aria-pressed="${u.time === t}">${l}<small>${s}</small></button>`).join('')}</div>
      <div class="quick" role="group" aria-label="Richtung"><button data-act="food-dir" data-id="" aria-pressed="${!u.dir}">Überrasch mich</button>${FOOD_DIRS.map(([k, l]) => `<button data-act="food-dir" data-id="${k}" aria-pressed="${u.dir === k}">${l}</button>`).join('')}<button data-act="food-veg" aria-pressed="${u.veg}">Heute ohne Fleisch</button></div>
      <div class="dishes">${picks.map((d) => food.tile(d)).join('') || '<p class="empty">Dazu habe ich nichts fertig. Gib mir mehr Zeit oder frag den Koch.</p>'}</div>
      ${food.pool().length > 3 ? '<div class="actions"><button class="primary" data-act="food-roll">Andere Ideen</button></div>' : ''}</section>
    <section class="card"><h2 class="day-head">Den Koch fragen</h2><p class="muted">Er sucht dir echte Rezepte im Netz. Sag ihm, worauf du Lust hast oder was noch im Kühlschrank liegt.</p>
      <div class="quick">${FOOD_ASKS.map((t) => `<button data-act="food-ask" data-id="${t}"${u.busy ? ' disabled' : ''}>${t}</button>`).join('')}</div>
      <form id="food-talk" class="talk-form"><textarea id="food-q" rows="1" placeholder="Ich habe Hendl, Obers und Lauch da" aria-label="Frage an den Koch">${esc(u.draft)}</textarea>${u.busy ? '<button type="button" data-act="food-stop">Stopp</button>' : '<button class="primary">Fragen</button>'}</form>
      <div aria-live="polite">${u.busy ? '<p class="food-wait"><span class="wait"><i></i><i></i><i></i></span> Ich suche gute Rezepte, das dauert oft eine Minute.</p>' : ''}${u.error ? `<p>${esc(u.error)}</p>` : ''}</div>
      ${u.found.length && !u.busy ? `<div class="dishes">${u.found.map((d) => food.tile(d)).join('')}</div>` : ''}</section></div>
    <div class="stack">${plan ? `<section class="card"><h2 class="day-head">Vorgemerkt</h2>${plan}</section>` : ''}${food.shopping()}</div></div>`;
};

document.addEventListener('submit', (e) => {
  if (e.target.id === 'food-talk') { e.preventDefault(); food.cook($('#food-q').value); }
  if (e.target.id === 'food-add') {
    e.preventDefault();
    const t = e.target.elements.t.value.trim().slice(0, 80);
    if (!t) return;
    const i = food.parse(t);
    food.set({ foodList: [...food.list(), { id: uid(), name: i.name, unit: i.unit, n: i.n, asia: false, done: false }] });
    $('#food-add input')?.focus();
  }
});
document.addEventListener('input', (e) => { if (e.target.id === 'food-q') food.ui.draft = e.target.value; });
document.addEventListener('keydown', (e) => { if (e.target.id === 'food-q' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#food-talk').requestSubmit(); } });

const foodActions = {
  'food-time': (id) => { food.ui.time = Number(id); render(); },
  'food-dir': (id) => { food.ui.dir = id; render(); },
  'food-veg': () => { food.ui.veg = !food.ui.veg; render(); },
  'food-quick': (id) => { food.ui.time = Number(id); location.hash = '#food'; },
  'food-go': () => { location.hash = '#food'; },
  'food-roll': () => { food.roll(true); render(); },
  'food-open': (id) => food.open(id),
  'food-n': (id) => food.open(...id.split('|').map((x, i) => (i ? Number(x) : x))),
  'food-close': () => $('#dialog').close(),
  'food-choose': (id) => food.choose(id),
  'food-cooked': (id) => food.cooked(id),
  'food-drop': (id) => food.drop(id),
  'food-tick': (id) => food.set({ foodList: food.list().map((i) => (i.id === id ? { ...i, done: !i.done } : i)) }),
  'food-clear': () => food.set({ foodList: food.list().filter((i) => !i.done) }),
  'food-prefs': () => food.form(),
  'food-ask': (id) => food.cook(id),
  'food-stop': () => food.ui.ctl?.abort(),
};
