'use strict';
/* Podcast-Seite: je Lerntag ein fertiger Prompt zum Kopieren. Die Einträge sind Kalendertermine mit Feld "prompt". */
const podcastUi = { open: new Set() };
const podcastDays = () => state.events.filter((e) => e.prompt).sort((a, b) => a.date.localeCompare(b.date));

function podcastBody(e) {
  const box = (label, text, key) => `<p class="small muted">${label}</p><pre class="prompt">${esc(text)}</pre>
    <div class="actions"><button class="primary" data-act="copy-prompt" data-id="${esc(e.id)}:${key}">Prompt kopieren</button></div>`;
  return `${e.source_file ? `<p class="small">In NotebookLM als Quelle wählen: <b>${esc(e.source_file)}</b></p>` : ''}
    ${box('Morgens beim Hund: der Überblick', `${e.prompt}\n${PODCAST_ADDON}`, 'prompt')}
    ${e.prompt2 ? box('Kurze Abendfolge (schweres Thema)', e.prompt2, 'prompt2') : ''}`;
}

function podcastList(title, list) {
  if (!list.length) return '';
  return `<section class="card mb"><h2 class="day-head">${title}</h2>${list.map((e) => {
    const open = podcastUi.open.has(e.id);
    const [subject, ...rest] = e.title.replace(/^🎧 /, '').split(': ');
    return `<button class="pod-row" id="pod-${esc(e.id)}" data-act="pod-open" data-id="${esc(e.id)}" aria-expanded="${open}">
      ${dateBlock(e.date)}${thumb(e.course)}<span class="grow"><small>${fmtDate(e.date, { weekday: 'long' })} · ${esc(subject)}</small><b>${esc(rest.join(': ') || subject)}</b></span><span class="arrow" aria-hidden="true">${open ? '−' : '+'}</span></button>
    ${open ? `<div class="pod-body">${podcastBody(e)}</div>` : ''}`;
  }).join('')}</section>`;
}

views.podcast = () => {
  const all = podcastDays();
  const now = today();
  const todays = all.filter((e) => e.date === now);
  return `<div class="head"><div><h1>Podcast</h1><p>Prompt kopieren, in NotebookLM einfügen, losgehen.</p></div></div>
    ${todays.map((e) => `<section class="card mb" id="pod-${esc(e.id)}"><h2>Heute: ${esc(e.title)}</h2>${podcastBody(e)}</section>`).join('')
      || `<section class="card mb"><p class="empty">${all.some((e) => e.date > now) ? 'Heute steht keine Folge an. Die nächsten findest du unten.' : 'Noch keine Folgen geplant.'}</p></section>`}
    ${podcastList('Nächste Tage', all.filter((e) => e.date > now))}
    ${podcastList('Vergangene', all.filter((e) => e.date < now).reverse())}`;
};

/* Der Podcast ist der Überblick am Morgen; diese Ergänzung geht mit jedem Prompt mit */
const PODCAST_ADDON = 'Stell ganz am Anfang zwei Fragen, auf die ich beim Hören achten soll, und beantworte sie am Ende erst nach einer kurzen Denkpause.';
