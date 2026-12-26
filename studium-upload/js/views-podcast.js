'use strict';
/* Podcast-Seite: je Lerntag ein fertiger Prompt zum Kopieren. Die Einträge sind Kalendertermine mit Feld "prompt". */
const podcastUi = { open: new Set() };
const podcastDays = () => state.events.filter((e) => e.prompt).sort((a, b) => a.date.localeCompare(b.date));

function podcastBody(e) {
  const box = (label, text, key) => `<p class="small muted">${label}</p><pre class="prompt">${esc(text)}</pre>
    <div class="actions"><button class="primary" data-act="copy-prompt" data-id="${esc(e.id)}:${key}">Prompt kopieren</button></div>`;
  return `${e.source_file ? `<p class="small">In NotebookLM als Quelle wählen: <b>${esc(e.source_file)}</b></p>` : ''}
    ${box('Der Überblick zum Hören', `${e.prompt}\n${PODCAST_ADDON}`, 'prompt')}
    ${e.prompt2 ? box('Kurze Abendfolge (schweres Thema)', e.prompt2, 'prompt2') : ''}`;
}

function podcastList(title, list) {
  if (!list.length) return '';
  return `<section class="card mb"><h2 class="day-head">${title}</h2>${list.map((e) => {
    const open = podcastUi.open.has(e.id);
    const [subject, ...rest] = e.title.replace(/^🎧 /, '').split(': ');
    return `<button class="pod-row" id="pod-${esc(e.id)}" data-act="pod-open" data-id="${esc(e.id)}" aria-expanded="${open}">
      ${thumb(e.course)}<span class="grow"><small>${esc(subject)}</small><b>${esc(rest.join(': ') || subject)}</b></span><span class="arrow" aria-hidden="true">${open ? '−' : '+'}</span></button>
    ${open ? `<div class="pod-body"><button data-act="heard" data-id="${esc(e.id)}">${e.heard ? 'Doch nicht gehört' : 'Gehört'}</button>${podcastBody(e)}</div>` : ''}`;
  }).join('')}</section>`;
}

const podcastTitle = (e) => e.title.replace(/^🎧 /, '');
/* Nächste ungehörte Folge, zuerst aus dem Fach, dessen Prüfung am nächsten ist */
function podcastNext() {
  const order = sprint.upcoming().map((e) => e.courseId);
  return podcastDays().filter((e) => !e.heard && order.includes(e.course)).sort((a, b) => order.indexOf(a.course) - order.indexOf(b.course))[0];
}

views.podcast = () => {
  const all = podcastDays();
  const next = podcastNext();
  const audio = next && state.files.some((f) => f.courseId === next.course && /\.(mp3|m4a|wav|aac|ogg|mp4)$/i.test(f.name));
  return `<div class="head plain"><div><h1>Podcast</h1><p>Für die Hunderunde, das Rad oder den Weg zur Arbeit</p></div></div>
    ${next ? `<section class="card episode mb"><div class="episode-art" style="background-image:url('${artUrl(next.course)}')"></div><div class="episode-body">
      <p class="muted">Als Nächstes</p><h2>${esc(podcastTitle(next))}</h2><p>Am Anfang kommen zwei Fragen. Am Ende weißt du die Antwort.</p>
      <div class="actions">${audio ? `<button class="primary" data-act="goto-course" data-id="${esc(next.course)}|audio">Anhören</button>` : `<button class="primary" data-act="copy-prompt" data-id="${esc(next.id)}:prompt">Prompt für NotebookLM kopieren</button><button data-act="goto-course" data-id="${esc(next.course)}|audio">Audio hochladen</button>`}
      <button data-act="heard" data-id="${esc(next.id)}">Gehört</button></div></div></section>` : `<section class="card mb"><div class="empty-pic">${pic('hund')}</div><p class="empty">Keine offene Folge. Genieß die Ruhe.</p></section>`}
    ${podcastList('Noch offen', all.filter((e) => !e.heard && e !== next))}
    ${podcastList('Schon gehört', all.filter((e) => e.heard))}`;
};

/* Geht mit jedem Prompt mit: Fragen am Anfang, lockerer Ton, trotzdem genau */
const PODCAST_ADDON = `Stell ganz am Anfang zwei Fragen, auf die ich beim Hören achten soll, und beantworte sie am Ende erst nach einer kurzen Denkpause.
Macht es unterhaltsam: zwei Personen, eine erklärt, die andere fragt nach und versteht auch mal etwas falsch. Bringt zu jedem schwierigen Begriff ein lustiges, anschauliches Beispiel aus dem Alltag. Wiederholt nach jedem Abschnitt in einem Satz das Wichtigste. Fachlich haltet ihr euch genau an die Quelle.`;
