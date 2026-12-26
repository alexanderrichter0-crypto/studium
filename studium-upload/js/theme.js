'use strict';
/* Ansicht: hell, dunkel oder wie das Gerät */
const theme = {
  names: [['auto', 'Wie das Gerät'], ['light', 'Hell'], ['dark', 'Dunkel']],
  host: document.documentElement.dataset.theme, // Vorgabe der umgebenden Seite, falls es eine gibt
  wanted() { return ['light', 'dark'].includes(state.settings.theme) ? state.settings.theme : this.host; },
  dark() { const t = this.wanted(); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; },
  apply() {
    const root = document.documentElement;
    const t = this.wanted();
    if (t && root.dataset.theme !== t) root.dataset.theme = t;
    if (!t && root.dataset.theme) delete root.dataset.theme;
    document.body.dataset.stage = this.stage();
  },
  /* Landschaft hinter der Seite: in der freien Zeit blüht alles, im Sprint klart es mit dem Fortschritt auf */
  stage() {
    const list = sprint.active();
    const exam = list.find((e) => e.id === sprint.ui.exam) || list[0];
    if (!exam) return 3;
    const ready = sprint.readiness(exam);
    return ready < 0.25 ? 1 : ready < 0.75 ? 2 : 3;
  },
  nav() {
    const dark = this.dark();
    return `<a href="#" class="mode-btn" role="button" data-act="theme" data-id="${dark ? 'light' : 'dark'}" aria-label="${dark ? 'Helle' : 'Dunkle'} Ansicht" title="${dark ? 'Helle' : 'Dunkle'} Ansicht"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${dark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>' : '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'}</svg><span>${dark ? 'Hell' : 'Dunkel'}</span></a>`;
  },
  picker() {
    return `<label class="mode"><span class="grow">Dunkle Ansicht</span><input type="checkbox" class="switch" data-theme-switch${this.dark() ? ' checked' : ''}></label>`;
  },
};
/* Ändert die umgebende Seite ihre Ansicht, gilt das nur, solange hier nichts gewählt ist */
new MutationObserver(() => {
  const now = document.documentElement.dataset.theme;
  if (now === theme.wanted()) return;
  theme.host = now;
  theme.apply();
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
document.addEventListener('change', (e) => {
  if (!e.target.matches('[data-theme-switch]')) return;
  state.settings.theme = e.target.checked ? 'dark' : 'light';
  store.save();
  render();
});
