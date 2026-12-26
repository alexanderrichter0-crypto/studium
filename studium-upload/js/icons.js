'use strict';
/* Eigene Zwei-Farben-Icons: dunkle Linie plus ein oranger Teil, der sich bewegt (siehe css/icons.css) */
const ICONS = {
  today: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/><path class="a" d="M10 20v-6h4v6"/>',
  courses: '<path d="M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2zm0 15a2 2 0 0 0 2 1h14v-3"/><path class="a" d="M13 3v8l2.5-2 2.5 2V3"/>',
  exams: '<path d="M20 12v8H4V5h11"/><path class="a" pathLength="1" d="M8 11l4 4 9-10"/>',
  cards: '<path class="a" d="M4 17V4h13"/><path d="M8 8h12v12H8z"/>',
  podcast: '<path d="M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H4zM17 14h3v6h-3z"/><path class="a" d="M10.500 15v3M13.500 14v5"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/><path class="a" d="M8 14h3v3H8z"/>',
  semester: '<path d="M4 4h4v16H4zM16 4h4v14h-4z"/><path class="a" d="M10 4h4v11h-4z"/>',
  studies: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5"/><path class="a" d="M22 9v7"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><path class="a" d="M16 5v4"/><path class="a b" d="M10 15v4"/>',
  teacher: '<path d="M4 4h16v12h-9l-5 4v-4H4z"/><path class="a" d="M9 10h6"/>',
  food: '<path d="M3 12h18a9 9 0 0 1-6 8H9a9 9 0 0 1-6-8z"/><path class="a" d="M9 8V4M14 8V3"/>',
  more: '<path d="M4 7h16M4 17h16"/><path class="a" d="M4 12h16"/>',
  evening: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/><path class="a" d="M17 3v5M14.500 5.500h5"/>',
};
