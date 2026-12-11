'use strict';
/* Kalender-Abos (u:cal). Die Links sind persönlich und stehen nur in den gespeicherten Daten, nie im Code.
   Der Browser darf ucal nicht direkt abrufen, deshalb holt der lokale Server die Datei (/feed). */
const feeds = {
  urls() { return state.settings.feeds || []; },

  /* "Prüfung ABWL Marketing I" und "VO Marketing I" ergeben beide "marketing i" */
  key(name) {
    return name.replace(/^Prüfung\s+/, '').replace(/\s*\((BA|StEOP)\)/g, '').replace(/^(VO|UK|UE|KU|VU|SE|ABWL)\s+/, '').trim().toLowerCase();
  },
  courseFor(title) {
    const key = this.key(title);
    return state.courses.find((c) => c.status !== 'bestanden' && this.key(c.name) === key);
  },
  category(e) {
    if (e.title.startsWith('Prüfung ')) return 'pruefung';
    if (/frist/i.test(e.title)) return 'frist';
    return e.start ? 'vorlesung' : 'frei';
  },

  async load(url) {
    const res = await fetch('feed', { headers: { 'X-Feed-Url': url } });
    const text = res.ok ? await res.text() : '';
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error('feed');
    return ical.parse(text);
  },

  /* Erst wenn alle Links geladen sind, wird ersetzt; sonst bleibt der alte Stand */
  async sync(manual) {
    if (!this.urls().length) return;
    let all;
    try { all = (await Promise.all(this.urls().map((u) => this.load(u)))).flat(); }
    catch { if (manual) toast('Uni-Kalender konnte nicht geladen werden'); return; }

    const from = addDays(today(), -365);
    const seen = new Set();
    const events = [];
    for (const e of all) {
      const id = `feed-${e.date}-${e.start}-${e.title}`;
      if (e.date < from || seen.has(id)) continue;
      seen.add(id);
      const c = this.courseFor(e.title);
      const cat = this.category(e);
      // Kommende Prüfungen zu bekannten Kursen werden zu Prüfungen mit Lernplan
      if (cat === 'pruefung' && c && e.date >= today()) {
        const old = state.exams.find((x) => x.courseId === c.id && (x.feed || x.date === e.date));
        const exam = { title: 'Klausur', unitLabel: 'Seiten', minPerUnit: 5, done: 0, units: 0, ...old, id: old?.id || uid(), feed: true, courseId: c.id, date: e.date, time: e.start, room: e.location };
        if (old) Object.assign(old, exam); else state.exams.push(exam);
        continue;
      }
      events.push({ ...e, id, feed: true, cat, color: c ? c.color : CAL_CATS[cat][1] });
    }
    state.events = [...state.events.filter((e) => e.source !== 'ical'), ...events];
    state.settings.lastSync = new Date().toISOString();
    store.save();
    render();
    if (manual) toast(`Uni-Kalender aktualisiert: ${events.length} Termine`);
  },

  form() {
    const [a = '', b = ''] = this.urls();
    openForm({
      title: 'Uni-Kalender verbinden',
      hint: 'Beide Links aus u:space/u:cal. Sie sind persönlich, gib sie nicht weiter.',
      fields: [
        { key: 'a', label: 'Link 1 (Semesterplaner: Vorlesungen)', value: a, wide: true },
        { key: 'b', label: 'Link 2 (Dashboard: Prüfungstermine)', value: b, wide: true },
      ],
      onSave: (d) => {
        const urls = [d.a, d.b].map((u) => (u || '').trim()).filter(Boolean);
        if (urls.some((u) => !u.startsWith('https://ucal.univie.ac.at/'))) { toast('Nur Links von ucal.univie.ac.at'); return false; }
        state.settings.feeds = urls;
        store.save();
        this.sync(true);
      },
    });
  },
};
