# 15 Windbereinigte Zeit (optional)

**Entscheidung (Louis, 12.12.):** Wind wird grundsätzlich nur angezeigt. Eine windbereinigte Zeit kann man nach einem Lauf optional dazurechnen lassen.

**Ablauf**
- In den Session-Details und im Zeitstrahl: Schalter „windbereinigt anzeigen“
- Neben der gemessenen Zeit steht dann die geschätzte Zeit bei Windstille, z. B. „11,42 (≈ 11,51 ohne Wind)“
- In der Statistik optional „Bestzeiten windbereinigt“ als eigene Ansicht; echte Bestzeiten bleiben die gemessenen
- Die Schätzung wird nicht gespeichert, nur aus Zeit und Wind berechnet

**Formel:** Näherung für Sprints, t₀ ≈ t · (1,03 − 0,03 · (1 − w · t / d)²) mit w = Wind längs der Bahn in m/s, d = Distanz. Für 200 m wirkt der Wind nur auf etwa die Hälfte der Strecke, darum mit halbem Effekt.

**Grenze:** Nur eine Schätzung, und so ungenau wie der Wind aus dem Wettermodell (Ticket 14).

**SQL nötig:** nein.
