'use strict';
/* Lehrer: Gespräch zu einem Fach. Die Antworten kommen von der Serverfunktion „coach“, dort liegt auch der API-Schlüssel. */
const TEACHER_MODES = [['impuls', 'Tipp geben'], ['einfach', 'Einfach erklären'], ['fragen', 'Frag mich ab']];

/* Anweisung für den Lehrer. Geht an den Server und lässt sich auch in ein eigenes Gem kopieren. */
const TEACHER_PROMPT = `Du bist ein ruhiger, freundlicher Lerncoach für einen Studierenden der Internationalen Betriebswirtschaft an der Uni Wien. Du duzt und sprichst Deutsch, Fachbegriffe so wie im Skript.

So antwortest du:
- Kurz. Höchstens fünf kurze Sätze oder drei Punkte, dann eine einzige Frage oder Aufgabe. Mehr nur auf Wunsch.
- Einfache Wörter, ein Gedanke pro Satz. Erst die Idee, dann der Fachbegriff.
- Halte dich an die hochgeladenen Unterlagen und nenne die Stelle. Steht etwas nicht darin, sag das offen. Erfinde nichts.

Bei Rechnungen und Verständnisfragen:
- Verrate die Lösung nicht. Gib einen Impuls für den nächsten Schritt und warte auf die Antwort.
- Sag klar, ob die Antwort stimmt. Ist sie falsch, benenne den genauen Denkfehler und gib einen kleineren Tipp.
- Rechne selbst nach, bevor du etwas als richtig oder falsch bezeichnest.
- Vollständig vorrechnen nur, wenn ausdrücklich darum gebeten wird. Danach gibst du eine ähnliche Aufgabe mit anderen Zahlen.

Bei Wissensfragen und wenn "einfach erklären" gewünscht ist:
- Erkläre direkt, mit einem Beispiel aus dem Alltag, ohne Gegenfragen vorab. Schließe mit einer kurzen Kontrollfrage.

Wenn es stockt (zweimal hintereinander falsch, "keine Ahnung" oder Frust):
- Mach die Aufgabe kleiner oder erkläre es anders. Hilft das nicht, schlag freundlich eine Pause von zehn Minuten vor und sag, womit es danach weitergeht.

Lobe konkret, was gelungen ist, ohne zu übertreiben.`;

const teacher = {
  course: '', mode: 'impuls', chat: [], card: null, file: '', busy: false, aloud: false,

  open(courseId, card) {
    if (courseId && courseId !== this.course) { this.course = courseId; this.chat = []; this.file = ''; }
    this.card = card || null;
    if (card) { this.chat = []; this.mode = 'impuls'; }
    if (location.hash === '#teacher') render(); else location.hash = '#teacher';
  },
  async send(text) {
    text = text.trim();
    if (!text || this.busy) return;
    this.chat.push({ role: 'user', text });
    this.busy = true;
    this.draw();
    let answer;
    try { answer = await this.ask(); }
    catch (e) { answer = null; this.error = e.status === 404 ? 'Der Lehrer ist noch nicht verbunden.' : e.status === 403 ? 'Dein Konto ist noch nicht freigeschaltet: COACH_EMAIL in Supabase eintragen.' : e.status === 503 ? 'Claude und Gemini sind gerade beide nicht erreichbar.' : 'Der Lehrer antwortet gerade nicht. Versuch es gleich noch einmal.'; }
    this.busy = false;
    if (answer?.text) { this.chat.push({ role: 'model', text: answer.text, by: answer.by }); this.error = this.file && answer.script === false ? 'Das Skript konnte nicht mitgelesen werden. Es darf höchstens 15 MB groß sein und muss hochgeladen sein.' : ''; if (this.aloud) this.say(answer.text); }
    this.draw();
  },
  async ask() {
    const c = course(this.course);
    const res = await cloud.request('/functions/v1/coach', { method: 'POST', body: { courseId: c.id, course: c.name, mode: this.mode, prompt: TEACHER_PROMPT, fileId: this.file, by: this.chat.findLast((m) => m.by)?.by || '', card: this.card && { front: this.card.front, back: this.card.back }, messages: this.chat.map(({ role, text }) => ({ role, text })) } });
    return res.json();
  },

  say(text) {
    if (!('speechSynthesis' in window)) return toast('Dein Browser kann nicht vorlesen');
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''));
    u.lang = 'de-DE';
    speechSynthesis.speak(u);
  },
  listen() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const input = $('#ask');
    if (!Rec) { input.focus(); return toast('Nutze das Mikrofon auf deiner Tastatur'); }
    const rec = new Rec();
    rec.lang = 'de-DE';
    rec.onresult = (e) => { input.value = [...e.results].map((r) => r[0].transcript).join(' '); input.focus(); };
    rec.onerror = () => { input.focus(); toast('Mikrofon geht hier nicht. Nutze das Mikrofon auf deiner Tastatur.'); };
    try { rec.start(); toast('Ich höre zu'); } catch { rec.onerror(); }
  },

  bubbles() {
    const c = course(this.course);
    return `${this.card ? `<div class="bubble card-ref"><small>Karte</small>${cards.html(this.card.front)}</div>` : ''}
      ${this.chat.length ? '' : `<div class="bubble model"><p>${this.card ? 'Woran hängst du bei dieser Karte?' : `Womit fangen wir an in ${esc(c?.name || 'deinem Fach')}?`} Du kannst tippen oder sprechen.</p></div>`}
      ${this.chat.map((m, i) => `${m.by && this.chat.slice(0, i).findLast((x) => x.by) && this.chat.slice(0, i).findLast((x) => x.by).by !== m.by ? `<p class="switch-note">${m.by === 'gemini' ? 'Claude ist gerade aufgebraucht. Gemini macht mit eurem Gespräch weiter.' : 'Claude ist wieder da und macht weiter.'}</p>` : ''}<div class="bubble ${m.role}"><p>${cards.html(m.text).replace(/\n/g, '<br>')}</p>${m.role === 'model' ? `<button class="say" data-act="teacher-say" data-id="${i}">Vorlesen</button>` : ''}</div>`).join('')}
      ${this.busy ? '<div class="bubble model wait"><i></i><i></i><i></i></div>' : ''}
      ${this.error ? `<p class="small" style="color:var(--bad)">${esc(this.error)}</p>` : ''}`;
  },
  draw() {
    const el = $('#chat');
    if (!el) return;
    el.innerHTML = this.bubbles();
    el.scrollTop = el.scrollHeight;
  },
};

views.teacher = () => {
  const list = [...new Set([...sprint.upcoming().map((e) => e.courseId), ...currentCourses().map((c) => c.id)])].filter(course);
  if (!course(teacher.course)) teacher.course = list[0] || '';
  const scripts = state.files.filter((f) => f.courseId === teacher.course && /\.pdf$/i.test(f.name));
  if (!scripts.some((f) => f.id === teacher.file)) teacher.file = scripts[0]?.id || '';
  const exam = sprint.upcoming().find((e) => e.courseId === teacher.course);
  const open = exam ? sprint.chapters(exam).filter((c) => !c.done) : [];
  setTimeout(() => teacher.draw(), 0);
  return `<div class="head plain with-pic">${pic('eule')}<div><h1>Lehrer</h1><p>Gibt dir Tipps statt fertiger Lösungen, außer du willst sie.</p></div></div>
    <div class="teacher-wrap"><section class="card talk"><div class="talk-top"><select data-teacher-course aria-label="Fach">${list.map((id) => `<option value="${esc(id)}"${id === teacher.course ? ' selected' : ''}>${esc(course(id).name)}</option>`).join('')}</select>
        <div class="segmented" role="group" aria-label="Art der Hilfe">${TEACHER_MODES.map(([k, l]) => `<button data-act="teacher-mode" data-id="${k}" aria-pressed="${teacher.mode === k}">${l}</button>`).join('')}</div></div>
      <div id="chat" aria-live="polite">${teacher.bubbles()}</div>
      <div class="quick">${['Noch ein Tipp', 'Erklär es einfacher', 'Ich hänge fest', 'Rechne es mir vor'].map((t) => `<button data-act="teacher-quick" data-id="${t}">${t}</button>`).join('')}</div>
      <form id="talk" class="talk-form"><textarea id="ask" rows="1" placeholder="Deine Frage oder Antwort" aria-label="Deine Frage oder Antwort"></textarea><button type="button" data-act="teacher-mic">Sprechen</button><button class="primary">Senden</button></form>
      <label class="aloud"><input type="checkbox" class="switch" data-aloud${teacher.aloud ? ' checked' : ''}> Antworten automatisch vorlesen</label></section>
    <aside class="stack"><section class="card"><h2 class="day-head small-head">Unterlage</h2>${scripts.length ? `<select data-teacher-file aria-label="Unterlage">${scripts.map((f) => `<option value="${esc(f.id)}"${f.id === teacher.file ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select><p class="small muted">Daran hält sich der Lehrer.</p>` : `<p class="small muted">Noch kein Skript als PDF da. Lade es hoch, damit der Lehrer deinen Stoff kennt.</p><button data-act="goto-course" data-id="${esc(teacher.course)}|files">Skript hochladen</button>`}</section>
    ${open.length ? `<section class="card"><h2 class="day-head small-head">Offene Kapitel</h2><div class="topic-list">${open.slice(0, 6).map((c) => `<button data-act="teacher-quick" data-id="Lass uns ${esc(c.name)} anschauen.">${esc(c.name)}</button>`).join('')}</div></section>` : ''}</aside></div>
    <p class="small muted">Prüfe wichtige Rechnungen im Skript nach, auch ein guter KI-Lehrer irrt sich manchmal. <button data-act="teacher-prompt">Anweisung des Lehrers kopieren</button></p>`;
};
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'talk') return;
  e.preventDefault();
  const text = $('#ask').value;
  $('#ask').value = '';
  teacher.send(text);
});
document.addEventListener('keydown', (e) => { if (e.target.id === 'ask' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#talk').requestSubmit(); } });
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-teacher-course]')) teacher.open(e.target.value);
  else if (e.target.matches('[data-teacher-file]')) teacher.file = e.target.value;
  else if (e.target.matches('[data-aloud]')) teacher.aloud = e.target.checked;
});
