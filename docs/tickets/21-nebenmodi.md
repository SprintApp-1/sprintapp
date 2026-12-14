# 21 Nebenmodi: Start üben, lange Strecken, Staffel

**Wunsch (Louis, 13.12.):** Neben den Hauptdistanzen 60, 100 und 200 m drei Nebenmodi für Sessions: Start üben (z. B. 30 m), lange Strecken (300 und 400 m) und eine 4 × 100 m Staffel.

**Was es schon gibt**
- Sprintformen sind eine freie Liste von Distanzen auf dem Gerät (`lib/forms.ts`), 30, 300 oder 400 m kann man heute schon anlegen. Eine Session hat genau eine Distanz, ein Lauf ist Person + Zeit.
- Bestzeiten (Gruppe zum Wischen, Statistik, Tabelle „Alle Zeiten“, Ticket 18) sind schon nach Distanz getrennt; weitere Distanzen erscheinen hinter 60/100/200.
- Wind längs der Bahn rechnet der Server für jede Session mit Strecke (`wind_along`, Ticket 14), die windbereinigte Zeit (Ticket 15) gilt für jede Distanz. Ab 150 m wird mit halbem Effekt gerechnet.
- Strecken (Ticket 13) gehen von Start nach Ziel, optional mit Kurvenausgang. Eine ganze Runde (Start = Ziel) kennt die Abstandsprüfung nicht.
- Es gibt keine Art der Session (normal, Start, Staffel) und keine Teilzeiten.

**Umsetzung**

*Neue Session:* Unter den Sprintformen ein Auswahlfeld „Modus“: Sprint (Standard), Start üben, Staffel. 300 und 400 m sind normale Sprintformen und werden als lange Strecke erkannt.

*1. Start üben*
- Session mit `kind = 'start'`, Standard 30 m, frei wählbar bis 60 m
- Einzelstarts: Startgerät wie gewohnt, Zielgerät erwartet pro Lauf nur eine Person
- Bestzeiten getrennt: eigene Seite „Start 30 m“ in der Gruppe hinter den Hauptdistanzen, in Statistik und Tabelle als eigene Länge „Start 30 m“. Eine normale 30-m-Session zählt nicht dazu und umgekehrt
- Wind wird angezeigt wie sonst

*2. Lange Strecken 300 und 400 m*
- Ab 300 m kein Wind längs der Bahn: `wind_along` bleibt leer (Server und App), Schalter „windbereinigt“ ist ausgeblendet, Windfilter in der Statistik lässt diese Sessions weg. Wind und Wetter allgemein werden weiter gespeichert
- In Bestzeiten-Seiten, Statistik und Tabelle je eine eigene Länge 300 m und 400 m
- Strecke 400 m in der Arena: „Ganze Runde“, Start = Ziel, keine Laufrichtung, keine Abstandsprüfung. 300 m: Start antippen, Ziel ist das gemeinsame Ziel

*3. Staffel 4 × 100 m*
- Session mit `kind = 'relay'`, Distanz 400 m. Vor dem Start vier Personen in Reihenfolge wählen (Läufer 1 bis 4)
- Zielgerät misst wie gewohnt die Gesamtzeit
- Teilzeiten: Das Startgerät wird nach dem Schuss zum „Wechselgerät“. Die Person steht im Innenraum und tippt bei jedem Stabwechsel (drei Tipper), gleiche Uhr wie Start und Ziel (Ticket 04). Teilzeiten: Läufer 1 = Wechsel 1, Läufer 2 = Wechsel 2 − Wechsel 1, Läufer 3 = Wechsel 3 − Wechsel 2, Läufer 4 = Gesamtzeit − Wechsel 3
- Allein-Modus (ein Handy): nur Gesamtzeit, Teilzeiten optional von Hand
- Nach dem Lauf: Teilzeiten und Zuordnung prüfen und verschieben wie im Zeitstrahl (Ticket 12)
- Anzeige: neue Staffel-Ansicht in Statistik und Gruppe mit Besetzung, Gesamtzeit und vier Teilzeiten, beste Staffel oben

**Technik**
- `sessions.kind text not null default 'sprint' check (kind in ('sprint', 'start', 'relay'))`
- Neue Tabelle `relay_legs` (session, leg 1–4, user, split_time, erfasst von); RLS wie `runs`. Die Gesamtzeit steht als ein Lauf in `runs` mit `user_id = null` oder in `sessions.relay_time` (bei der Umsetzung entscheiden)
- `wind_along()` gibt bei `distance >= 300` null zurück; `stillAirTime` ebenso
- Bestzeiten gruppieren nach (kind, distance) statt nur distance; Staffel nicht in den Einzel-Bestzeiten
- Strecke: `tracks.loop boolean` für ganze Runden, Abstandsprüfung dann aus
- Offline-Warteschlange (Ticket 16) muss `kind` mitschicken

**Offene Fragen**
1. Staffel-Wechsel: Wird beim Stabwechsel getippt (echte Übergabe im Wechselraum) oder an der 100-m-Marke? Empfehlung: Übergabe, weil man nur die sieht. Teilzeiten sind dann nicht genau 100 m.
2. Zielgerät-Setup bei vier Läufern: Reicht das Tippen von Hand auf dem Wechselgerät, oder sollen später drei weitere Handys an den Wechseln filmen? Empfehlung: erst Tippen, Kameras an den Wechseln nur wenn gewünscht.
3. Zählen Staffel-Teilzeiten in die Einzel-Bestzeiten 100 m? Empfehlung: nein. Läufer 2 bis 4 starten fliegend und laufen nicht genau 100 m, die Zeiten wären nicht vergleichbar. Eigene Staffel-Bestenliste.
4. Start üben: Nur 30 m oder eine Auswahl (10, 20, 30 m)? Empfehlung: frei wählbar bis 60 m, je Distanz eigene Bestzeit.
5. Sollen Start-Übungen in „Sprints pro Tag“ mitzählen? Empfehlung: ja, aber in der Statistik getrennt filterbar.
6. Staffel mit weniger als vier Leuten oder 4 × 200 m? Empfehlung: erst nur 4 × 100 m mit vier Personen.

**Empfehlung:** In dieser Reihenfolge umsetzen: lange Strecken (klein, fast nur Wind aus), dann Start üben (nur `kind` und getrennte Bestzeiten), dann Staffel (eigene Tabelle und Wechselgerät). Alles in einer PR.

**Akzeptanzkriterien**
- Eine 30-m-Session im Modus „Start üben“ erscheint in Gruppe, Statistik und Tabelle als „Start 30 m“, getrennt von einer normalen 30-m-Session
- Eine 400-m-Session hat keinen Wind längs der Bahn und keinen Schalter „windbereinigt“; 300 m und 400 m haben eigene Bestzeiten-Seiten
- In der Arena lässt sich eine 400-m-Runde mit Start = Ziel ohne Warnung anlegen
- Eine Staffel-Session speichert vier Personen in Reihenfolge, drei Wechsel-Tipper und die Gesamtzeit; die vier Teilzeiten ergeben zusammen die Gesamtzeit
- Teilzeiten und Zuordnung lassen sich nachträglich ändern (Rechte wie Ticket 12)
- Staffelzeiten stehen nicht in den Einzel-Bestzeiten
- Offline (Allein) gespeicherte Start-Übungen kommen mit dem richtigen Modus an
- Tests: Unit-Tests für Teilzeiten und Wind ab 300 m, SQL lokal mit Postgres, Headless-Browser mit gemockten Daten ohne Konsolenfehler

**SQL nötig:** ja, eine Migration. **Status:** erledigt (14.12.).

**Entschieden bei der Umsetzung (Empfehlungen aus den offenen Fragen):** 1. Getippt wird bei der Stabübergabe. 2. Erst nur Tippen auf dem Wechselgerät. 3. Staffel-Teilzeiten zählen nicht in die Einzel-Bestzeiten. 4. Start üben 10 bis 60 m, je Distanz eigene Bestzeit. 5. Start-Übungen zählen bei „Sprints pro Tag“ mit. 6. Nur 4 × 100 m mit vier Personen. Die vier Läufer wählt man am Zielgerät (nach dem Lauf), die Gesamtzeit steht in der Tabelle `relays`. Staffel geht nicht offline.
