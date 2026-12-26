'use strict';
/* Lernen lernen: Methode je Stoffart, Phasen je Prüfung und ein Lerntipp pro Tag. Passt sich jedem Semester an. */
const SOURCES = {
  dunlosky: ['Dunlosky u. a. 2013', 'https://www.unb.ca/fredericton/cetl/_assets/documents/teaching-tips/instructional-methods/effectivelearningtechniquescogedpsychology.pdf'],
  worked: ['Barbieri u. a. 2023', 'https://link.springer.com/content/pdf/10.1007/s10648-023-09745-1.pdf'],
  mixed: ['Brunmair und Richter 2019', 'https://pubmed.ncbi.nlm.nih.gov/31556629/'],
  relearn: ['Rawson und Dunlosky 2022', 'https://journals.sagepub.com/doi/full/10.1177/09637214221100484'],
  sleep: ['Mazza u. a. 2016', 'https://www.gwern.net/doc/psychology/spaced-repetition/2016-mazza.pdf'],
  listen: ['Hören und Lesen im Vergleich', 'https://www.sciencenorway.no/books-learning-literature/do-you-learn-just-as-much-from-listening-as-from-reading/2564797'],
  testing: ['Adesope u. a. 2017', 'https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/Rethinking-the-Use-of-Tests-A/99900601154801842'],
};
const sourceLink = (k) => `<a href="${SOURCES[k][1]}" target="_blank" rel="noopener">${SOURCES[k][0]}</a>`;

const METHODS = {
  rechnen: {
    name: 'Rechenfach', sources: ['worked', 'mixed'],
    steps: ['Ein vorgerechnetes Beispiel Schritt für Schritt nachvollziehen.', 'Dasselbe Beispiel abdecken und selbst rechnen.', 'Eine neue Aufgabe lösen, zuerst ohne Antwortmöglichkeiten.', 'Ab der zweiten Woche Aufgabentypen mischen: erst erkennen, welches Verfahren passt.'],
  },
  buchen: {
    name: 'Buchungsfach', sources: ['worked', 'testing'],
    steps: ['Einen gelösten Geschäftsfall lesen: Welche Konten, welche Klasse, warum Soll oder Haben?', 'Lösung abdecken und den Buchungssatz aufschreiben.', 'Neue Geschäftsfälle durcheinander buchen, mit dem Kontenplan wie in der Klausur.', 'Jeden Fehler als eigene Karte anlegen.'],
  },
  verfahren: {
    name: 'Verfahren und Begriffe', sources: ['worked', 'mixed'],
    steps: ['Ein Verfahren einmal an einem kleinen Beispiel von Hand durchgehen.', 'Ohne Unterlage aufschreiben: Voraussetzung, Schritte, wann ist Schluss.', 'Ähnliche Verfahren nebeneinanderstellen und den Unterschied in einem Satz sagen.', 'Alte Multiple-Choice-Fragen lösen.'],
  },
  sprache: {
    name: 'Begriffe auf Englisch', sources: ['dunlosky', 'testing'],
    steps: ['Kapitel lesen und zu jeder Überschrift eine Frage notieren.', 'Buch zu, die Fragen beantworten, dann nachsehen.', 'Bei jeder falschen Aussage laut sagen, wie sie richtig lautet.', 'Zu jedem Begriff ein eigenes Beispiel aus dem Alltag finden.'],
  },
  recht: {
    name: 'Rechtsfach', sources: ['dunlosky', 'testing'],
    steps: ['Regel und Voraussetzungen in eigenen Worten aufschreiben.', 'An einem neuen kleinen Fall anwenden: Welche Voraussetzung ist erfüllt, welche nicht?', 'Ähnliche Regeln gegeneinander abgrenzen.', 'Alte Fälle unter Zeitdruck lösen.'],
  },
  modelle: {
    name: 'Modelle und Zusammenhänge', sources: ['dunlosky', 'mixed'],
    steps: ['Grafik oder Modell erklären lassen (Skript), dann aus dem Kopf zeichnen.', 'Sagen, was passiert, wenn sich eine Größe ändert, und warum.', 'Zwei Modelle vergleichen.', 'Aufgaben ohne Vorlage lösen.'],
  },
  verstehen: {
    name: 'Verstehensfach', sources: ['dunlosky', 'relearn'],
    steps: ['Kapitel lesen, dann zuklappen und in fünf Sätzen erklären.', 'Bei jeder Behauptung fragen: Warum ist das so?', 'Eigene Beispiele finden.', 'Lücken im Skript schließen und am nächsten Tag noch einmal erklären.'],
  },
};
const TYPE_OF = Object.fromEntries(Object.entries({
  rechnen: ['kore', 'gstat', 'statvo', 'statue', 'mathvo', 'mathue', 'math2', 'math2ue', 'fin1', 'fin2'],
  buchen: ['buha', 'bil'],
  verfahren: ['prod1', 'prod2', 'it', 'digi'],
  sprache: ['mark1', 'mark2', 'be1', 'be2', 'wiko', 'oif', 'ib', 'tib', 'wk1', 'wk2'],
  recht: ['recht', 'privat', 'stvo', 'stku', 'gesr', 'unr'],
  modelle: ['vwl', 'mikro', 'makro'],
}).flatMap(([type, keys]) => keys.map((k) => [`plan-${k}`, type])));

const TIPS = [
  ['Erst abrufen, dann nachsehen. Das Suchen im Kopf ist das Lernen, auch wenn es sich schwerer anfühlt.', 'dunlosky'],
  ['Markieren und nochmal Lesen fühlt sich gut an, bringt aber wenig. Klapp zu und erklär es.', 'dunlosky'],
  ['Der Podcast gibt dir den Überblick. Verstanden wird am Skript, wo du das Tempo selbst bestimmst.', 'listen'],
  ['Bei Rechenstoff zuerst ein gelöstes Beispiel ansehen, erst dann selbst rechnen.', 'worked'],
  ['Mische ähnliche Aufgabentypen. Es wirkt mühsamer, trainiert aber das Erkennen.', 'mixed'],
  ['Einmal gekonnt ist nicht gelernt. Ruf denselben Stoff an einem anderen Tag wieder ab.', 'relearn'],
  ['Schlaf gehört zum Lernen: abends abrufen, am nächsten Tag kurz wiederholen.', 'sleep'],
  ['Eine Probeklausur ist keine Kontrolle am Ende, sondern eine der stärksten Lernmethoden.', 'testing'],
  ['Frag bei jedem Satz: Warum stimmt das? Die Antwort verbindet es mit dem, was du schon weißt.', 'dunlosky'],
];

const method = {
  of: (courseId) => METHODS[TYPE_OF[courseId] || 'verstehen'],

  box(courseId) {
    const m = this.of(courseId);
    return `<details class="card mb method" open><summary><span class="small muted">So lernst du dieses Fach</span><b>${m.name}</b></summary>
      <ol>${m.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      <p class="small muted">Grundlage: ${m.sources.map(sourceLink).join(', ')}</p>
      <button data-act="method-prompt" data-id="${esc(courseId)}">Ich verstehe etwas nicht</button></details>`;
  },

  /* Prompt für NotebookLM oder einen Chat, passend zur Stoffart */
  explain(courseId) {
    openForm({
      title: 'Was verstehst du nicht?',
      hint: 'Der Prompt wird kopiert. In NotebookLM beim Kurs einfügen.',
      fields: [{ key: 'topic', label: 'Thema oder Frage', type: 'textarea', required: true, wide: true }],
      saveLabel: 'Prompt kopieren',
      onSave: ({ topic }) => {
        const m = this.of(courseId);
        const text = `Ich lerne für "${course(courseId).name}" (Uni Wien). Ich verstehe Folgendes nicht: ${topic}\n\nErkläre es nur anhand der hochgeladenen Unterlagen:\n1. Die Idee in drei einfachen Sätzen.\n2. Ein vollständig gelöstes Beispiel, Schritt für Schritt.\n3. Den häufigsten Fehler und womit man es verwechselt.\n4. Eine neue Aufgabe für mich. Verrate die Lösung erst, wenn ich geantwortet habe.\n\nSteht etwas nicht in den Unterlagen, sag das. Zur Art des Fachs: ${m.steps.join(' ')}`;
        navigator.clipboard.writeText(text).then(() => toast('Prompt kopiert'), () => toast('Kopieren hat nicht geklappt'));
      },
    });
  },

  phase(exam) {
    const left = diffDays(today(), exam.date);
    return left > 35 ? 0 : left > 14 ? 1 : 2;
  },
  PHASES: [
    ['Aufbauen', 'Neuen Stoff verstehen: Podcast, Skript, Abendrunde. Jede Woche 20 Minuten aus dem Kopf aufschreiben, was hängen geblieben ist.'],
    ['Festigen', 'Stoff abschließen, Kartenwiederholungen täglich, Aufgaben gemischt lösen.'],
    ['Prüfungsmodus', 'Alte Klausuren unter Zeit, schwierige Karten, in der letzten Woche nichts Neues mehr.'],
  ],

  semester(list) {
    const exams = state.exams.filter((e) => e.date > today() && list.some((c) => c.id === e.courseId)).sort((a, b) => a.date.localeCompare(b.date));
    const day = (d) => fmtDate(d, { day: 'numeric', month: 'short' });
    return `<details class="card mb method"><summary><span class="small muted">Zum Semesterbeginn, nächstes Mal am 28. Februar</span><b>Neues Semester einrichten</b></summary><ol><li>Unter „Studium“ die Kurse ins Semester schieben.</li><li>Uni-Kalender im Kalender aktualisieren.</li><li>Je Kurs Prüfungstermin, Anmeldefrist und Stoffmenge eintragen.</li><li>Unterlagen in die Kursordner legen.</li><li>Karten je Kapitel mit dem Kurs-Prompt erzeugen.</li><li>Lernplan und Podcasts planen lassen: schick mir dafür die Unterlagen.</li></ol></details>
    <section class="card mb"><h2 class="day-head">Dein Lernaufbau</h2>
      <div class="routine"><p><small>früh</small><b>Überblick</b>Podcast hören, dabei zwei Fragen merken.</p><p><small>tagsüber</small><b>Verstehen</b>Am Skript arbeiten, so wie es zum Fach passt.</p><p><small>abends</small><b>Abrufen</b>Abendrunde ohne Unterlagen.</p><p><small>nächster Tag</small><b>Nachfassen</b>Kurz die fälligen Karten.</p></div>
      ${exams.map((e) => {
        const now = this.phase(e);
        const ends = [addDays(e.date, -36), addDays(e.date, -15), e.date];
        return `<div class="phases" style="${colorVar(course(e.courseId).color)}"><b>${esc(course(e.courseId).name)}</b>
          <ol>${this.PHASES.map(([name], i) => `<li class="${i === now ? 'now' : i < now ? 'past' : ''}">${name}<small>${i < now ? 'vorbei' : `bis ${day(ends[i])}`}</small></li>`).join('')}</ol>
          <p class="small muted">${this.PHASES[now][1]}</p></div>`;
      }).join('') || '<p class="empty">Sobald Prüfungen eingetragen sind, erscheinen hier die Phasen.</p>'}
      <p class="small muted">Die Phasengrenzen sind ein Vorschlag, keine Studienergebnisse. Grundlage für das Verteilen und Abrufen: ${sourceLink('dunlosky')}, ${sourceLink('relearn')}.</p></section>`;
  },

  tip() {
    const [text, key] = TIPS[Math.abs(diffDays('2026-01-01', today())) % TIPS.length];
    return `<section class="card lesson"><small>Lernen lernen</small><p>${text}</p><span class="small muted">${sourceLink(key)}</span></section>`;
  },
};
