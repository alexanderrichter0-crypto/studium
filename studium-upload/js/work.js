'use strict';
/* Arbeitstage: Zeiträume oder Wochentage mit wenig oder gar keiner Lernzeit */
const work = {
  on(date) {
    const hits = state.work.filter((w) => date >= w.from && (!w.to || date <= w.to) && (!w.days.length || w.days.includes(weekday(date))));
    return hits.length ? hits.reduce((a, b) => (b.hours < a.hours ? b : a)) : null;
  },
  describe(w) { return w.hours > 0 ? `nur ${fmtNum(w.hours)} h für die Uni` : 'keine Zeit für die Uni'; },

  form(w = {}) {
    const v = { label: 'Arbeit', from: calUi.selected, hours: 0, days: [], ...w };
    openForm({
      title: w.id ? 'Arbeitstag bearbeiten' : 'Arbeitstage eintragen',
      hint: 'Ein Tag: nur „von“ ausfüllen. Jede Woche: Wochentage anhaken, „bis“ darf leer bleiben.',
      fields: [
        { key: 'label', label: 'Bezeichnung', value: v.label, wide: true },
        { key: 'from', label: 'von', type: 'date', value: v.from, required: true },
        { key: 'to', label: 'bis', type: 'date', value: v.to },
        { key: 'hours', label: 'Lernstunden an diesen Tagen (0 = keine)', type: 'number', min: 0, max: 24, step: '0.5', value: v.hours, wide: true },
        { key: 'start', label: 'Arbeit von (optional)', type: 'time', value: v.start },
        { key: 'end', label: 'Arbeit bis', type: 'time', value: v.end },
        ...WEEKDAYS.map((d, i) => ({ key: `d${i}`, label: `jeden ${d}`, type: 'checkbox', value: v.days.includes(i) })),
      ],
      onSave: (d) => {
        const days = WEEKDAYS.map((_, i) => i).filter((i) => d[`d${i}`]);
        const to = d.to || (days.length ? '' : d.from);
        if (to && to < d.from) { toast('„bis“ liegt vor „von“'); return false; }
        store.upsert('work', { id: v.id, label: d.label || 'Arbeit', from: d.from, to, days, start: d.start, end: d.end,hours: Math.max(0, num(d.hours)) });
      },
      onDelete: w.id ? () => store.remove('work', w.id) : null,
    });
  },
};
