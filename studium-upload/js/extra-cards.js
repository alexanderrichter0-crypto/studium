'use strict';
/* Zusätzliche Karten, die man mit einem Tipp übernimmt. Eigene Zahlen, je Aufgabe der Rechenweg. */
const EXTRA_CARDS = {
  'plan-kore': `T: Grundlagen und Kostentheorie

F: Bei 2.000 Stück betragen die Gesamtkosten 50.000 €, bei 3.000 Stück 65.000 € (linearer Verlauf). Wie hoch sind die Fixkosten?
[x] 20.000 €
[ ] 15.000 €
[ ] 30.000 €
[ ] 5.000 €
E: 1. variable Stückkosten = (65.000 − 50.000) / (3.000 − 2.000) = 15 €. 2. Fixkosten = 50.000 − 15 · 2.000 = 20.000 €.

F: Preis-Absatz-Funktion p(x) = 100 − 2x, Kosten K(x) = 200 + 20x. Wie hoch ist der maximale Gewinn?
[x] 600
[ ] 800
[ ] 1.200
[ ] 1.000
E: 1. G(x) = 100x − 2x² − 200 − 20x. 2. G'(x) = 80 − 4x = 0, also x = 20. 3. G = 60 · 20 − (200 + 400) = 600.

F: Fixkosten 12.000 €, variable Stückkosten 8 €, Menge 1.500 Stück. Wie hoch sind die gesamten Stückkosten?
[x] 16 €
[ ] 8 €
[ ] 20 €
[ ] 12 €
E: Fixkosten je Stück = 12.000 / 1.500 = 8 €. Dazu 8 € variabel = 16 €.

T: Kostenartenrechnung und Lücke-Theorem

F: Investition 90.000 €, 3 Jahre linear abgeschrieben, Zins 10 %, Einzahlungsüberschuss je Jahr 40.000 €. Wie hoch ist der Residualgewinn im 2. Jahr?
[x] 4.000 €
[ ] 10.000 €
[ ] 1.000 €
[ ] 7.000 €
E: 1. Abschreibung 30.000. 2. Gebundenes Kapital zu Beginn von Jahr 2: 60.000, Zinsen 6.000. 3. Residualgewinn = 40.000 − 30.000 − 6.000 = 4.000 €.

F: Die Residualgewinne sind 1.000 €, 4.000 € und 7.000 € (Zins 10 %). Wie hoch ist der Kapitalwert?
[x] 9.474,08 €
[ ] 12.000,00 €
[ ] 10.909,09 €
[ ] 8.264,46 €
E: 1.000/1,1 + 4.000/1,1² + 7.000/1,1³ = 909,09 + 3.305,79 + 5.259,20 = 9.474,08 €. Nach dem Lücke-Theorem ist das gleich dem Kapitalwert der Zahlungen.

T: Kostenstellenrechnung und innerbetriebliche Leistungsverrechnung

F: Strom: primäre Kosten 9.200 €, 100.000 kWh, davon 20.000 an die Reparatur. Reparatur: 6.000 €, 1.000 h, davon 100 an Strom. Verrechnungssatz je kWh im Simultanverfahren?
[x] 0,10 €
[ ] 0,092 €
[ ] 0,115 €
[ ] 0,12 €
E: 1. Strom: 100.000 s = 9.200 + 100 r. 2. Reparatur: 1.000 r = 6.000 + 20.000 s, also r = 6 + 20 s. 3. Einsetzen: 98.000 s = 9.800, s = 0,10 €.

F: Gleiche Angaben (Strom 9.200 €, 100.000 kWh, 20.000 an Reparatur; Reparatur 6.000 €, 1.000 h, 100 an Strom; Satz je kWh 0,10 €). Verrechnungssatz je Reparaturstunde im Simultanverfahren?
[x] 8,00 €
[ ] 6,00 €
[ ] 6,67 €
[ ] 8,71 €
E: r = (6.000 + 20.000 · 0,10) / 1.000 = 8 €. Geteilt wird durch die gesamte Leistung, auch durch die Stunden an Strom.

F: Strom: 9.200 €, 100.000 kWh, davon 20.000 an Reparatur. Reparatur: 6.000 €, 1.000 h, davon 100 an Strom. Stufenleiterverfahren, Strom zuerst: Satz je Reparaturstunde?
[x] 8,71 €
[ ] 8,00 €
[ ] 7,84 €
[ ] 6,67 €
E: 1. Strom: 9.200 / 100.000 = 0,092 €. 2. Reparatur: 6.000 + 20.000 · 0,092 = 7.840 €. 3. Die Stunden an Strom zählen nicht mehr: 7.840 / 900 = 8,71 €.

T: Kostenträgerrechnung, Kalkulation und Periodenerfolgsrechnung

F: Fertigungsmaterial 40 €, Materialgemeinkosten 20 %, Fertigungslöhne 30 €, Fertigungsgemeinkosten 150 %, Verwaltung und Vertrieb 10 %. Wie hoch sind die Selbstkosten?
[x] 135,30 €
[ ] 123,00 €
[ ] 115,00 €
[ ] 130,00 €
E: Material 40 · 1,2 = 48. Fertigung 30 · 2,5 = 75. Herstellkosten 123. Selbstkosten 123 · 1,1 = 135,30 €.

F: Produziert 1.000, verkauft 800 Stück, Preis 40 €, variable Kosten 20 €, fixe Herstellkosten 10.000 €. Periodenerfolg auf Vollkostenbasis?
[x] 8.000 €
[ ] 6.000 €
[ ] 10.000 €
[ ] 2.000 €
E: Herstellkosten je Stück = 20 + 10.000/1.000 = 30 €. Erfolg = 800 · (40 − 30) = 8.000 €.

F: Produziert 1.000, verkauft 800 Stück, Preis 40 €, variable Kosten 20 €, fixe Herstellkosten 10.000 €. Periodenerfolg auf Teilkostenbasis?
[x] 6.000 €
[ ] 8.000 €
[ ] 16.000 €
[ ] 4.000 €
E: 800 · (40 − 20) = 16.000, minus alle Fixkosten 10.000 = 6.000 €. Der Unterschied zur Vollkostenrechnung sind 200 Stück Lageraufbau mal 10 €.

F: Sorte A: 1.000 Stück, Äquivalenzziffer 1. Sorte B: 500 Stück, Äquivalenzziffer 1,6. Gesamtkosten 36.000 €. Stückkosten von B?
[x] 32 €
[ ] 20 €
[ ] 24 €
[ ] 38,40 €
E: Recheneinheiten = 1.000 + 500 · 1,6 = 1.800. Je Einheit 36.000 / 1.800 = 20 €. Sorte B: 20 · 1,6 = 32 €.`,
};

const extra = {
  /* Noch nicht übernommene Zusatzkarten eines Kurses */
  open(courseId) {
    const have = new Set(cards.of(courseId).map((c) => c.front.trim().toLowerCase()));
    return EXTRA_CARDS[courseId] ? cards.parse(EXTRA_CARDS[courseId]).filter((c) => !have.has(c.front.trim().toLowerCase())) : [];
  },
  add(courseId) { toast(`${cards.add(courseId, this.open(courseId))} Rechenkarten hinzugefügt`); },
  button(courseId) {
    const n = this.open(courseId).length;
    return n ? `<button data-act="extra-cards" data-id="${esc(courseId)}">+ ${n} Rechenkarten</button>` : '';
  },
};

/* Themen 5 bis 10, Formeln und Vorzeichen wie im E-Book der Lehrveranstaltung */
EXTRA_CARDS['plan-kore'] += `

T: Mehrstufige Deckungsbeitragsrechnung und Break-Even-Analyse

F: Fixkosten 240.000 €, Preis 80 €, variable Stückkosten 50 €. Wie hoch ist die Break-Even-Menge?
[x] 8.000 Stück
[ ] 3.000 Stück
[ ] 4.800 Stück
[ ] 6.000 Stück
E: BEM = FK / db = 240.000 / (80 − 50) = 8.000 Stück.

F: Fixkosten 240.000 €, Preis 80 €, variable Stückkosten 50 €, Zielgewinn 60.000 €. Welche Menge ist nötig?
[x] 10.000 Stück
[ ] 2.000 Stück
[ ] 8.000 Stück
[ ] 12.000 Stück
E: x = (FK + G) / db = 300.000 / 30 = 10.000 Stück.

F: Fixkosten 180.000 €, Preis 40 €, variable Stückkosten 25 €. Wie hoch ist der Break-Even-Umsatz?
[x] 480.000 €
[ ] 300.000 €
[ ] 180.000 €
[ ] 720.000 €
E: 1. BEM = 180.000 / 15 = 12.000 Stück. 2. BEU = 12.000 · 40 = 480.000 €.

F: Produkt A: Umsatz 600.000 €, variable Kosten 360.000 €. Produkt B: Umsatz 400.000 €, variable Kosten 360.000 €. Fixkosten 210.000 €. Break-Even-Umsatz bei gleichem prozentuellem Rückgang?
[x] 750.000 €
[ ] 840.000 €
[ ] 525.000 €
[ ] 2.100.000 €
E: 1. Gesamt-DB = 240.000 + 40.000 = 280.000, also 28 % vom Umsatz. 2. BEU = 210.000 / 0,28 = 750.000 €. Nicht den einfachen Mittelwert der Spannen nehmen.

F: DB-Spanne A 40 % (Umsatz max. 600.000 €), B 10 % (Umsatz max. 400.000 €), Fixkosten 210.000 €. Obergrenze des Break-Even-Umsatzes?
[x] 825.000 €
[ ] 750.000 €
[ ] 525.000 €
[ ] 2.100.000 €
E: Ungünstigster Fall: zuerst das schwache Produkt B ganz (400.000 Umsatz, 40.000 DB). Rest 170.000 / 0,40 = 425.000 aus A. Zusammen 825.000 €.

F: Gruppe aus A (DB I 300.000 €, produktfix 100.000 €) und B (DB I 150.000 €, produktfix 180.000 €), gruppenfix 90.000 €. DB III der Gruppe?
[x] 80.000 €
[ ] 170.000 €
[ ] 360.000 €
[ ] 110.000 €
E: DB II: A 200.000, B −30.000, zusammen 170.000. DB III = 170.000 − 90.000 = 80.000 €.

T: Programmplanung, Preisunter- und Preisobergrenzen

F: Ein Engpass. A: db 12 €, 4 min. B: db 20 €, 10 min. C: db 6 €, 1,5 min. In welcher Reihenfolge wird produziert?
[x] C, A, B
[ ] B, A, C
[ ] A, B, C
[ ] C, B, A
E: Relativer DB je Minute: C 4 €, A 3 €, B 2 €. Gereiht wird nach db je Engpasseinheit, nicht nach db je Stück.

F: Kapazität 6.000 min. A: db 12 €, 4 min, max. 800. B: db 20 €, 10 min, max. 500. C: db 6 €, 1,5 min, max. 1.000. Wie viele Stück B?
[x] 130
[ ] 500
[ ] 280
[ ] 600
E: Reihenfolge C, A, B. C braucht 1.500 min, A 3.200 min, Rest 1.300 min. B = 1.300 / 10 = 130 Stück.

F: Optimales Programm: C 1.000 Stück (db 6 €), A 800 (db 12 €), B 130 (db 20 €). Fixkosten 10.000 €. Periodenerfolg?
[x] 8.200 €
[ ] 18.200 €
[ ] 15.600 €
[ ] 3.000 €
E: DB = 6.000 + 9.600 + 2.600 = 18.200. Erfolg = 18.200 − 10.000 = 8.200 €.

F: Engpass voll ausgelastet; verdrängt würde B mit 2 € DB je Minute (B belegt 1.300 min). Zusatzauftrag: 200 Stück, variable Kosten 14 €, 5 min je Stück. Kurzfristige Preisuntergrenze je Stück?
[x] 24 €
[ ] 14 €
[ ] 29 €
[ ] 34 €
E: PUG = variable Kosten + Opportunitätskosten = 14 + 5 min · 2 € = 24 €.

F: Von Produkt B (db 20 €, 10 min) könnten noch 370 Stück verkauft werden, die Kapazität fehlt. Preisobergrenze je zusätzlicher Stunde?
[x] 120 €
[ ] 20 €
[ ] 2 €
[ ] 180 €
E: 20 € / 10 min = 2 € je Minute, mal 60 = 120 € je Stunde.

F: max 40·x1 + 60·x2 mit Rohstoff x1 + x2 ≤ 70 und Maschine x1 + 3·x2 ≤ 150. Optimales Programm?
[x] x1 = 30, x2 = 40
[ ] x1 = 70, x2 = 0
[ ] x1 = 0, x2 = 50
[ ] x1 = 40, x2 = 30
E: Schnittpunkt: 2·x2 = 80, also x2 = 40 und x1 = 30. DB = 3.600. Die Eckpunkte (70|0) mit 2.800 und (0|50) mit 3.000 sind schlechter.

T: Make or Buy, Verfahrenswahl und temporäre Stilllegung

F: Kein Engpass. Variable Herstellkosten 24 €, zugeteilte Fixkosten 10 €, Zukaufpreis 30 €. Was ist richtig?
[x] Selbst fertigen, weil 30 € über den variablen Kosten liegt
[ ] Zukaufen, weil 30 € unter den Vollkosten von 34 € liegt
[ ] Zukaufen, weil so 10 € Fixkosten wegfallen
[ ] Beides ist gleich gut
E: Ohne Engpass zählen nur die variablen Kosten. Die Fixkosten bleiben auch beim Zukauf.

F: Kapazität 5.000 min. Ersparnis je Stück und Zeit: X 8 € / 2 min (Bedarf 1.000), Y 15 € / 5 min (600), Z 6 € / 1 min (1.500). Wie viele Y werden zugekauft?
[x] 300
[ ] 600
[ ] 0
[ ] 1.000
E: Relative Ersparnis: Z 6, X 4, Y 3 € je min. Z 1.500 min, X 2.000 min, Rest 1.500 min = 300 Stück Y selbst, 300 zugekauft.

F: Maschine I: 6.000 € + 9 € je Stück. Maschine II: 15.000 € + 6 € je Stück. Ab welcher Menge ist II günstiger?
[x] 3.000 Stück
[ ] 1.000 Stück
[ ] 2.500 Stück
[ ] 1.400 Stück
E: 6.000 + 9x = 15.000 + 6x, also x = 3.000.

F: Stilllegung für 3 Monate, Produktfixkosten im Zeitraum 120.000 €. 25 % sofort abbaubar (Folgekosten 5.000 €), 50 % nach 2 Monaten (Folgekosten 8.000 €). Nettokostenabbauwert?
[x] 37.000 €
[ ] 90.000 €
[ ] 77.000 €
[ ] 45.000 €
E: Sofort: 30.000 − 5.000 = 25.000. Nach 2 Monaten wirkt nur 1 Monat: 60.000 / 3 − 8.000 = 12.000. Summe 37.000 €.

F: Nettokostenabbauwert 37.000 €, Deckungsbeitrag im selben Zeitraum 30.000 €. Entscheidung?
[x] Vorübergehend stilllegen, das Ergebnis steigt um 7.000 €
[ ] Weiterführen, weil der DB positiv ist
[ ] Stilllegen, das Ergebnis steigt um 37.000 €
[ ] Weiterführen, das spart 7.000 €
E: Stilllegen lohnt sich, wenn der Nettokostenabbauwert höher ist als der entgehende DB: 37.000 − 30.000 = 7.000 €.

T: Abweichungsanalyse auf Kostenstellenebene

F: Plan: 200 Mh, variable Plankosten 60.000 €. Ist: 180 Mh. Plankosten der Ist-Beschäftigung?
[x] 54.000 €
[ ] 60.000 €
[ ] 66.667 €
[ ] 48.600 €
E: Beschäftigungsgrad = 180 / 200 = 90 %. 60.000 · 0,9 = 54.000 €.

F: Plankosten der Ist-Beschäftigung 54.000 €, Istkosten 57.750 €, Preise 10 % über Plan. Verbrauchsabweichung?
[x] +1.500 €
[ ] −3.750 €
[ ] −5.250 €
[ ] +3.750 €
E: IM·PP = 57.750 / 1,1 = 52.500. VA = 54.000 − 52.500 = +1.500 € (Minderverbrauch).

F: Plankosten der Ist-Beschäftigung 54.000 €, Istkosten 57.750 €, Preise 10 % über Plan. Preisabweichung?
[x] −5.250 €
[ ] +5.250 €
[ ] −5.775 €
[ ] −3.750 €
E: PA = IM·PP − IM·IP = 52.500 − 57.750 = −5.250 € (ungünstig).

F: Plan: 100 Stück in 200 Mh, variabler Satz 300 € je Mh. Ist: 80 Stück in 180 Mh. Intensitätsabweichung?
[x] −6.000 €
[ ] +6.000 €
[ ] −12.000 €
[ ] −7.200 €
E: Soll-Beschäftigung = 80 · 2 Mh = 160 Mh. (160 − 180) · 300 = −6.000 €.

F: Fixe Plankosten 40.000 €. Geplant 200 Mh, tatsächlich 180 Mh, keine Intensitätsabweichung. Beschäftigungsabweichung?
[x] −4.000 €
[ ] −36.000 €
[ ] +4.000 €
[ ] −6.000 €
E: 10 % Minderbeschäftigung: 40.000 · 0,10 = 4.000 € Leerkosten, mit negativem Vorzeichen.

T: Budgetierung

F: 10.000 Stück zu 25 €, variable Kosten 10 €, Fixkosten 90.000 €, Zinsen 4.000 €, Steuer 25 %. Ergebnis nach Steuern?
[x] 42.000 €
[ ] 56.000 €
[ ] 45.000 €
[ ] 14.000 €
E: DB 150.000 − Fixkosten 90.000 = 60.000. Minus Zinsen = 56.000. Minus 25 % Steuer = 42.000 €.

F: Ergebnis nach Steuern 42.000, Abschreibung 15.000, Vorräte +3.000, Forderungen +4.000, Lieferverbindlichkeiten −2.000, Steuerrückstellung +4.000. Operativer Cashflow?
[x] 52.000 €
[ ] 48.000 €
[ ] 22.000 €
[ ] 66.000 €
E: 42.000 + 15.000 − 3.000 − 4.000 − 2.000 + 4.000 = 52.000 €.

F: Maschinen Anfangsbestand 90.000 €, Abschreibung 15.000 €, Investition 10.000 €. Endbestand in der Planbilanz?
[x] 85.000 €
[ ] 75.000 €
[ ] 100.000 €
[ ] 115.000 €
E: 90.000 − 15.000 + 10.000 = 85.000 €.

F: Kassa Anfang 6.000, operativer Cashflow 52.000, Investition 10.000, Kredittilgung 20.000, Ausschüttung 21.000. Endbestand Kassa?
[x] 7.000 €
[ ] 28.000 €
[ ] 17.000 €
[ ] 27.000 €
E: 6.000 + 52.000 − 10.000 − 20.000 − 21.000 = 7.000 €.

T: Kostenmanagement

F: Target Costing: Zahlungsbereitschaft 240 € inkl. 20 % USt, Vertriebskosten 40 €, Gewinn 30 €. Zielkosten?
[x] 130 €
[ ] 170 €
[ ] 122 €
[ ] 190 €
E: Netto = 240 / 1,2 = 200 €. 200 − 40 − 30 = 130 €.

F: Zielkosten 130 €. Eigenschaften E1 60 %, E2 40 %. Bauteil B1 trägt 50 % zu E1 und 25 % zu E2 bei, Standardkosten 60 €. Nötige Einsparung bei B1?
[x] 8 €
[ ] 0 €
[ ] 70 €
[ ] 15 €
E: Anteil B1 = 0,6·50 % + 0,4·25 % = 40 %. Zielkosten B1 = 52 €. 60 − 52 = 8 €.

F: lmi-Prozess A: 40.000 € bei 8.000 Vorgängen. Weitere lmi-Kosten 20.000 €, lmn-Kosten 15.000 €. Prozesskostensatz A inklusive Umlage?
[x] 6,25 €
[ ] 5,00 €
[ ] 6,88 €
[ ] 6,00 €
E: Umlagesatz = 15.000 / 60.000 = 25 %. Satz A = 40.000 / 8.000 = 5 €, mal 1,25 = 6,25 €.`;
