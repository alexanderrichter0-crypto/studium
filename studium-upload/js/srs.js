'use strict';
/* Wiederholungsplan nach FSRS-4.5. Bewertung: 1 Nochmal, 2 Schwer, 3 Gut, 4 Leicht.
   s = Stabilität in Tagen (nach so vielen Tagen weiß man die Karte noch zu 90 %), d = Schwierigkeit 1–10. */
const srs = {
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

  /* Tage bis zur nächsten Wiederholung. Vor einer Prüfung rutscht nichts hinter den Prüfungstag. */
  interval(card, grade, date, examDate) {
    if (grade === 1) return 0;
    let days = Math.max(1, Math.round(this.next(card, grade, date).s));
    if (grade === 4) days = Math.max(days, this.interval(card, 3, date, '') + 1);
    if (examDate && examDate > date) days = Math.min(days, Math.max(1, diffDays(date, examDate) - 1));
    return days;
  },

  answer(card, grade, date, examDate) {
    const { s, d } = this.next(card, grade, date);
    const days = this.interval(card, grade, date, examDate);
    return {
      ...card, s, d, last: date, due: addDays(date, days),
      reps: (card.reps || 0) + 1, lapses: (card.lapses || 0) + (grade === 1 && card.reps ? 1 : 0),
      first: card.first || date,
    };
  },
};
