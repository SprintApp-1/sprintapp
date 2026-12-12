# 19 Schuhwerk (optional)

**Wunsch (Louis, 12.12.):** Man kann optional angeben, in welchen Schuhen man gelaufen ist: Laufschuhe, Sportschuhe oder Spikes. Wer will, speichert dazu seine Modelle.

**Meine Schuhe (Gruppe → eigenes Profil)**
- Liste der eigenen Schuhe: Art (Laufschuhe / Sportschuhe / Spikes) und optional Modell, z. B. „Spikes · Nike Zoom Rival“
- Hinzufügen, umbenennen, als „ausgemustert“ markieren (bleibt in alten Zeiten sichtbar, wird aber nicht mehr vorgeschlagen)
- Ohne gespeicherte Modelle geht es trotzdem: dann wählt man nur die Art

**Beim Lauf**
- Wo eine Zeit einer Person zugewiesen wird (Zeitstrahl, Zeiten bearbeiten, Nachtragen), gibt es unter der Person einen kleinen Schuh-Knopf
- Vorausgewählt sind die Schuhe, die diese Person zuletzt hatte; Tippen öffnet die Auswahl: ihre gespeicherten Modelle, die drei Arten ohne Modell, oder „keine Angabe“
- Jeder kann für jede Person die Art wählen; Modelle sieht man von allen in der Gruppe

**Anzeige und Statistik**
- Session-Details und Tabelle „Alle Zeiten“: kleines Schuh-Symbol mit Art, Modell beim Antippen
- Filter in „Alle Zeiten“: Schuhe Alle / Laufschuhe / Sportschuhe / Spikes
- Bestzeiten bleiben über alle Schuhe; optional Bestzeit je Schuh in den Session-Details der Person

**Technik**
- Tabelle `shoes` (Besitzer, Art, Modell, ausgemustert), sichtbar für Mitglieder gemeinsamer Gruppen, ändern nur der Besitzer
- `runs` bekommt `shoe_kind` (`running` / `sport` / `spikes` / leer) und optional `shoe_id`
- `save_runs`, `update_run`, `add_run`, `add_past_session` nehmen die Schuhe mit; die Art wird auch ohne Modell gespeichert

**SQL nötig:** ja, eine Migration.

**Status:** erledigt. Umgesetzt: „Meine Schuhe“ in der Gruppenansicht (hinzufügen, ausmustern), Schuh-Auswahl im Zeitstrahl, beim Bearbeiten und beim Nachtragen (mit Vorschlag der zuletzt benutzten Schuhe), Schuh-Symbol in Details und Tabelle, Filter „Schuhe“ in „Alle Zeiten“. SQL: `0007_shoes.sql`.
