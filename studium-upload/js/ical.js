'use strict';
/* Liest eine .ics-Datei (u:find/u:space). Wiederholungen: nur wöchentlich und täglich. */
const ical = {
  parseTime(value) {
    const m = value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/);
    if (!m) return null;
    const [, y, mo, d, h, mi, , z] = m;
    if (h === undefined) return { date: `${y}-${mo}-${d}`, time: '' };
    // Zeiten mit TZID werden als Ortszeit übernommen (Uni und Gerät in Wien)
    const dt = z ? new Date(Date.UTC(+y, mo - 1, +d, +h, +mi)) : new Date(+y, mo - 1, +d, +h, +mi);
    return { date: iso(dt), time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}` };
  },
  text(v) { return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1'); },

  parse(source) {
    const lines = source.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const events = [];
    let ev = null;
    let nested = 0;
    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') { ev = { exdates: [] }; continue; }
      if (!ev) continue;
      if (line.startsWith('BEGIN:')) { nested++; continue; }
      if (line.startsWith('END:') && nested) { nested--; continue; }
      if (line === 'END:VEVENT') { events.push(...this.expand(ev)); ev = null; continue; }
      if (nested) continue;
      const m = line.match(/^([A-Z-]+)((?:;[^:=]+=(?:"[^"]*"|[^:;]*))*):(.*)$/);
      if (!m) continue;
      const [, key, , value] = m;
      if (key === 'SUMMARY') ev.title = this.text(value);
      else if (key === 'LOCATION') ev.location = this.text(value);
      else if (key === 'DTSTART') ev.start = this.parseTime(value);
      else if (key === 'DTEND') ev.end = this.parseTime(value);
      else if (key === 'RRULE') ev.rrule = Object.fromEntries(value.split(';').map((p) => p.split('=')));
      else if (key === 'EXDATE') ev.exdates.push(...value.split(',').map((v) => this.parseTime(v)?.date));
      else if (key === 'STATUS' && value === 'CANCELLED') ev.cancelled = true;
    }
    return events;
  },

  expand(ev) {
    if (!ev.start || ev.cancelled) return [];
    const make = (date) => ({ id: uid(), source: 'ical', title: ev.title || 'Termin', location: ev.location || '', date, start: ev.start.time, end: ev.end?.time || '' });
    const r = ev.rrule;
    if (!r || !['WEEKLY', 'DAILY'].includes(r.FREQ)) return [make(ev.start.date)];
    const interval = num(r.INTERVAL, 1) || 1;
    const until = r.UNTIL ? this.parseTime(r.UNTIL)?.date : addDays(ev.start.date, 365);
    const max = r.COUNT ? num(r.COUNT) : 500;
    const days = r.BYDAY ? r.BYDAY.split(',').map((d) => ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(d.slice(-2))) : [weekday(ev.start.date)];
    const monday = addDays(ev.start.date, -weekday(ev.start.date));
    const out = [];
    let count = 0;
    for (let d = ev.start.date; d <= until && count < max && out.length < 500; d = addDays(d, 1)) {
      const hit = r.FREQ === 'DAILY'
        ? diffDays(ev.start.date, d) % interval === 0
        : days.includes(weekday(d)) && Math.floor(diffDays(monday, d) / 7) % interval === 0;
      if (!hit) continue;
      count++;
      if (!ev.exdates.includes(d)) out.push(make(d));
    }
    return out;
  },
};
