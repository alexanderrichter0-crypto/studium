'use strict';
/* Bilder zu Karten und Zeichenfläche (Maus, Finger, Apple Pencil) */
const pics = {
  urls: new Map(),
  put(id, courseId, blob) {
    // eigener Schlüssel 'card:…', damit Kartenbilder nicht unter „Unterlagen“ auftauchen
    return files.put({ id, courseId: `card:${courseId}`, name: 'Bild', added: today(), blob });
  },
  remove(id) { if (id) { URL.revokeObjectURL(this.urls.get(id)); this.urls.delete(id); files.remove(id).catch(() => {}); } },
  async url(id) {
    if (!this.urls.has(id)) {
      const entry = await files.get(id);
      if (!entry) return '';
      this.urls.set(id, URL.createObjectURL(entry.blob));
    }
    return this.urls.get(id);
  },
  /* Alle <img data-img="id"> unterhalb von root befüllen */
  paint(root) { $$('img[data-img]', root).forEach((img) => this.url(img.dataset.img).then((u) => { if (u) img.src = u; }).catch(() => {})); },

  /* Fotos verkleinern, damit der Speicher nicht voll wird */
  async shrink(file, max = 1600) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild'))), 'image/jpeg', 0.88));
  },
};

/* Öffnet die Zeichenfläche. Ergebnis: Bild-Blob oder null bei Abbruch. base = vorhandenes Bild zum Weiterzeichnen. */
function sketch({ title = 'Zeichnen', base = null } = {}) {
  return new Promise(async (resolve) => {
    const bg = base ? await createImageBitmap(base).catch(() => null) : null;
    const dialog = document.createElement('dialog');
    dialog.className = 'sketch';
    dialog.innerHTML = `<header><button type="button" data-x="cancel">Abbrechen</button><b>${esc(title)}</b><button type="button" class="primary" data-x="ok">Fertig</button></header>
      <div class="tools">${[['#1d1d1f', 'Schwarz'], ['#1f5fbf', 'Blau'], ['#c62f2a', 'Rot'], ['#0a7a2f', 'Grün']].map(([c, l], i) => `<button type="button" class="ink" data-color="${c}" style="--ink:${c}" aria-label="${l}" aria-pressed="${!i}"></button>`).join('')}
        <button type="button" data-x="erase" aria-pressed="false">Radierer</button><button type="button" data-x="undo">↩</button><button type="button" data-x="clear">Leeren</button></div>
      <div class="paper"><canvas></canvas></div>`;
    document.body.append(dialog);
    dialog.showModal();

    const canvas = $('canvas', dialog);
    const box = $('.paper', dialog).getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(300, Math.round(box.width * ratio));
    canvas.height = Math.max(300, Math.round(box.height * ratio));
    const g = canvas.getContext('2d');
    const strokes = [];
    let color = '#1d1d1f';
    let erase = false;
    let current = null;
    let penSeen = false;

    const segment = (s, a, b) => {
      g.strokeStyle = s.color;
      g.lineWidth = s.erase ? 36 * ratio : (1.2 + b.p * 3.2) * ratio;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x + 0.01, b.y); g.stroke();
    };
    const redraw = () => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      if (bg) { const k = Math.min(canvas.width / bg.width, canvas.height / bg.height); g.drawImage(bg, 0, 0, bg.width * k, bg.height * k); }
      for (const s of strokes) s.points.forEach((p, i) => segment(s, s.points[Math.max(0, i - 1)], p));
    };
    redraw();
    const point = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height), p: e.pointerType === 'pen' ? e.pressure || 0.5 : 0.4 };
    };
    canvas.onpointerdown = (e) => {
      if (e.pointerType === 'pen') penSeen = true;
      if (penSeen && e.pointerType === 'touch') return; // Handballen ignorieren, sobald der Stift benutzt wurde
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      current = { id: e.pointerId, color: erase ? '#fff' : color, erase, points: [point(e)] };
      strokes.push(current);
      segment(current, current.points[0], current.points[0]);
    };
    canvas.onpointermove = (e) => {
      if (!current || e.pointerId !== current.id) return;
      for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const p = point(ev);
        segment(current, current.points.at(-1), p);
        current.points.push(p);
      }
    };
    canvas.onpointerup = canvas.onpointercancel = (e) => { if (current?.id === e.pointerId) current = null; };

    const done = (value) => { dialog.close(); dialog.remove(); resolve(value); };
    dialog.oncancel = (e) => { e.preventDefault(); done(null); };
    dialog.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.color) { color = b.dataset.color; erase = false; $$('.ink', dialog).forEach((x) => x.setAttribute('aria-pressed', x === b)); $('[data-x="erase"]', dialog).setAttribute('aria-pressed', 'false'); }
      else if (b.dataset.x === 'erase') { erase = !erase; b.setAttribute('aria-pressed', erase); }
      else if (b.dataset.x === 'undo') { strokes.pop(); redraw(); }
      else if (b.dataset.x === 'clear') { strokes.length = 0; redraw(); }
      else if (b.dataset.x === 'cancel') done(null);
      else if (b.dataset.x === 'ok') (strokes.length || bg ? canvas.toBlob((blob) => done(blob), 'image/png') : done(null));
    };
  });
}
