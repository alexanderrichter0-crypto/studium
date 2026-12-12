'use strict';
/* Abendrunde: am Abend noch einmal abrufen, was heute dran war.
   Grundlage: aktives Abrufen und verteiltes Wiederholen (Dunlosky u. a. 2013), erneutes Abrufen in
   späteren Sitzungen (Rawson und Dunlosky 2022), Wiederholen nach dem Schlafen (Mazza u. a. 2016). */
const evening = {
  topicOf: (c) => c.topic || 'Ohne Thema',

  words(text) {
    return new Set(String(text).toLowerCase().replace(/^🎧 /, '').replace(/^[^:]{2,20}: /, '').replace(/\(teil \d+\)/, '')
      .split(/[^a-zäöüß]+/).filter((w) => w.length > 3 && !['und', 'oder', 'eine', 'einer'].includes(w)));
  },
  matches(topic, title) {
    const a = this.words(topic);
    const b = this.words(title);
    const hit = [...a].filter((w) => [...b].some((v) => v.startsWith(w) || w.startsWith(v))).length;
    return hit / Math.min(a.size, b.size) > 0.5;
  },

  seenToday: (c) => c.first === today() || c.last === today(),

  /* Kapitel, die heute dran waren, je Kurs: aus den Podcast-Folgen und den heute gelernten Karten */
  suggestion() {
    const episodes = state.events.filter((e) => e.prompt && e.date === today());
    const pick = new Set();
    for (const c of state.cards) {
      if (this.seenToday(c) || episodes.some((e) => e.course === c.courseId && this.matches(this.topicOf(c), e.title))) {
        pick.add(`${c.courseId}|${this.topicOf(c)}`);
      }
    }
    return pick;
  },

  /* Ganze gewählte Kapitel plus alles, was heute schon einmal dran war */
  queue(pick) {
    return state.cards.filter((c) => course(c.courseId) && c.eve !== today() && (this.seenToday(c) || pick.has(`${c.courseId}|${this.topicOf(c)}`)));
  },
  count() { return this.queue(this.suggestion()).length; },

  open() {
    const pick = this.suggestion();
    const chapters = new Map();
    for (const c of state.cards.filter((x) => course(x.courseId))) {
      const key = `${c.courseId}|${this.topicOf(c)}`;
      chapters.set(key, (chapters.get(key) || 0) + 1);
    }
    if (!chapters.size) return toast('Noch keine Karten angelegt');
    const list = [...chapters].sort(([a], [b]) => pick.has(b) - pick.has(a));
    openForm({
      title: 'Abendrunde',
      hint: 'Was hast du heute gelernt? Die Kapitel dazu sind schon angehakt.',
      fields: list.map(([key, n], i) => {
        const [id, topic] = key.split('|');
        return { key: `k${i}`, label: `${course(id).name}: ${topic} (${n})`, type: 'checkbox', value: pick.has(key), wide: true };
      }),
      saveLabel: 'Runde starten',
      onSave: (d) => {
        const chosen = new Set(list.filter((_, i) => d[`k${i}`]).map(([key]) => key));
        const queue = this.queue(chosen);
        if (!queue.length) { toast('Wähle mindestens ein Kapitel'); return false; }
        setTimeout(() => study.run(study.shuffle(queue), { evening: true }), 0);
      },
    });
  },
};
