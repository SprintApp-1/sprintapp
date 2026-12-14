# 20 Kartenausschnitt der Arena passt auf die Bahn

**Problem (Louis, 13.12.):** Die vorinstallierte Arena „NLG Tartanbahn“ liegt auf der Schuladresse (Ravensberger Straße 11, 51.96278 / 8.65988), nicht auf der Bahn. Beim Öffnen (z. B. „Drei Strecken“) ist die Bahn nur links oben am Rand zu sehen, in der Mitte steht das Schulgebäude. Man muss erst verschieben, bevor man Ziel und Starts antippen kann.

**Option A: Standardpunkt korrigieren**
- Mittelpunkt und Zoom der Arena „NLG Tartanbahn“ anhand der Satellitenansicht (Esri) so setzen, dass die ganze Bahn mit Kurven mittig im Kartenausschnitt liegt
- Zoom so wählen, dass auf dem Handy die 100-m-Gerade und die 200-m-Kurve ganz sichtbar sind (vermutlich 17 oder 18)
- Nur eine kleine Migration (`update arenas set lat, lon, zoom … where name = 'NLG Tartanbahn'`), kein neuer Code

**Option B: Ausschnitt selbst wählen und speichern**
- In der Arena-Ansicht ein Knopf „Ausschnitt speichern“: Karte verschieben und zoomen, dann speichern
- Gespeichert werden Mittelpunkt und Zoom; beim nächsten Öffnen der Arena (Übersicht, Strecke anlegen, Drei Strecken) startet die Karte genau dort
- Ändern dürfen Gruppen-Admins (die vorinstallierte Arena gehört niemandem); später auch, wer eine eigene Arena angelegt hat
- Der Ausschnitt gilt pro Gruppe, damit keine Gruppe der anderen die Karte verstellt
- „Zurücksetzen“ stellt den Standard der Arena wieder her

**Empfehlung:** beides. A behebt das Problem sofort für alle, B hilft bei künftigen Arenen und wenn jemand die Bahn lieber anders im Bild hat.

**Akzeptanzkriterien**
- Beim Öffnen der NLG Tartanbahn ohne gespeicherte Strecken liegt die Bahn vollständig und mittig im Kartenausschnitt (Handy hochkant)
- Ein Gruppen-Admin kann den Ausschnitt verschieben, zoomen und speichern; nach Neuladen startet die Karte dort, auch bei anderen Mitgliedern der Gruppe
- Normale Mitglieder sehen den Knopf nicht (oder er ist gesperrt) und können den gespeicherten Ausschnitt nicht über die Datenbank ändern (RLS)
- „Zurücksetzen“ löscht den gespeicherten Ausschnitt der Gruppe, danach gilt wieder Option A
- Hat die Gruppe schon Strecken, zeigt die Karte weiterhin alle Strecken (wie bisher `fitBounds`); der gespeicherte Ausschnitt gilt, wenn noch keine Strecken da sind oder beim Anlegen neuer Strecken

**Technik**
- A: Migration ändert `lat`, `lon`, `zoom` der Arena „NLG Tartanbahn“
- B: Tabelle `arena_views` (Gruppe, Arena, lat, lon, zoom, geändert von, geändert am), eindeutig pro Gruppe und Arena; lesen alle Mitglieder der Gruppe, schreiben über RPCs `set_arena_view` und `reset_arena_view` nur Gruppen-Admins
- `arena.ts`: beim Öffnen erst `arena_views` der Gruppe, sonst Standard der Arena

**SQL nötig:** ja, eine Migration (A und B zusammen).

**Status:** erledigt (14.12.). A und B umgesetzt. Die neue Mitte (51,96300 / 8,65768) ist aus Louis' Screenshot geschätzt; passt sie nicht ganz, speichert ein Gruppen-Admin den Ausschnitt mit „Ausschnitt speichern“.
