'use strict';
/* Rechnet vom Prüfungstermin zurück. Nichts wird gespeichert: ein ausgelassener Tag verteilt sich von selbst neu. */
const planner = {
  /* Verfügbare Lernstunden an einem Tag: Ruhetag 0, Arbeitstag begrenzt */
  capacity(date) {
    if (state.settings.restDays.includes(weekday(date))) return 0;
    const normal = num(state.settings.hoursPerDay, 4) || 4;
    const w = work.on(date);
    return w ? Math.min(w.hours, normal) : normal;
  },
  isRest(date) { return this.capacity(date) <= 0; },
  loggedOn(examId, date) { return state.logs.filter((l) => l.examId === examId && l.date === date).reduce((s, l) => s + l.units, 0); },

  /* Blöcke: einige Lerntage am Stück nur ein Fach. Hängt nur von Stoffmenge, Terminen und Kalender ab,
     nicht vom Fortschritt, damit sich ein laufender Block nicht verschiebt. null = alle Fächer parallel. */
  schedule() {
    const size = Math.round(num(state.settings.blockDays ?? 2));
    const exams = state.exams.filter((e) => e.date && e.units > 0);
    if (size <= 0 || exams.length < 2) return null;
    const start = state.settings.blockStart || '2026-12-14';
    const info = exams.map((e) => ({ id: e.id, last: addDays(e.date, -1 - num(state.settings.buffer)), credit: 0, hours: e.units * (e.minPerUnit || 1) / 60 }));
    const end = info.map((x) => x.last).sort().at(-1);
    const days = [];
    for (let d = start; d <= end; d = addDays(d, 1)) if (!this.isRest(d)) days.push(d);
    const free = (list) => list.reduce((s, d) => s + this.capacity(d), 0);
    for (const x of info) x.rate = x.hours / (free(days.filter((d) => d <= x.last)) || 1);
    const map = new Map();
    let prev = '';
    for (let i = 0; i < days.length; i += size) {
      const block = days.slice(i, i + size);
      const open = info.filter((x) => x.last >= block[0]);
      if (!open.length) continue;
      const hours = free(block);
      const sum = open.reduce((s, x) => s + x.rate, 0);
      for (const x of open) x.credit += x.rate * hours;
      // im letzten Block vor einer Prüfung hat sie Vorrang
      const crunch = open.filter((x) => days.filter((d) => d >= block[0] && d <= x.last).length <= size).sort((a, b) => a.last.localeCompare(b.last))[0];
      const pick = crunch || open.filter((x) => x.id !== prev || open.length === 1).sort((a, b) => b.credit - a.credit)[0];
      pick.credit -= sum * hours;
      prev = pick.id;
      for (const d of block) map.set(d, pick.id);
    }
    return map;
  },

  forExam(exam) {
    const now = today();
    if (!exam.date || exam.date <= now || !(exam.units > 0)) return null;
    const lastDay = addDays(exam.date, -1 - num(state.settings.buffer));
    let days = [];
    for (let d = now; d <= lastDay; d = addDays(d, 1)) if (!this.isRest(d)) days.push(d);
    if (!days.length) days = [now]; // Puffer schon aufgebraucht
    const blocks = this.schedule();
    const own = blocks ? days.filter((d) => blocks.get(d) === exam.id) : [];
    if (own.length) days = own;
    const loggedToday = this.loggedOn(exam.id, now);
    const remaining = Math.max(0, exam.units - (exam.done || 0));
    const atStart = remaining + (days.includes(now) ? loggedToday : 0);
    // Stoff nach verfügbarer Zeit verteilen: ein halber Tag bekommt halb so viel
    const caps = new Map(days.map((d) => [d, this.capacity(d) || 1]));
    const total = [...caps.values()].reduce((s, h) => s + h, 0);
    const quotaOn = (d) => (caps.has(d) ? Math.min(atStart, Math.ceil((atStart * caps.get(d)) / total - 1e-9)) : 0);
    const perDay = Math.min(atStart, Math.ceil((atStart * Math.max(...caps.values())) / total - 1e-9));
    const quotaToday = quotaOn(now);
    return {
      exam, days, remaining, perDay, quotaToday, loggedToday,
      openToday: Math.max(0, Math.min(quotaToday - loggedToday, remaining)),
      hoursPerDay: (perDay * (exam.minPerUnit || 0)) / 60,
      hoursOn: (d) => (caps.has(d) ? ((atStart * caps.get(d)) / total) * (exam.minPerUnit || 0) / 60 : 0),
    };
  },
  all() { return state.exams.map((e) => this.forExam(e)).filter((p) => p && p.remaining + p.loggedToday > 0); },
  hoursOn(date, plans = this.all()) { return plans.reduce((s, p) => s + p.hoursOn(date), 0); },

  /* Ampel: Tagesbedarf im Verhältnis zur eingestellten Lernzeit */
  status() {
    const plans = this.all();
    if (!plans.length) return null;
    let peak = 0;
    for (let i = 0; i < 14; i++) {
      const date = addDays(today(), i);
      const hours = this.hoursOn(date, plans);
      if (hours > 0) peak = Math.max(peak, hours / (this.capacity(date) || 0.25)); // Anteil der verfügbaren Zeit
    }
    if (peak <= 0.6) return { cls: 'good', icon: '✓', label: 'Gut im Plan', peak };
    if (peak <= 1) return { cls: 'warn', icon: '!', label: 'Wird eng', peak };
    return { cls: 'bad', icon: '⚠', label: 'Mehr als deine Lernzeit', peak };
  },

  /* Tage in Folge mit Lerneintrag; Ruhetage unterbrechen die Serie nicht */
  streak() {
    const logged = new Set(state.logs.filter((l) => l.units > 0).map((l) => l.date));
    let d = today();
    let n = 0;
    if (!logged.has(d)) d = addDays(d, -1);
    for (let i = 0; i < 1000; i++, d = addDays(d, -1)) {
      if (logged.has(d)) n++;
      else if (!this.isRest(d)) break;
    }
    return n;
  },

  log(examId, units) {
    const exam = state.exams.find((e) => e.id === examId);
    if (!exam) return;
    const add = Math.min(units, exam.units - (exam.done || 0));
    if (!(add > 0)) return;
    exam.done = (exam.done || 0) + add;
    state.logs.push({ id: uid(), examId, date: today(), units: add });
    store.save();
    toast('Eingetragen. Weiter so!');
    fun.afterLog();
  },
};
