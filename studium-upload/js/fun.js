'use strict';
/* Motivation: Konfetti, Feiern, Streak und Abzeichen */
const fun = {
  confetti(x = innerWidth / 2, y = innerHeight / 3, n = 70) {
    const colors = ['#f2791f', '#ffc35c', '#2f6f60', '#7fc5b0', '#e87ba4', '#2a78d6'];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.className = 'confetti';
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 260;
      el.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--x:${Math.cos(angle) * dist}px;--y:${Math.sin(angle) * dist + 120}px;--r:${Math.random() * 720 - 360}deg;--t:${0.9 + Math.random() * 0.8}s`;
      document.body.append(el);
      setTimeout(() => el.remove(), 1800);
    }
  },

  party({ icon, title, text, from, to, label }) {
    $('.party')?.remove();
    const el = document.createElement('div');
    el.className = 'party';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    el.innerHTML = `<div><div class="big-icon">${icon}</div><h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      ${to != null ? `<div class="progress"><i style="width:${from}%"></i></div><p class="small muted">${esc(label)}</p>` : ''}
      <button class="primary">Weiter so</button></div>`;
    document.body.append(el);
    const close = () => { el.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    el.onclick = (e) => { if (e.target === el || e.target.closest('button')) close(); };
    document.addEventListener('keydown', onKey);
    $('button', el).focus();
    if (to != null) { const bar = $('.progress i', el); bar.getBoundingClientRect(); bar.style.width = `${to}%`; }
    this.confetti(innerWidth / 2, innerHeight / 2.6, 110);
  },

  /* Kurs wurde auf „bestanden“ gesetzt */
  passed(c) {
    const total = num(state.settings.targetEcts, 180) || 180;
    const now = passedEcts();
    this.party({
      icon: '🎓', title: 'Bestanden!',
      text: `${c.name} ist geschafft. +${fmtNum(num(c.ects))} ECTS${c.grade ? `, Note ${c.grade}` : ''}.`,
      from: Math.max(0, (now - num(c.ects)) / total * 100), to: Math.min(100, now / total * 100),
      label: now >= total ? 'Studium abgeschlossen!' : `${fmtNum(now)} von ${total} ECTS, noch ${fmtNum(total - now)}`,
    });
  },

  /* Nach einem Lerneintrag: ist das Tagesziel komplett? */
  afterLog() {
    const plans = planner.all().filter((p) => p.quotaToday > 0 || p.loggedToday > 0);
    if (!plans.length || plans.some((p) => p.openToday > 0)) return;
    const n = planner.streak();
    this.party({ icon: '🔥', title: 'Tagesziel geschafft!', text: n > 1 ? `${n} Tage in Folge. Du bist richtig dran.` : 'Der erste Tag deiner Serie. Morgen wieder?' });
  },

  bestStreak() {
    const dates = [...new Set(state.logs.filter((l) => l.units > 0).map((l) => l.date))].sort();
    let best = 0;
    let run = 0;
    let prev = null;
    for (const d of dates) {
      let gap = !prev;
      for (let x = prev && addDays(prev, 1); !gap && x < d; x = addDays(x, 1)) if (!planner.isRest(x)) gap = true;
      run = gap ? 1 : run + 1;
      best = Math.max(best, run);
      prev = d;
    }
    return best;
  },

  streakCard() {
    const n = planner.streak();
    const logged = new Set(state.logs.filter((l) => l.units > 0).map((l) => l.date));
    const monday = addDays(today(), -weekday(today()));
    return `<section class="card"><div class="streak"><span class="flame${n ? ' lit' : ''}" aria-hidden="true">🔥</span><div><b>${n}</b> ${n === 1 ? 'Tag' : 'Tage'} in Folge<br>
      <span class="small muted">${n ? `Rekord: ${Math.max(n, this.bestStreak())}` : 'Heute lernen und die Serie starten'}</span></div></div>
      <div class="dots7">${WEEKDAYS.map((label, i) => {
        const d = addDays(monday, i);
        const done = logged.has(d);
        return `<div><i class="${done ? 'done' : ''}${d === today() ? ' now' : ''}">${done ? '✓' : planner.isRest(d) ? '·' : ''}</i>${label}</div>`;
      }).join('')}</div></section>`;
  },

  badges() {
    const best = this.bestStreak();
    const ects = passedEcts();
    const units = state.logs.reduce((s, l) => s + l.units, 0);
    const passed = state.courses.filter((c) => c.status === 'bestanden');
    const steop = state.courses.filter((c) => ['vwl', 'abwl', 'gstat'].includes(c.tpl));
    const list = [
      ['🌱', 'Erster Schritt', 'etwas gelernt', units > 0],
      ['🔥', '3er Serie', '3 Tage in Folge', best >= 3],
      ['⚡', 'Eine Woche', '7 Tage in Folge', best >= 7],
      ['💎', 'Ein Monat', '30 Tage in Folge', best >= 30],
      ['📚', 'Bücherwurm', '500 Einheiten', units >= 500],
      ['✅', 'Erster Kurs', 'bestanden', passed.length >= 1],
      ['🚀', 'StEOP', 'geschafft', steop.length === 3 && steop.every((c) => c.status === 'bestanden')],
      ['🥉', '60 ECTS', 'ein Drittel', ects >= 60],
      ['🥈', '120 ECTS', 'zwei Drittel', ects >= 120],
      ['🎓', 'Bachelor', '180 ECTS', ects >= 180],
    ];
    return `<section class="card" style="margin-top:16px"><h2>Abzeichen <span class="muted small">${list.filter((b) => b[3]).length} von ${list.length}</span></h2>
      <div class="badges">${list.map(([icon, name, how, got]) => `<div class="badge${got ? ' got' : ''}"><span aria-hidden="true">${icon}</span>${name}<small>${got ? '✓ ' : ''}${how}</small></div>`).join('')}</div></section>`;
  },
};
