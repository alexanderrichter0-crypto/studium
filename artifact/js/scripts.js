'use strict';
/* Dateien im Claude-Konto (assets) und alles rund um PDFs: Text holen, Seiten als Bild, Ansehen */
const FILE_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv' };
const typeOf = (file) => FILE_TYPES[(file.name || '').split('.').pop().toLowerCase()] || (Object.values(FILE_TYPES).includes(file.type) ? file.type : '');
const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

const fileMem = new Map(); // Ersatz, falls der Browser keine IndexedDB erlaubt
const runDb = files.run.bind(files);
Object.assign(files, {
  async local(id) { try { return (await runDb('readonly', (s) => s.get(id))) || fileMem.get(id); } catch { return fileMem.get(id); } },
  async cache(entry) { try { await runDb('readwrite', (s) => s.put(entry)); } catch { fileMem.set(entry.id, entry); } },
  async forget(id) { fileMem.delete(id); try { await runDb('readwrite', (s) => s.delete(id)); } catch { /* war nie da */ } },
  async get(id) {
    const here = await this.local(id);
    if (here) return here;
    const meta = state.files.find((f) => f.id === id);
    if (!meta?.asset) return null;
    const res = await fetch(`/_blob/${meta.asset}`);
    if (!res.ok) throw new Error('Datei nicht erreichbar');
    const entry = { ...meta, blob: new Blob([await res.blob()], { type: meta.type }) };
    await this.cache(entry);
    return entry;
  },
  async put(entry) {
    await this.cache(entry);
    const { blob, ...meta } = entry;
    state.files = [...state.files.filter((f) => f.id !== meta.id), { ...meta, size: blob.size, type: blob.type }];
    store.save();
  },
  add(courseId, file) {
    const type = typeOf(file) || file.type;
    return this.put({ id: uid(), courseId, name: file.name || 'Bild', added: today(), blob: type === file.type ? file : new Blob([file], { type }) });
  },
  /* Was noch nicht im Konto liegt, hochladen */
  async pushOpen() {
    const open = state.files.filter((f) => !f.asset && !f.bad);
    if (!open.length) return;
    const assets = await service('assets');
    if (!assets) return;
    for (const meta of open) {
      const entry = await this.local(meta.id);
      if (!entry) continue; // liegt auf einem anderen Gerät
      let done;
      try { done = await assets.upload(entry.blob, { type: entry.blob.type }); }
      catch (e) {
        if (!['too_large', 'unsupported_type', 'invalid_request', 'quota_or_state'].includes(e?.code)) throw e;
        const f = state.files.find((x) => x.id === meta.id);
        if (f) f.bad = true;
        toast(e.code === 'quota_or_state' ? 'Der Speicher für Dateien ist voll' : `„${meta.name}“ kann nur auf diesem Gerät bleiben`);
        continue;
      }
      const f = state.files.find((x) => x.id === meta.id);
      if (f) f.asset = done.id; else assets.delete(done.id).catch(() => {}); // inzwischen gelöscht
    }
    renderFiles();
  },
  async remove(id) {
    const meta = state.files.find((f) => f.id === id);
    await this.forget(id);
    await this.forget(`${id}:text`);
    pdf.docs.delete(id);
    if (!meta) return;
    state.files = state.files.filter((f) => f.id !== id);
    store.save();
    if (meta.asset || meta.textAsset) {
      const assets = await service('assets');
      for (const a of [meta.asset, meta.textAsset]) if (a) await assets?.delete(a).catch(() => {});
    }
  },
  async clear() { fileMem.clear(); try { await runDb('readwrite', (s) => s.clear()); } catch { /* egal */ } },
  async adopt() {},
});

const pdf = {
  docs: new Map(),
  lib() {
    this.loading ??= new Promise((resolve, reject) => {
      const s = Object.assign(document.createElement('script'), { src: 'lib/pdf.min.js' });
      s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', location.href).href; resolve(pdfjsLib); };
      s.onerror = () => { this.loading = null; reject(new Error('PDF-Anzeige lädt nicht')); };
      document.head.append(s);
    });
    return this.loading;
  },
  open(id) {
    if (!this.docs.has(id)) {
      const job = (async () => {
        const [lib, entry] = await Promise.all([this.lib(), files.get(id)]);
        if (!entry) throw new Error('Die Datei liegt nur auf einem anderen Gerät');
        return lib.getDocument({ data: await entry.blob.arrayBuffer(), isEvalSupported: false }).promise;
      })();
      job.catch(() => this.docs.delete(id));
      this.docs.set(id, job);
    }
    return this.docs.get(id);
  },
  async draw(id, n, width, canvas = document.createElement('canvas')) {
    const page = await (await this.open(id)).getPage(n);
    const view = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    canvas.width = Math.round(view.width);
    canvas.height = Math.round(view.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
    return canvas;
  },
  async image(id, n) {
    const canvas = await this.draw(id, n, 1100);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild'))), 'image/jpeg', 0.85));
  },

  /* Text aller Seiten als Liste. Reihenfolge: dieses Gerät, Konto, neu aus dem PDF */
  texts: new Map(),
  async text(id) {
    if (this.texts.has(id)) return this.texts.get(id);
    const meta = state.files.find((f) => f.id === id);
    let pages = (await files.local(`${id}:text`))?.pages;
    if (!pages && meta?.textAsset) pages = await fetch(`/_blob/${meta.textAsset}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!pages) {
      const doc = await this.open(id);
      pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const { items } = await (await doc.getPage(n)).getTextContent();
        pages.push(items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim());
      }
    }
    this.texts.set(id, pages);
    await files.cache({ id: `${id}:text`, courseId: 'text', pages });
    return pages;
  },
  async saveText(id, pages) {
    this.texts.set(id, pages);
    await files.cache({ id: `${id}:text`, courseId: 'text', pages });
    const assets = await service('assets');
    const meta = state.files.find((f) => f.id === id);
    if (!assets || !meta) return;
    const old = meta.textAsset;
    const done = await assets.upload(new Blob([JSON.stringify(pages)], { type: 'application/json' }), { type: 'application/json' }).catch(() => null);
    if (done) { meta.textAsset = done.id; if (old) assets.delete(old).catch(() => {}); }
  },
};

/* Skript im Vollbild lesen; von jeder Seite aus kann man Claude fragen */
async function openReader(id, at = 1) {
  const meta = state.files.find((f) => f.id === id);
  $('.reader')?.remove();
  const el = document.createElement('div');
  el.className = 'reader';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', meta.name);
  el.innerHTML = `<header><button data-r="close">Schließen</button><b>${esc(meta.name)}</b><span class="muted" data-count></span>${isPdf(meta) ? '<button class="primary" data-r="ask">Seite erklären</button>' : ''}</header><div class="pages"><p class="empty">Lädt …</p></div>`;
  document.body.append(el);
  document.body.classList.add('studying');
  const box = $('.pages', el);
  let current = at;
  const close = () => { el.remove(); document.body.classList.remove('studying'); document.removeEventListener('keydown', keys); };
  const keys = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', keys);
  $('[data-r="close"]', el).onclick = close;
  try {
    if (!isPdf(meta)) {
      const entry = await files.get(id);
      if (!entry) throw new Error('Die Datei liegt nur auf einem anderen Gerät');
      if (/^image\//.test(entry.blob.type)) box.innerHTML = `<img alt="${esc(meta.name)}" src="${URL.createObjectURL(entry.blob)}">`;
      else { box.innerHTML = '<pre></pre>'; $('pre', box).textContent = await entry.blob.text(); }
      return;
    }
    const doc = await pdf.open(id);
    const size = (await doc.getPage(1)).getViewport({ scale: 1 });
    const width = Math.min(1000, box.clientWidth - 16);
    box.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `<canvas data-page="${i + 1}" role="img" aria-label="Seite ${i + 1}" style="width:${width}px;aspect-ratio:${size.width}/${size.height}"></canvas>`).join('');
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    // nur Seiten in der Nähe zeichnen, sonst geht am iPad der Speicher aus
    const near = new IntersectionObserver((list) => list.forEach(async ({ target: c, isIntersecting }) => {
      const n = Number(c.dataset.page);
      if (!isIntersecting) { c.width = c.height = 1; delete c.dataset.on; return; }
      if (c.dataset.on) return;
      c.dataset.on = '1';
      try { const drawn = await pdf.draw(id, n, width * sharp); if (!c.dataset.on) return; c.width = drawn.width; c.height = drawn.height; c.style.aspectRatio = `${drawn.width}/${drawn.height}`; c.getContext('2d').drawImage(drawn, 0, 0); } catch { delete c.dataset.on; }
    }), { root: box, rootMargin: '120% 0px' });
    const seen = new IntersectionObserver((list) => list.forEach((x) => { if (x.isIntersecting) { current = Number(x.target.dataset.page); $('[data-count]', el).textContent = `${current} / ${doc.numPages}`; } }), { root: box, rootMargin: '-45% 0px -45% 0px' });
    $$('canvas', box).forEach((c) => { near.observe(c); seen.observe(c); });
    $(`[data-page="${at}"]`, box)?.scrollIntoView();
    $('[data-r="ask"]', el).onclick = () => { close(); teacher.askPage(meta, current); };
  } catch (e) { box.innerHTML = `<p class="empty">${esc(e.message || 'Die Datei lässt sich nicht öffnen')}</p>`; }
}

/* Reiter „Unterlagen“ */
function courseFiles(c) {
  return `<section class="card"><h2>Unterlagen</h2><div id="files" data-course="${esc(c.id)}"></div>
    <label class="btn primary">+ Skript ablegen<input type="file" multiple hidden data-script="${esc(c.id)}" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.md,.csv"></label>
    <p class="small muted">Am besten als PDF, höchstens 32 MB je Datei. PowerPoint und Word vorher als PDF speichern.</p></section>`;
}
function renderFiles() {
  const el = $('#files');
  if (!el) return;
  const list = state.files.filter((f) => f.courseId === el.dataset.course).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  el.innerHTML = list.map((f) => `<div class="script"><div class="row"><span class="grow"><b>${esc(f.name)}</b><br><span class="small muted">${[`${fmtNum(Math.max(0.1, f.size / 1048576))} MB`, f.pages ? `${f.pages} Seiten` : '', f.asset ? '' : f.bad ? 'nur auf diesem Gerät' : 'wird hochgeladen'].filter(Boolean).join(' · ')}</span></span>
      <button data-act="script-open" data-id="${esc(f.id)}|1">Öffnen</button><button class="danger" data-act="script-drop" data-id="${esc(f.id)}" aria-label="${esc(f.name)} löschen">✕</button></div>
      ${!isPdf(f) ? '' : f.outline?.length ? `<details${list.length === 1 ? ' open' : ''}><summary>${f.outline.length} Kapitel</summary>${f.outline.map((k, i) => `<div class="part"><div class="grow"><b>${esc(k.name)}</b><small>Seite ${k.von}${k.bis > k.von ? ` bis ${k.bis}` : ''}</small><p>${esc(k.kurz)}</p></div>
        <div class="actions"><button data-act="script-open" data-id="${esc(f.id)}|${k.von}">Lesen</button><button data-act="part-explain" data-id="${esc(f.id)}|${i}">Erklären</button><button data-act="part-cards" data-id="${esc(f.id)}|${i}">Karten machen</button></div></div>`).join('')}
        <div class="actions"><button class="primary" data-act="parts-take" data-id="${esc(f.id)}">Kapitel übernehmen</button><button data-act="script-read" data-id="${esc(f.id)}">Neu lesen</button></div></details>`
    : `<div class="actions"><button class="primary" data-act="script-read" data-id="${esc(f.id)}">Von Claude lesen lassen</button><span class="small muted">Findet die Kapitel. Danach macht er dir Karten daraus.</span></div>`}</div>`).join('') || '<p class="empty">Noch kein Skript da.</p>';
}
document.addEventListener('change', async (e) => {
  if (!e.target.matches('[data-script]')) return;
  const no = [];
  for (const f of [...e.target.files]) {
    if (!typeOf(f)) no.push(`${f.name}: bitte als PDF speichern`);
    else if (f.size > 32 * 1048576) no.push(`${f.name}: größer als 32 MB`);
    else await files.add(e.target.dataset.script, f);
  }
  e.target.value = '';
  toast(no.length ? no.join('. ') : 'Abgelegt');
  renderFiles();
});
