'use strict';
/* Welches Bild aus img/art/ zu welchem Kurs gehört; verwandte Kurse teilen sich eines */
const ART = {
  ...Object.fromEntries(Object.entries({
    'plan-prod1': ['prod2'], 'plan-mark1': ['mark2'], 'plan-buha': ['bil'],
    it: ['it', 'digi'], sozio: ['sozio'], math: ['mathvo', 'mathue', 'math2', 'math2ue'], english: ['be1', 'be2', 'wiko', 'wk1', 'wk2'],
    recht: ['recht', 'privat', 'stvo', 'stku', 'gesr', 'unr'], finanz: ['fin1', 'fin2'], statistik: ['statvo', 'statue', 'gstat'],
    vwl: ['vwl', 'mikro', 'makro'], ib: ['ib', 'tib', 'oif'], strategie: ['strat', 'abwl', 'uf1', 'uf2'], wahl: ['wahl', 'ec1', 'ec2', 'ec3'], bachelor: ['ba', 'wiss'],
  }).flatMap(([file, keys]) => keys.map((k) => [`plan-${k}`, file]))),
};
['plan-kore', 'plan-prod1', 'plan-mark1', 'plan-buha'].forEach((id) => { ART[id] = id; });
const artName = (key) => ART[key] || key;

/* Titelbilder: gezeichnete Standardbilder oder eigene Fotos (in IndexedDB, nur auf diesem Gerät) */
const covers = {
  urls: new Map(), // Schlüssel -> Object-URL oder null

  async url(key) {
    if (!this.urls.has(key)) {
      const found = await files.list(`cover:${key}`).catch(() => []);
      this.urls.set(key, found[0] ? URL.createObjectURL(found[0].blob) : null);
    }
    return this.urls.get(key);
  },

  async set(key, file) {
    if (!/^image\//.test(file.type)) return toast('Bitte ein Bild wählen');
    try {
      await files.removeCourse(`cover:${key}`);
      await files.add(`cover:${key}`, file);
    } catch { return toast('Bild konnte nicht gespeichert werden'); }
    this.urls.delete(key);
    render();
  },

  async paint(el, key) {
    const url = await this.url(key);
    if (url && el.isConnected) el.style.backgroundImage = `url("${url}")`;
  },

  decorate(page, id) {
    const head = $('#main .head');
    if (head) {
      const key = id && page === 'courses' && course(id) ? id : page;
      head.classList.add('banner');
      // eigenes Bild aus img/art/, solange es fehlt bleibt der Farbverlauf stehen
      head.insertAdjacentHTML('beforeend', `<div class="art art-${page}" style="--img:url('${new URL(`img/art/${artName(id && page === 'courses' && course(id) ? id : page)}.jpg`, location.href).href}')"><label class="btn cover-btn">Bild ändern<input type="file" accept="image/*" hidden data-cover="${esc(key)}"></label></div>`);
      this.paint($('.art', head), key);
    }
    $$('a.course').forEach((a) => {
      const key = a.hash.split('/')[1];
      $('.cover', a).style.backgroundImage = `url("img/art/${artName(key)}.jpg"), linear-gradient(135deg, var(--cc), color-mix(in srgb, var(--cc), #10202a 38%))`;
      this.paint($('.cover', a), key);
    });
  },
};
