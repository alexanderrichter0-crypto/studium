'use strict';
/* Karten verwalten: Auswahl für heute, Bearbeiten, Import, Ansichten */
const cardsUi = { search: '', limit: 60 };

const cards = {
  /* Aufgaben aus Probeprüfungen (Feld mock) sind keine normalen Lernkarten, siehe klausur.js */
  all() { return state.cards.filter((c) => !c.mock); },
  of(courseId) { return state.cards.filter((c) => c.courseId === courseId && !c.mock); },
  examDate(courseId) {
    return state.exams.filter((e) => e.courseId === courseId && e.date > today()).map((e) => e.date).sort()[0] || '';
  },
  isNew: (c) => !c.reps,
  // schwierig: zuletzt mit Nochmal/Schwer bewertet oder schon oft vergessen
  isHard: (c) => (c.lapses || 0) >= 3 || (c.hard ?? (!!c.reps && c.d > 6)),

  /* Neue Karten auf die ersten zwei Drittel der restlichen Zeit verteilen */
  newPerDay(list, courseId) {
    const exam = this.examDate(courseId);
    const open = list.filter((c) => this.isNew(c) || c.first === today()).length;
    if (!exam) return 20;
    return Math.max(10, Math.ceil(open / Math.max(1, Math.floor(diffDays(today(), exam) * 2 / 3))));
  },
  /* Außerhalb eines Sprints ist nichts fällig. Im Sprint gelten alle Fächer, die gerade laufen. */
  learning() {
    const subjects = new Set(sprint.active().map((e) => e.courseId));
    return { planned: sprint.upcoming().length > 0, episodes: [], subjects, day: !sprint.upcoming().length || subjects.size > 0 };
  },
  today(courseId) {
    const list = this.of(courseId);
    const { planned, episodes, subjects, day } = this.learning();
    const subject = !planned || subjects.has(courseId);
    const due = day ? list.filter((c) => !this.isNew(c) && c.due <= today()) : [];
    const room = subject ? Math.max(0, this.newPerDay(list, courseId) - list.filter((c) => c.first === today()).length) : 0;
    const topics = episodes.filter((e) => e.course === courseId);
    const chapter = list.filter((c) => topics.some((e) => evening.matches(evening.topicOf(c), e.title)));
    const fresh = (chapter.length ? chapter : list).filter((c) => this.isNew(c)).slice(0, room);
    return { due, fresh, total: list.length, subject, day };
  },
  /* Anteil, der heute sicher sitzt: durchschnittliche Erinnerungswahrscheinlichkeit, neue Karten zählen 0 */
  mastery(list) {
    if (!list.length) return 0;
    return list.reduce((s, c) => s + (c.reps ? srs.retrievability(Math.max(0, diffDays(c.last, today())), c.s) : 0), 0) / list.length;
  },

  options(text) {
    const found = String(text || '').split('\n').map((l) => l.match(/^\s*[-*]?\s*\[\s*([xX]?)\s*\]\s*(.+)$/)).filter(Boolean);
    return found.length > 1 && found.some((m) => m[1]) ? found.map((m) => ({ t: m[2].trim(), ok: !!m[1] })) : null;
  },
  /* Escapen, dann nur **fett**, Aufzählungen und Lücken {{…}} zulassen */
  html(text, cloze = '') {
    return esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[-•]\s+/gm, '• ')
      .replace(/\{\{(?:c\d::)?(.+?)\}\}/g, (_, a) => (cloze === 'hide' ? '<span class="gap">[ … ]</span>' : `<span class="gap open">${a}</span>`));
  },

  /* Format aus dem Gemini-Prompt: F:/A:, L: (Lückentext), T: (Thema), E: (Erklärung), [x]/[ ] (Multiple Choice) */
  parse(source) {
    const out = [];
    let topic = '';
    let card = null;
    let field = '';
    const push = () => {
      if (!card) return;
      const options = this.options(card.opts.join('\n'));
      const front = card.front.trim();
      const back = card.back.trim();
      if (front && (back || options || /\{\{.+\}\}/.test(front))) out.push({ front, back, topic: card.topic, options });
      card = null;
    };
    for (const raw of String(source).split(/\r?\n/)) {
      const line = raw.replace(/^\s*(?:#{1,4}\s*)?\*\*([A-Za-zÄÖÜäöü]+\s*:)\*\*/, '$1').replace(/^\s*\*\*([A-Za-zÄÖÜäöü]+)\*\*\s*:/, '$1:');
      const m = line.match(/^\s*(F|Frage|A|Antwort|L|Lücke|T|Thema|E|Erklärung)\s*:\s*(.*)$/i);
      const key = m ? m[1][0].toUpperCase() : '';
      if (key === 'T') { push(); topic = m[2].trim(); field = ''; }
      else if (key === 'F' || key === 'L') { push(); card = { front: m[2], back: '', opts: [], topic }; field = 'front'; }
      else if (card && (key === 'A' || key === 'E')) { card.back += (card.back ? '\n' : '') + m[2]; field = 'back'; }
      else if (card && /^\s*[-*]?\s*\[\s*[xX]?\s*\]/.test(line)) { card.opts.push(line); field = 'opts'; }
      else if (card && /^\s*-{3,}\s*$/.test(line)) { push(); field = ''; }
      else if (card && field && line.trim()) {
        if (field === 'opts') card.opts[card.opts.length - 1] += ` ${line.trim()}`;
        else card[field] += `\n${line.trim()}`;
      }
    }
    push();
    // Ersatz: eine Karte je Zeile, Vorder- und Rückseite durch Tabulator getrennt
    if (!out.length) {
      for (const line of String(source).split(/\r?\n/)) {
        const [front, back] = line.split('\t');
        if (front?.trim() && back?.trim()) out.push({ front: front.trim(), back: back.trim(), topic: '', options: null });
      }
    }
    return out;
  },
  add(courseId, list) {
    // reine Bild-Karten haben keinen Text und gelten nie als doppelt
    const have = new Set(this.of(courseId).map((c) => c.front.trim().toLowerCase()).filter(Boolean));
    const fresh = list.filter((c) => !have.has(c.front.trim().toLowerCase()));
    state.cards.push(...fresh.map((c) => ({ id: uid(), courseId, reps: 0, lapses: 0, ...c })));
    store.save();
    return fresh.length;
  },

  form(card, courseId) {
    const v = card || { courseId, front: '', back: '', topic: this.lastTopic || '', options: null };
    const optionText = (v.options || []).map((o) => `[${o.ok ? 'x' : ' '}] ${o.t}`).join('\n');
    let pic;
    openForm({
      title: card ? 'Karte bearbeiten' : 'Neue Karte',
      hint: 'Lückentext: {{Wort}}. Fett: **Wort**. Multiple Choice: je Zeile „[x] richtig“ oder „[ ] falsch“.',
      fields: [
        { key: 'front', label: 'Frage', type: 'textarea', value: v.front, wide: true },
        { key: 'back', label: 'Antwort / Erklärung', type: 'textarea', value: v.back, wide: true },
        { key: 'opts', label: 'Auswahlmöglichkeiten (nur Multiple Choice)', type: 'textarea', value: optionText, wide: true },
        { key: 'topic', label: 'Thema / Kapitel', value: v.topic, wide: true },
      ],
      saveLabel: card ? 'Speichern' : 'Speichern & nächste',
      onSave: (d) => {
        const options = this.options(d.opts);
        if (d.opts.trim() && !options) { toast('Mindestens zwei Zeilen mit [ ] und eine mit [x]'); return false; }
        if (!d.front && !pic.front.has()) { toast('Die Frage fehlt (Text, Bild oder Zeichnung)'); return false; }
        if (!d.back && !options && !pic.back.has() && !/\{\{.+\}\}/.test(d.front)) { toast('Die Antwort fehlt'); return false; }
        const data = { front: d.front, back: d.back, topic: d.topic, options };
        const writes = ['front', 'back'].map((side) => {
          const p = pic[side];
          const field = `${side}Img`;
          data[field] = p.blob ? uid() : p.keep;
          if (v[field] && v[field] !== data[field]) pics.remove(v[field]);
          return p.blob ? pics.put(data[field], courseId, p.blob) : null;
        });
        Promise.all(writes).then(() => study.refresh()).catch(() => toast('Bild konnte nicht gespeichert werden'));
        this.lastTopic = d.topic;
        if (card) {
          Object.assign(state.cards.find((c) => c.id === card.id), data);
          store.save();
        } else {
          this.add(courseId, [data]);
          setTimeout(() => this.form(null, courseId), 0);
        }
      },
      onDelete: card ? () => { pics.remove(card.frontImg); pics.remove(card.backImg); state.cards = state.cards.filter((c) => c.id !== card.id); store.save(); study.drop(card.id); } : null,
    });
    pic = this.pictureFields(card);
  },

  /* Bild- und Zeichenfelder im Karten-Editor; gespeichert wird erst mit „Speichern“ */
  pictureFields(card) {
    const sides = {};
    const html = [['front', 'Bild zur Frage'], ['back', 'Bild zur Antwort']].map(([side, label]) => `<div class="pic" data-side="${side}"><span class="small muted">${label}</span>
      <img alt="${label}" hidden><div class="actions"><button type="button" data-p="draw">✍️ Zeichnen</button><label class="btn">🖼 Bild<input type="file" accept="image/*" hidden></label><button type="button" class="danger" data-p="del" hidden>Entfernen</button></div></div>`).join('');
    $('#dialog .buttons').insertAdjacentHTML('beforebegin', `<div class="pics">${html}<p class="small muted">Ein kopiertes Bild (z. B. Screenshot) kannst du auch mit Strg+V einfügen.</p></div>`);
    for (const el of $$('#dialog .pic')) {
      const side = el.dataset.side;
      const img = $('img', el);
      const show = (url) => { if (url) img.src = url; else img.removeAttribute('src'); img.hidden = !url; $('[data-p="del"]', el).hidden = !url; };
      let own = '';
      const p = sides[side] = {
        blob: null,
        keep: card?.[`${side}Img`] || '',
        has() { return !!(this.blob || this.keep); },
        set(blob) { this.blob = blob; this.keep = ''; URL.revokeObjectURL(own); own = blob ? URL.createObjectURL(blob) : ''; show(own); },
      };
      if (p.keep) pics.url(p.keep).then(show);
      $('input', el).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { p.set(await pics.shrink(f)); } catch { toast('Dieses Bild kann ich nicht lesen'); } e.target.value = ''; };
      $('[data-p="del"]', el).onclick = () => p.set(null);
      $('[data-p="draw"]', el).onclick = async () => {
        const base = p.blob || (p.keep ? (await files.get(p.keep))?.blob : null);
        const result = await sketch({ title: side === 'front' ? 'Frage zeichnen' : 'Antwort zeichnen', base });
        if (result) p.set(result);
      };
    }
    $('#dialog form').onpaste = async (e) => {
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
      if (!f) return;
      e.preventDefault();
      const side = sides.front.has() || e.target.name === 'back' ? 'back' : 'front';
      sides[side].set(await pics.shrink(f));
    };
    return sides;
  },

  /* So wird das jeweilige Fach geprüft; ohne Eintrag gilt die gemischte Vorgabe */
  style(courseId) {
    return {
      'plan-prod1': `- Die Prüfung ist Multiple Choice. Mindestens zwei Drittel der Karten sind Multiple Choice mit 4 Antworten und genau einer richtigen.
- Frag nach Begriffen, Unterschieden zwischen ähnlichen Verfahren, Voraussetzungen und Abbruchkriterien.
- Zu jedem Rechenverfahren auch Karten mit konkreten Zahlen, im E: steht der Rechenweg.`,
      'plan-kore': `- Die Prüfung ist Multiple Choice und besteht nur aus Rechenbeispielen. Die meisten Karten sind Rechenaufgaben mit konkreten Zahlen und 4 Ergebnissen, genau eines richtig.
- Die falschen Ergebnisse entsprechen typischen Rechenfehlern. Im E: steht der Rechenweg Schritt für Schritt.
- Dazu wenige Karten zu Formeln und zur Reihenfolge der Schritte.`,
      'plan-mark1': `- Die Prüfung besteht aus Richtig/Falsch-Fragen. Die meisten Karten sind Aussagen mit genau den zwei Antworten "[ ] True" und "[ ] False", davon etwa die Hälfte falsch.
- Schreib Frage und Antworten auf Englisch. Im E: steht auf Deutsch, warum, und bei falschen Aussagen immer, wie es richtig lautet.
- Prüfe vor allem, welcher Begriff zu welcher Definition gehört.`,
    }[courseId] || '- Mische die drei Typen: offene Fragen, Lückentext und Multiple Choice (4 Antworten, mindestens eine richtig, falsche Antworten müssen plausibel sein).';
  },

  prompt(courseId) {
    return `Erstelle aus den angehängten Unterlagen Lernkarten für die Prüfung "${course(courseId).name}" (Uni Wien, Bachelor Internationale Betriebswirtschaft).

Regeln:
- Deck den gesamten Stoff ab. Eine Karte prüft genau eine Sache.
- Frag nach Verständnis und Anwendung, nicht nur nach Definitionen. Jede Frage muss für sich allein verständlich sein.
- Verwende nur, was in den Unterlagen steht. Nichts erfinden.
${this.style(courseId)}
- Pro Karte nur eine Information. Listen nicht am Stück abfragen, sondern auf mehrere Karten oder Lückentexte verteilen.
- Frag leicht verwechselbare Begriffe und Verfahren direkt gegeneinander ab.
- Im E: steht kurz das Warum, nicht nur das Ergebnis.
- Antworten kurz und merkbar.

Gib NUR die Karten aus, exakt in diesem Format, mit einer Leerzeile zwischen den Karten:

T: Name des Kapitels

F: Frage
A: Antwort

L: Satz mit {{gesuchtem Begriff}}.
E: kurze Erklärung

F: Multiple-Choice-Frage
[x] richtige Antwort
[ ] falsche Antwort
[ ] falsche Antwort
[ ] falsche Antwort
E: warum`;
  },

  importForm(courseId) {
    const dialog = $('#dialog');
    dialog.innerHTML = `<form method="dialog"><h2>Karten mit KI</h2>
      <ol class="small muted steps"><li><button type="button" data-copy>Prompt kopieren</button></li><li>In NotebookLM nur die gewünschte Quelle anhaken und den Prompt in den Chat einfügen.</li><li>Die Antwort hier einfügen.</li></ol>
      <textarea name="text" rows="10" placeholder="F: …&#10;A: …" aria-label="Antwort der KI"></textarea>
      <p class="small" data-count></p>
      <div class="buttons"><button type="button" data-cancel>Abbrechen</button><button class="primary" disabled>Übernehmen</button></div></form>`;
    const form = $('form', dialog);
    const submit = $('.primary', form);
    let found = [];
    form.elements.text.oninput = () => {
      found = this.parse(form.elements.text.value);
      const mc = found.filter((c) => c.options).length;
      $('[data-count]', form).textContent = !form.elements.text.value.trim() ? '' : found.length ? `${found.length} Karten erkannt${mc ? `, davon ${mc} Multiple Choice` : ''}. Erstes Beispiel: ${found[0].front.slice(0, 90)}` : 'Keine Karten erkannt. Zeilen müssen mit F:, A: oder L: beginnen.';
      submit.disabled = !found.length;
    };
    $('[data-copy]', form).onclick = async (e) => {
      const button = e.currentTarget;
      try { await navigator.clipboard.writeText(this.prompt(courseId)); button.textContent = 'Kopiert ✓'; }
      catch { form.elements.text.value = this.prompt(courseId); form.elements.text.select(); button.textContent = 'Bitte markierten Text kopieren'; }
    };
    $('[data-cancel]', form).onclick = () => dialog.close();
    form.onsubmit = (e) => {
      e.preventDefault();
      const n = this.add(courseId, found);
      dialog.close();
      toast(`${n} Karten hinzugefügt${n < found.length ? `, ${found.length - n} gab es schon` : ''}`);
    };
    dialog.showModal();
  },

  /* Inhalt des Reiters „Karten“ auf der Kursseite */
  panel(courseId) {
    const list = this.of(courseId);
    const t = this.today(courseId);
    const n = t.due.length + t.fresh.length;
    const exam = this.examDate(courseId);
    const hard = list.filter((c) => this.isHard(c)).length;
    return `${list.length ? `<section class="card mb deck-head" style="${colorVar(course(courseId).color)}">
        <div class="grow"><h2>${n ? `${n} Karten für heute` : t.subject && t.day ? 'Für heute erledigt ✓' : 'Heute nicht dran'}</h2>
          <p class="small muted">${t.due.length} zum Wiederholen · ${t.fresh.length} neue · ${list.length} insgesamt${exam ? ` · Prüfung ${relDays(exam)}` : ''}</p>
          <div class="progress"><i style="width:${this.mastery(list) * 100}%"></i></div><p class="small muted">${Math.round(this.mastery(list) * 100)} % sitzen</p></div>
        <div class="actions">${extra.button(courseId)}<div class="actions">${n ? `<button class="primary big" data-act="study" data-id="${esc(courseId)}">Lernen</button>` : ''}
          <button data-act="practice" data-id="${esc(courseId)}">Alle üben</button>${list.length ? `<button data-act="card-reset" data-id="${esc(courseId)}">Zurücksetzen</button><button data-act="card-remove" data-id="${esc(courseId)}">Karten löschen</button>` : ''}${hard ? `<button data-act="hard" data-id="${esc(courseId)}">Schwierige (${hard})</button>` : ''}</div></section>` : ''}
      <section class="card"><div class="actions" style="margin-bottom:12px">${extra.button(courseId)}<button class="primary" data-act="card-import" data-id="${esc(courseId)}">✨ Mit KI</button><button data-act="card-add" data-id="${esc(courseId)}">+ Selbst schreiben</button></div>
        ${list.length ? `<input type="search" data-card-search placeholder="Karten durchsuchen" aria-label="Karten durchsuchen" value="${esc(cardsUi.search)}"><div id="card-list">${this.rows(courseId)}</div>`
    : `<div class="empty-pic">${pic('pinsel')}</div><p class="empty">Noch keine Karten. Lass sie dir von einer KI aus deinem Skript erstellen oder schreib sie selbst.</p>`}</section>`;
  },
  rows(courseId) {
    const q = cardsUi.search.trim().toLowerCase();
    const list = this.of(courseId).filter((c) => !q || `${c.front} ${c.back} ${c.topic}`.toLowerCase().includes(q));
    return list.slice(0, cardsUi.limit).map((c) => `<button class="card-row" data-act="card-edit" data-id="${esc(c.id)}"><span class="q">${c.frontImg ? '🖼 ' : ''}${this.html(c.front)}</span>
        <span class="small muted">${[c.topic, c.options ? 'Multiple Choice' : '', this.isNew(c) ? 'neu' : `wieder ${c.due <= today() ? 'heute' : relDays(c.due)}`].filter(Boolean).map(esc).join(' · ')}</span></button>`).join('')
      + (list.length > cardsUi.limit ? `<button data-act="card-more">Weitere ${list.length - cardsUi.limit} anzeigen</button>` : '')
      || '<p class="empty">Nichts gefunden.</p>';
  },
};

views.cards = () => {
  const ids = [...new Set([...cards.all().map((c) => c.courseId), ...currentCourses().map((c) => c.id)])].filter(course);
  return `<div class="head"><div><h1>Lernkarten</h1><p>${cards.all().filter(sprint.knows).length} sitzen, ${cards.all().filter(sprint.gold).length} davon golden</p></div>
    <div class="actions"><button class="primary" data-act="evening">Abendrunde</button>${state.cards.length ? `<button data-act="card-reset">Alles zurücksetzen</button>` : ''}</div></div>
    <div class="grid decks">${ids.map((id) => {
      const c = course(id);
      const t = cards.today(id);
      const n = t.due.length + t.fresh.length;
      const hard = cards.of(id).filter((x) => cards.isHard(x)).length;
      const pct = Math.round(cards.mastery(cards.of(id)) * 100);
      return `<section class="card deck" style="${colorVar(c.color)}">${thumb(id, 'cover-img')}
        <div class="deck-body"><p class="deck-count"><b>${t.total ? n : '0'}</b><span>${!t.total ? 'noch keine Karten' : t.subject ? 'heute dran' : 'Pause bis zum Sprint'}</span></p>
        <h3>${esc(c.name)}</h3><div class="progress"><i style="width:${pct}%"></i></div><p class="small muted">${t.total} Karten · ${pct} % sitzen</p>
        <div class="actions">${n ? `<button class="primary" data-act="study" data-id="${esc(id)}">Lernen</button>` : t.total ? `<button data-act="practice" data-id="${esc(id)}">Freiwillig üben</button>` : ''}${hard ? `<button data-act="hard" data-id="${esc(id)}">Schwierige (${hard})</button>` : ''}<button data-act="deck" data-id="${esc(id)}">${t.total ? 'Alle Karten' : 'Karten anlegen'}</button>${extra.button(id)}</div></div></section>`;
    }).join('') || '<p class="empty">Lade zuerst deinen Studienplan.</p>'}</div>`;
};
document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-card-search]')) return;
  cardsUi.search = e.target.value;
  $('#card-list').innerHTML = cards.rows(coursePage.id);
});

/* Lernfortschritt zurücksetzen, die Karten bleiben. Ohne Kurs: alle Karten samt Serie aus dem Kartenlernen. */
cards.reset = async (courseId) => {
  const what = courseId ? `in „${course(courseId).name}“` : 'in allen Kursen (auch die Serie aus dem Kartenlernen)';
  if (!await ask(`Lernfortschritt ${what} zurücksetzen?\nDie Karten bleiben erhalten.`, 'Zurücksetzen')) return;
  state.cards = state.cards.map((c) => {
    if (courseId && c.courseId !== courseId) return c;
    const { s, d, step, due, last, first, hard, eve, ...rest } = c;
    return { ...rest, reps: 0, lapses: 0 };
  });
  if (!courseId) state.logs = state.logs.filter((l) => l.examId !== 'cards');
  store.save();
  toast('Zurückgesetzt. Alle Karten sind wieder neu.');
};

/* Karten kapitelweise löschen, z. B. Testkarten */
cards.remove = (courseId) => {
  const topics = new Map();
  for (const c of cards.of(courseId)) topics.set(c.topic || '', (topics.get(c.topic || '') || 0) + 1);
  if (!topics.size) return toast('Keine Karten da');
  const list = [...topics];
  openForm({
    title: 'Karten löschen',
    hint: 'Hak an, was weg soll. Einzelne Karten löschst du, indem du sie in der Liste antippst.',
    fields: list.map(([topic, n], i) => ({ key: `t${i}`, label: `${topic || 'Ohne Kapitel'} (${n})`, type: 'checkbox', wide: true })),
    saveLabel: 'Löschen',
    onSave: async (d) => {
      const chosen = new Set(list.filter((_, i) => d[`t${i}`]).map(([topic]) => topic));
      const gone = cards.of(courseId).filter((c) => chosen.has(c.topic || ''));
      if (!gone.length) { toast('Nichts angehakt'); return false; }
      if (!await ask(`${gone.length} Karten endgültig löschen?`, 'Löschen')) return false;
      for (const c of gone) { pics.remove(c.frontImg); pics.remove(c.backImg); }
      const ids = new Set(gone.map((c) => c.id));
      state.cards = state.cards.filter((c) => !ids.has(c.id));
      store.save();
      toast(`${gone.length} Karten gelöscht`);
    },
  });
};
