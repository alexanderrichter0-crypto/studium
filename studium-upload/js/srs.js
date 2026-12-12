'use strict';
/* Wiederholungsplan mit fester Leiter: „Gut“ führt nach 2, 4, 4 und 7 Tagen, danach nur noch einmal kurz vor der Prüfung.
   „Leicht“ überspringt eine Stufe, „Schwer“ bleibt auf der Stufe, „Nochmal“ beginnt von vorne.
   s und d (nach FSRS-4.5) werden weiter mitgerechnet, für „x % sitzen“ und die schwierigen Karten. */
const srs = {
  LADDER: [2, 4, 4, 7],
  w: [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755],
  clampD: (d) => Math.min(10, Math.max(1, d)),
  retrievability: (days, s) => Math.pow(1 + (19 / 81) * (days / s), -0.5),

  next(card, grade, date) {
    const w = this.w;
    if (!card.reps) return { s: w[grade - 1], d: this.clampD(w[4] - (grade - 3) * w[5]) };
    const r = this.retrievability(Math.max(0, diffDays(card.last, date)), card.s);
    const d = this.clampD(w[7] * w[4] + (1 - w[7]) * (card.d - w[6] * (grade - 3)));
    if (grade === 1) {
      const s = w[11] * Math.pow(card.d, -w[12]) * (Math.pow(card.s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r));
      return { s: Math.max(0.1, Math.min(s, card.s)), d };
    }
    const bonus = grade === 2 ? w[15] : grade === 4 ? w[16] : 1;
    return { s: card.s * (1 + Math.exp(w[8]) * (11 - card.d) * Math.pow(card.s, -w[9]) * (Math.exp(w[10] * (1 - r)) - 1) * bonus), d };
  },

  /* Neue Stufe und Tage bis zum nächsten Mal. Nichts rutscht hinter den Prüfungstag. */
  plan(card, grade, date, examDate) {
    const step = card.step || 0;
    if (grade === 1) return { step: 0, days: 0 };
    const toExam = examDate && examDate > date ? diffDays(date, examDate) : 0;
    const cap = (days) => (toExam ? Math.min(days, Math.max(1, toExam - 1)) : days);
    if (grade === 2) return { step, days: 1 };
    // am selben Tag zweimal gewusst zählt nicht doppelt
    if (card.last === date) return { step, days: cap(Math.max(1, diffDays(date, card.due))) };
    const up = step + (grade === 4 ? 2 : 1);
    if (up <= this.LADDER.length) return { step: up, days: cap(this.LADDER[up - 1]) };
    if (!toExam) return { step: up, days: 30 };
    // schon in der Wiederholung vor der Prüfung gewesen: bis dahin fertig
    if (step > this.LADDER.length) return { step: up, days: toExam + 1 };
    // auf die letzte Woche vor der Prüfung verteilen, damit nicht alles an einem Tag kommt
    const spread = 2 + [...String(card.id)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5;
    return { step: up, days: toExam > spread ? toExam - spread : cap(toExam) };
  },

  interval(card, grade, date, examDate) { return this.plan(card, grade, date, examDate).days; },

  answer(card, grade, date, examDate) {
    const { s, d } = this.next(card, grade, date);
    const { step, days } = this.plan(card, grade, date, examDate);
    return {
      ...card, s, d, step, last: date, due: addDays(date, days),
      reps: (card.reps || 0) + 1, lapses: (card.lapses || 0) + (grade === 1 && card.reps ? 1 : 0),
      first: card.first || date,
    };
  },
};
