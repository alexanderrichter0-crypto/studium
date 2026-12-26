'use strict';
/* Essen: Zeit und Richtung antippen, drei Ideen, fertige Einkaufsliste. Neues sucht der Koch (Claude) im Netz. */
const FOOD_TIMES = [[15, 'Schnell', 'bis 15 Min'], [30, 'Normal', 'bis 30 Min'], [60, 'Gemütlich', 'bis 1 Std'], [999, 'Egal', 'auch lange']];
const FOOD_ASKS = ['Etwas ganz Neues', 'Neues mit Hendl', 'Vegetarisch und sättigend', 'Burger mal anders'];

const FOOD_PICS = { cremig: 'pfanne', indisch: 'curry', asia: 'nudeln', mediterran: 'oel', deftig: 'gulasch', burger: 'burger' };

/* Gerichte mit eigenem Bild; alle anderen nehmen das Bild ihrer Richtung */
const DISH_PICS = Object.fromEntries(Object.entries({
  spaghetti: 'carbonara pestopasta bolognese',
  schnitzel: 'schnitzel',
  wrap: 'hendlwraps quesadillas',
  ofengemuese: 'ofenfeta kumpir',
  suppe: 'linseneintopf',
  spaetzle: 'kaesespaetzle',
  gnocchi: 'gnocchi',
  tofu: 'teriyakitofu',
  wokreis: 'eierreis',
  salat: 'halloumicouscous',
  shakshuka: 'shakshuka',
  flammkuchen: 'flammkuchen',
  schmarrn: 'kaiserschmarrn',
  risotto: 'zitronenrisotto',
  keule: 'senfhendl paprikahendl honighendl',
  steak: 'steak',
  kichercurry: 'chana chanaaloo kokoschana chanamasala pastaceci',
  dalnaan: 'dal daltadka linsenknoedel',
  paneer: 'palakpaneer butterpaneer matarpaneer tikkamasala',
  tofucurry: 'thaicurry gemuesekorma kungpaotofu',
  sesamnudeln: 'erdnussnudeln satay sesamnudeln chilinudeln',
  udon: 'chowmein yakiudon',
  zitronenpasta: 'zitronenpasta cacio aglio limone alfredo onepot brokkolipasta',
  erdgulasch: 'erdaepfelgulasch fiakergulasch szegediner',
  bibimbap: 'bibimbap eggroll',
  senfpasta: 'senfpasta',
  salbeignocchi: 'salbeignocchi',
  fleckerl: 'krautfleckerl eiernockerl grenadier haschee',
  blechhendl: 'blechhendl wurstblech',
}).flatMap(([name, ids]) => ids.split(' ').map((id) => [id, name])));

const food = {
  ui: { tab: 'ideen', time: 30, dir: '', veg: false, seen: [], pick: [], key: '', draft: '', busy: false, error: '', found: [], ctl: null, portions: 0, have: [], book: 'mine', find: '', form: null, cook: null, timers: [], paste: '', add: '', bag: false },
  /* Merkt sich auf diesem Gerät, wo man war: Filter, Ideen, Fund vom Koch, halb Getipptes */
  keep() {
    const { busy, error, ctl, portions, have, ...rest } = this.ui;
    try { localStorage.setItem('study.food', JSON.stringify(rest)); } catch { /* dann eben nur bis zum Neuladen */ }
  },
  prefs() { return { people: 2, extraDays: [], no: '', rather: '', shop: 'Supermarkt', ...state.settings.foodPrefs }; },
  plan() { return state.settings.foodPlan || []; },
  list() { return state.settings.foodList || []; },
  log() { return state.settings.foodLog || []; },
  set(patch) { Object.assign(state.settings, patch); store.save(); },
  get(id) { return book.get(id) || DISHES.find((d) => d.id === id) || this.ui.found.find((d) => d.id === id) || this.plan().find((p) => p.dish?.id === id)?.dish; },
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
    return book.dishes().filter((d) => d.ing.length && d.min <= time && (!dir || d.dir === dir) && !(veg && d.meat) && !this.hits(p.no, d));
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

  line(i, f) { return `${amounts.show(i.n * f, i.unit)} ${i.name}`.trim(); },

  /* ---- Liste. by = wie viel davon zu welchem Gericht gehört, man = auch von Hand dazugeschrieben ---- */
  put(list, i, n, id) {
    const old = list.find((x) => !x.done && x.unit === i.unit && !!x.n === !!n && amounts.key(x.name) === amounts.key(i.name));
    const item = old || { id: uid(), name: i.name, unit: i.unit, n: 0, asia: i.asia, done: false };
    if (!old) list.push(item);
    else if (!old.by && !old.of) old.man = true;
    item.n += n;
    if (id) item.by = { ...item.by, [id]: (item.by?.[id] || 0) + n }; else item.man = true;
  },
  /* Nimmt den Anteil eines Gerichts wieder heraus; Abgehaktes nur, wenn all gesetzt ist */
  strip(list, id, all) {
    return list.filter((x) => {
      if (x.done && !all) return true;
      if (!x.by) return !(x.of?.length === 1 && x.of[0] === id);
      if (!(id in x.by)) return true;
      x.n = Math.max(0, x.n - x.by[id]);
      delete x.by[id];
      return x.man || Object.keys(x.by).length > 0;
    });
  },
  /* Vormerken oder Menge ändern: Gericht kommt auf den Plan, die Zutaten auf die Liste, Gleiches wird zusammengezählt */
  choose(id) {
    const dish = this.get(id);
    if (!dish) return;
    const was = this.plan().find((x) => x.id === id);
    const portions = this.ui.portions || this.portions();
    const list = this.strip(plain$(this.list()), id);
    dish.ing.map((x) => amounts.parse(x)).forEach((i, k) => {
      if (i.home || (!was && this.ui.have.includes(k))) return;
      let n = i.n * portions / (dish.for || 2);
      const got = was ? list.filter((x) => x.done && x.unit === i.unit && x.by && id in x.by && amounts.key(x.name) === amounts.key(i.name)) : [];
      if (got.length) { n -= got.reduce((sum, x) => sum + x.by[id], 0); if (n < 0.01) return; }
      if (was?.have?.includes(k)) return;
      this.put(list, i, n, id);
    });
    const built = DISHES.some((d) => d.id === id) && !book.get(id);
    const next = { id, portions, have: was ? was.have || [] : this.ui.have, ...(built ? {} : { dish: plain$(dish) }) };
    this.set({ foodList: list, foodPlan: was ? this.plan().map((x) => (x.id === id ? next : x)) : [...this.plan(), next] });
    $('#dialog').close();
    sound.play('ok');
    toast(was ? 'Menge geändert, die Liste passt wieder' : 'Vorgemerkt, Zutaten stehen auf der Liste');
  },
  cooked(id) {
    const d = this.get(id);
    this.set({ foodPlan: this.plan().filter((x) => x.id !== id), foodList: this.strip(plain$(this.list()), id, true), foodLog: [...this.log(), { id, date: today(), name: d?.name || '', meat: !!d?.meat }].slice(-40) });
    sound.play('ok');
    toast('Mahlzeit!');
  },
  /* Von der Liste geht nur, was zu diesem Gericht gehört */
  drop(id) { this.set({ foodPlan: this.plan().filter((x) => x.id !== id), foodList: this.strip(plain$(this.list()), id) }); },

  links(d) {
    const q = encodeURIComponent(`${d.name} Rezept`);
    const a = (href, label) => `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
    return a(`https://www.tiktok.com/search?q=${q}`, 'TikTok') + a(`https://www.instagram.com/explore/search/keyword/?q=${q}`, 'Instagram') + a(`https://www.youtube.com/results?search_query=${q}`, 'YouTube');
  },
  open(id, portions) {
    const d = this.get(id);
    if (!d) return;
    const planned = this.plan().find((x) => x.id === id);
    const n = this.ui.portions = Math.max(0.25, Math.min(40, portions || planned?.portions || this.portions()));
    const f = n / (d.for || 2);
    const ing = d.ing.map((x, k) => ({ ...amounts.parse(x), k }));
    const shop = ing.filter((i) => !i.home);
    const home = ing.filter((i) => i.home);
    const count = ing.filter((i) => i.n);
    const saved = !!book.get(id);
    const have = planned ? planned.have || [] : this.ui.have;
    const row = (i) => `<b>${esc(amounts.show(i.n * f, i.unit))}</b><span>${esc(i.name)}${i.asia ? ' <small>Asia-Laden</small>' : ''}</span>`;
    const dialog = $('#dialog');
    const top = dialog.open ? dialog.scrollTop : 0;
    dialog.innerHTML = `<div class="dish"><h2>${esc(d.name)}</h2>${d.kurz ? `<p class="muted">${esc(d.kurz)}</p>` : ''}
      <div class="actions dish-tools"><button data-act="book-keep" data-id="${esc(id)}" aria-pressed="${saved}">${saved ? '♥ Gemerkt' : '♡ Merken'}</button><button data-act="book-edit" data-id="${esc(id)}">Ändern</button><span class="small muted">${this.mins(d)}</span></div>
      ${d.note ? `<p class="dish-note">${esc(d.note)}</p>` : ''}
      ${ing.length ? `<div class="portion"><button data-act="food-n" data-id="${esc(id)}|${Math.max(1, Math.ceil(n) - 1)}" aria-label="Eine Portion weniger"${n <= 1 ? ' disabled' : ''}>−</button><b>${fmtNum(n)} ${n === 1 ? 'Portion' : 'Portionen'}</b><button data-act="food-n" data-id="${esc(id)}|${Math.floor(n) + 1}" aria-label="Eine Portion mehr">+</button></div>` : ''}
      ${shop.length ? `<h3>Zutaten</h3>${planned ? '' : '<p class="small muted">Tippe an, was du schon daheim hast.</p>'}<ul class="ing">${shop.map((i) => `<li${have.includes(i.k) ? ' class="have"' : ''}>${planned ? row(i) : `<button data-act="food-have" data-id="${esc(id)}|${i.k}" aria-pressed="${have.includes(i.k)}">${row(i)}</button>`}</li>`).join('')}</ul>` : ''}
      ${home.length ? `<p class="small muted">Hast du wohl daheim: ${home.map((i) => esc(this.line(i, f))).join(', ')}${d.own ? '' : ', Öl, Salz, Pfeffer'}</p>` : ''}
      ${count.length ? `<details class="calc"><summary>Ich habe eine andere Menge da</summary><p class="small muted">Sag, wie viel du von einer Zutat hast. Der Rest wird darauf umgerechnet.</p><div class="calc-row"><select aria-label="Zutat">${count.map((i) => `<option value="${i.k}">${esc(i.name)}, in ${i.unit === 'Stk' ? 'Stück' : esc(i.unit)}</option>`).join('')}</select><input type="number" inputmode="decimal" min="0" step="any" placeholder="Menge" aria-label="Menge"><button data-act="food-calc" data-id="${esc(id)}">Umrechnen</button></div></details>` : ''}
      ${d.steps?.length ? `<h3>So geht's</h3><ol>${d.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${d.url ? `<p><a class="btn" href="${esc(d.url)}" target="_blank" rel="noopener">Rezept öffnen: ${esc(d.quelle)}</a></p>` : d.web && !d.own ? '<p class="small muted">Dazu habe ich keine geprüfte Seite. Such es am besten als Video.</p>' : ''}
      <h3>Als Video suchen</h3><div class="actions">${this.links(d)}</div>
      <div class="buttons"><button data-act="food-close">Zu</button>${d.steps?.length ? `<button class="${planned ? 'primary' : ''}" data-act="cook-start" data-id="${esc(id)}">Kochen</button>` : ''}${!planned ? `<button class="primary" data-act="food-choose" data-id="${esc(id)}">Vormerken</button>` : Math.abs(planned.portions - n) > 0.01 ? `<button class="primary" data-act="food-choose" data-id="${esc(id)}">Menge ändern</button>` : ''}</div></div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = top;
  },
  /* Berechner: „Ich habe 450 g davon“ ergibt die Portionen */
  calc(id) {
    const i = amounts.parse(this.get(id).ing[Number($('.calc select').value)]);
    const n = num($('.calc input').value);
    if (!(n > 0)) return toast('Schreib noch die Menge dazu');
    this.open(id, n / i.n * (this.get(id).for || 2));
    $('#dialog').scrollTop = 0;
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
      this.keep();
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
    return `<button class="dish-tile" data-act="food-open" data-id="${esc(d.id)}">${pic(DISH_PICS[d.id] || FOOD_PICS[d.dir] || (d.own ? 'pinsel' : 'koch'), 'small')}<small>${book.get(d.id) ? '<i class="heart">♥</i> ' : ''}${esc(FOOD_DIRS.find(([k]) => k === d.dir)?.[1] || d.quelle || (d.own ? 'Eigenes Rezept' : 'Idee vom Koch'))}</small><b>${esc(d.name)}</b>${d.kurz ? `<span>${esc(d.kurz)}</span>` : ''}<em>${this.mins(d)}${d.meat ? '' : ' · ohne Fleisch'}${this.extra() && d.keeps ? ' · gut für morgen' : ''}</em></button>`;
  },
  planned() {
    return this.plan().map((x) => { const d = this.get(x.id); return d ? `<div class="row"><button class="link grow" data-act="food-open" data-id="${esc(x.id)}"><b>${esc(d.name)}</b><br><small class="muted">${this.mins(d)}, ${fmtNum(x.portions)} ${x.portions === 1 ? 'Portion' : 'Portionen'}</small></button><button data-act="food-cooked" data-id="${esc(x.id)}">Gekocht</button><button data-act="food-drop" data-id="${esc(x.id)}" aria-label="${esc(d.name)} streichen">✕</button></div>` : ''; }).join('');
  },
  /* Sortiert nach Laden und Abteilung. Abgehaktes wandert in den Wagen. */
  shopping() {
    const list = this.list();
    const open = list.filter((i) => !i.done);
    const bag = list.filter((i) => i.done);
    const row = (i) => `<div class="shop${i.done ? ' done' : ''}"><button class="shop-tick" data-act="food-tick" data-id="${esc(i.id)}" aria-pressed="${i.done}"><i aria-hidden="true">${i.done ? '✓' : ''}</i><span>${esc(i.name)}</span></button><button class="shop-n" data-act="food-item" data-id="${esc(i.id)}" aria-label="${esc(i.name)} ändern">${esc(amounts.buy(i.n, i.unit)) || '…'}</button></div>`;
    const shop = (title, items) => (items.length ? `<h3>${esc(title)}</h3>${AISLES.map(([k, l]) => { const part = items.filter((i) => aisleOf(i) === k); return part.length ? `<h4 class="aisle">${l}</h4>${part.map(row).join('')}` : ''; }).join('')}` : '');
    const asia = open.filter((i) => i.asia);
    return `<section class="card shopping has-pic">${list.length ? pic('tasche', 'corner') : ''}<h2 class="day-head">Einkaufen</h2>
      <form id="food-add" class="talk-form"><input name="t" value="${esc(this.ui.add)}" placeholder="Milch, 6 Eier, Brot" aria-label="Noch etwas auf die Liste" autocomplete="off"><button>Dazu</button></form>
      ${list.length ? `<div class="bar" role="progressbar" aria-label="Im Wagen" aria-valuemin="0" aria-valuemax="${list.length}" aria-valuenow="${bag.length}"><i style="width:${Math.round(bag.length / list.length * 100)}%"></i></div>` : emptyPic('tasche', 'Nichts zu holen.')}
      ${shop(this.prefs().shop, open.filter((i) => !i.asia))}${asia.length ? `<h3>Asia-Laden</h3>${asia.map(row).join('')}` : ''}
      ${list.length && !open.length ? '<p class="empty">Alles im Wagen.</p>' : ''}
      ${bag.length ? `<div class="actions bag"><button data-act="food-bag" aria-expanded="${this.ui.bag}">Im Wagen (${bag.length})</button><button data-act="food-clear">Abgehaktes weg</button></div>${this.ui.bag ? bag.map(row).join('') : ''}` : ''}</section>`;
  },
  item(id) {
    const i = this.list().find((x) => x.id === id);
    if (!i) return;
    const cut = (part) => this.set({ foodList: this.list().map((x) => (x.id === id ? { ...x, ...part } : x)).filter((x) => !x.gone) });
    openForm({
      title: i.name,
      hint: 'Die Abteilung merke ich mir für das nächste Mal.',
      fields: [
        { key: 'name', label: 'Was', value: i.name, required: true },
        { key: 'amount', label: 'Menge', value: amounts.show(i.n, i.unit) },
        { key: 'aisle', label: 'Abteilung', type: 'select', options: AISLES, value: aisleOf(i) },
        { key: 'asia', label: 'Laden', type: 'select', options: [['', this.prefs().shop], ['1', 'Asia-Laden']], value: i.asia ? '1' : '' },
      ],
      onSave: (d) => {
        const x = amounts.parse(`${d.amount} ${d.name}`.trim());
        const changed = d.amount !== amounts.show(i.n, i.unit);
        if (d.aisle !== aisleOf({ ...i, name: d.name })) state.settings.foodAisles = { ...state.settings.foodAisles, [amounts.key(d.name)]: d.aisle };
        cut({ name: d.name.slice(0, 80), asia: !!d.asia, ...(changed ? { n: x.n, unit: x.unit } : {}) });
      },
      onDelete: () => cut({ gone: true }),
    });
  },
  /* Kleine Karte auf „Heute“ */
  card() {
    const x = this.plan()[0];
    const d = x && this.get(x.id);
    const open = this.list().filter((i) => !i.done).length;
    return `<section class="card"><h2 class="day-head small-head">Essen</h2>${cook.resume()}${cook.at ? '' : d ? `<p><b>${esc(d.name)}</b><br><span class="small muted">${this.mins(d)}${open ? `, noch ${open} Sachen zu holen` : ', alles da'}</span></p><div class="actions"><button data-act="food-open" data-id="${esc(d.id)}">Rezept</button><button data-act="food-go">Einkaufen</button><button data-act="food-cooked" data-id="${esc(d.id)}">Gekocht</button></div>`
      : `<p>Wie viel Zeit hast du heute zum Kochen?</p><div class="actions">${FOOD_TIMES.map(([t, l]) => `<button data-act="food-quick" data-id="${t}">${l}</button>`).join('')}</div>`}</section>`;
  },
};
const plain$ = (v) => JSON.parse(JSON.stringify(v));
try { Object.assign(food.ui, JSON.parse(localStorage.getItem('study.food'))); } catch { /* neu anfangen */ }

views.food = () => {
  const u = food.ui;
  const picks = food.picks();
  const plan = food.planned();
  const left = food.list().filter((i) => !i.done).length;
  const tab = ['ideen', 'rezepte', 'einkauf'].includes(u.tab) ? u.tab : 'ideen';
  food.keep();
  const side = `${plan ? `<section class="card"><h2 class="day-head">Vorgemerkt</h2>${plan}</section>` : ''}`;
  const ideas = () => `<div class="split"><div class="stack"><section class="card"><h2 class="day-head">Worauf hast du Lust?</h2>
      <div class="segmented food-time" role="group" aria-label="Zeit">${FOOD_TIMES.map(([t, l, s]) => `<button data-act="food-time" data-id="${t}" aria-pressed="${u.time === t}">${l}<small>${s}</small></button>`).join('')}</div>
      <div class="quick" role="group" aria-label="Richtung"><button data-act="food-dir" data-id="" aria-pressed="${!u.dir}">Überrasch mich</button>${FOOD_DIRS.map(([k, l]) => `<button data-act="food-dir" data-id="${k}" aria-pressed="${u.dir === k}">${l}</button>`).join('')}<button data-act="food-veg" aria-pressed="${u.veg}">Heute ohne Fleisch</button></div>
      <div class="dishes">${picks.map((d) => food.tile(d)).join('') || '<p class="empty">Dazu habe ich nichts fertig. Gib mir mehr Zeit oder frag den Koch.</p>'}</div>
      ${food.pool().length > 3 ? '<div class="actions"><button class="primary" data-act="food-roll">Andere Ideen</button></div>' : ''}</section>
    <section class="card has-pic">${pic('koch', 'corner')}<h2 class="day-head">Den Koch fragen</h2><p class="muted">Er sucht dir echte Rezepte im Netz. Sag ihm, worauf du Lust hast oder was noch im Kühlschrank liegt.</p>
      <div class="quick">${FOOD_ASKS.map((t) => `<button data-act="food-ask" data-id="${t}"${u.busy ? ' disabled' : ''}>${t}</button>`).join('')}</div>
      <form id="food-talk" class="talk-form"><textarea id="food-q" rows="1" placeholder="Ich habe Hendl, Obers und Lauch da" aria-label="Frage an den Koch">${esc(u.draft)}</textarea>${u.busy ? '<button type="button" data-act="food-stop">Stopp</button>' : '<button class="primary">Fragen</button>'}</form>
      <div aria-live="polite">${u.busy ? '<p class="food-wait"><span class="wait"><i></i><i></i><i></i></span> Ich suche gute Rezepte, das dauert oft eine Minute.</p>' : ''}${u.error ? `<p>${esc(u.error)}</p>` : ''}</div>
      ${u.found.length && !u.busy ? `<div class="dishes">${u.found.map((d) => food.tile(d)).join('')}</div>` : ''}</section></div>
    <div class="stack">${side}<div class="wide-only">${food.shopping()}</div></div></div>`;
  return `<div class="head plain"><div class="food-hello">${food.extra() ? pic('bento') : ''}<div><h1>Essen</h1><p>${food.extra() ? 'Heute gleich für morgen mitkochen.' : 'Drei Ideen, eine nehmen, fertig.'}</p></div></div><button data-act="food-prefs">Was passt euch?</button></div>
    <div class="segmented food-tabs" role="group" aria-label="Bereich">${[['ideen', 'Ideen'], ['rezepte', 'Rezepte'], ['einkauf', `Einkauf${left ? ` (${left})` : ''}`]].map(([k, l]) => `<button data-act="food-tab" data-id="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
    ${cook.resume()}${tab === 'ideen' ? ideas() : tab === 'rezepte' ? book.view() : `<div class="split"><div class="stack">${food.shopping()}</div><div class="stack">${side}</div></div>`}`;
};

document.addEventListener('submit', (e) => {
  if (e.target.id === 'food-talk') { e.preventDefault(); food.cook($('#food-q').value); }
  if (e.target.id === 'food-add') {
    e.preventDefault();
    const parts = e.target.elements.t.value.split(/[;\n]|,(?!\d)/).map((t) => t.trim().slice(0, 80)).filter(Boolean);
    if (!parts.length) return;
    const list = plain$(food.list());
    for (const t of parts) { const i = amounts.parse(t); if (i.name) food.put(list, i, i.n); }
    food.ui.add = '';
    food.set({ foodList: list });
    $('#food-add input')?.focus();
  }
});
document.addEventListener('input', (e) => { if (e.target.id === 'food-q') { food.ui.draft = e.target.value; food.keep(); } if (e.target.closest?.('#food-add')) { food.ui.add = e.target.value; food.keep(); } });
document.addEventListener('keydown', (e) => { if (e.target.id === 'food-q' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#food-talk').requestSubmit(); } });

const foodActions = {
  ...bookActions,
  ...cookActions,
  'food-time': (id) => { food.ui.time = Number(id); render(); },
  'food-dir': (id) => { food.ui.dir = id; render(); },
  'food-veg': () => { food.ui.veg = !food.ui.veg; render(); },
  'food-quick': (id) => { food.ui.time = Number(id); food.ui.tab = 'ideen'; location.hash = '#food'; },
  'food-go': () => { food.ui.tab = 'einkauf'; location.hash = '#food'; },
  'food-roll': () => { food.roll(true); render(); },
  'food-tab': (id) => { food.ui.tab = id; render(); },
  'food-open': (id) => { food.ui.have = []; food.open(id); },
  'food-have': (id) => { const [dish, k] = id.split('|'); const h = food.ui.have; food.ui.have = h.includes(Number(k)) ? h.filter((x) => x !== Number(k)) : [...h, Number(k)]; food.open(dish, food.ui.portions); },
  'food-calc': (id) => food.calc(id),
  'food-item': (id) => food.item(id),
  'food-bag': () => { food.ui.bag = !food.ui.bag; render(); },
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
