'use strict';
/* Sport: grobe Idee für heute, Freibesuche im Monat, jede Woche ein neuer Anfang. Verpasstes wird nirgends angezeigt. */
const SPORT = {
  ausdauer: { name: 'Ausdauer', pic: 'rad', text: 'Etwas Rad oder Laufen, danach schwimmen, falls der Pool offen ist.', place: 'holmes', listen: true },
  kraft: { name: 'Hanteln', pic: 'hanteln', text: 'Fünf Übungen, je drei Sätze. Kein Plan im Kopf nötig.', place: 'holmes2', listen: false },
  schwimmen: { name: 'Schwimmen', pic: 'schwimmen', text: 'Ein paar Bahnen in deinem Tempo, Pausen am Rand zählen mit.', place: 'bad', listen: false },
};
const PLACES = [['holmes', 'Holmes Place, Gym und Pool', 4], ['bad', 'Schwimmbad', 4], ['holmes2', 'Holmes Place, Hanteln und kleiner Pool', 0]];

const sport = {
  goal() { return Math.max(1, Math.round(num(state.settings.sportGoal, 3))); },
  limit(place) { return num(state.settings[`free_${place}`] ?? PLACES.find((p) => p[0] === place)[2]); },
  usedThisMonth(place) { return state.sport.filter((s) => s.place === place && s.date.slice(0, 7) === today().slice(0, 7)).length; },
  week() { const monday = addDays(today(), -weekday(today())); return state.sport.filter((s) => s.date >= monday && s.date <= today()); },

  /* Abwechseln, und nach zwei Tagen Pause darf es mehr sein */
  idea() {
    const past = [...state.sport].sort((a, b) => a.date.localeCompare(b.date));
    const last = past.at(-1);
    const order = ['ausdauer', 'kraft', 'schwimmen'];
    const kind = sport.pick || order[(order.indexOf(last?.kind) + 1) % order.length];
    const gap = last ? diffDays(last.date, today()) : 9;
    const mood = gap <= 1 ? 'Ganz entspannt heute.' : gap >= 7 ? 'Zum Reinkommen locker anfangen.' : gap >= 3 ? 'Du bist ausgeruht, heute könntest du richtig reinhauen.' : 'Normales Tempo.';
    return { kind, mood, ...SPORT[kind] };
  },
  log(mini) {
    const { kind, place } = this.idea();
    state.sport.push({ id: uid(), date: today(), kind, place, mini: !!mini });
    this.pick = '';
    store.save();
    sound.play('ok');
    toast(this.week().length >= this.goal() ? 'Wochenziel erreicht. Stark!' : mini ? 'Zählt voll. Hingehen ist das Schwerste.' : 'Eingetragen. Gut gemacht!');
  },
  undo() { state.sport = state.sport.filter((s) => s.date !== today()); store.save(); },

  card() {
    const done = state.sport.some((s) => s.date === today());
    const n = this.week().length;
    const idea = this.idea();
    const episode = podcastNext();
    return `<section class="card has-pic">${pic(SPORT[done ? state.sport.find((s) => s.date === today()).kind : idea.kind]?.pic || 'hanteln', 'corner')}<h2 class="day-head">Sport</h2>
      <div class="sport-week" role="img" aria-label="${n} von ${this.goal()} Einheiten diese Woche">${Array.from({ length: Math.max(this.goal(), n) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<span>${n} von ${this.goal()} diese Woche</span></div>
      ${done ? '<p><b>Heute warst du dran.</b> Der Rest des Tages gehört dir.</p><button data-act="sport-undo">Doch nicht</button>'
    : `<h3 class="sport-title">Idee für heute: ${idea.name}</h3><p>${idea.text} ${idea.mood}</p>
      ${idea.listen && episode ? `<p class="small muted">Fürs Rad passt die Folge „${esc(podcastTitle(episode))}“.</p>` : ''}
      <div class="actions"><button class="primary" data-act="sport-done">War da</button><button data-act="sport-mini">Nur 15 Minuten</button><button data-act="sport-other">Andere Idee</button></div>`}
      <div class="places">${PLACES.filter(([id]) => this.limit(id) > 0).map(([id, name]) => `<p><b>${Math.max(0, this.limit(id) - this.usedThisMonth(id))}</b> von ${this.limit(id)} Freibesuchen übrig<br><small>${name}</small></p>`).join('')}</div></section>`;
  },
};
