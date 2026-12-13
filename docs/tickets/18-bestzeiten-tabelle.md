# 18 Bestzeiten zum Wischen, Tabelle aller Zeiten

**Wunsch (Louis, 12.12.)**
- Gruppe: Im Feld „Mitglieder“ kann man wischen. Jede Seite zeigt die Bestzeit jeder Person für eine Distanz: 60 m, 100 m, 200 m
- Statistik: zusätzlicher Bereich „Alle Zeiten“ zum Ein- und Ausklappen, mit einer Tabelle aller Zeiten

**Umsetzung Gruppe**
- Seiten 60 m, 100 m, 200 m, dahinter weitere Distanzen, die die Gruppe gelaufen ist
- Startet auf 100 m; je Seite sortiert, Schnellste oben, ohne Zeit steht „–“
- Unter dem Feld kleine Knöpfe 60 m / 100 m / 200 m: zeigen die aktuelle Seite und springen per Tippen hin

**Umsetzung Statistik**
- „Alle Zeiten · Anzahl“ unten in der Statistik, standardmäßig zugeklappt
- Tabelle: Datum, Person, Länge, Zeit
- Sortierung: Neueste zuerst (Standard), Schnellste zuerst, Langsamste zuerst
- Filter Lauflänge: Alle (Standard) oder eine Distanz
- Filter Personen: alle aus der Gruppe an (Standard), per Tippen einzeln aus- und einschalten
- Nachgetragene Zeiten stehen mit dem Datum der Session

**Test:** Headless-Browser mit gemockten Daten: Wischen und Tippen wechseln die Seite, Tabelle sortiert und filtert richtig, keine Konsolenfehler.

**SQL nötig:** nein. **Status:** erledigt.
