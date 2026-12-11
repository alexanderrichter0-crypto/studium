'use strict';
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
      head.style.backgroundImage = `url("img/${page}.svg")`;
      head.insertAdjacentHTML('beforeend', `<label class="btn cover-btn">Bild ändern<input type="file" accept="image/*" hidden data-cover="${esc(key)}"></label>`);
      this.paint(head, key);
    }
    $$('a.course').forEach((a) => this.paint($('.cover', a), a.hash.split('/')[1]));
  },
};
