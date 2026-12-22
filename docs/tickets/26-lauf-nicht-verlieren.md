# 26 Ein gemessener Lauf geht nie verloren

**Bereich:** Integrität, Verfügbarkeit · **Priorität:** hoch

**Befund (Prüfung 22.12.)**
Nach „Stopp“ liegen Bilder, Zeiten und zugewiesene Personen nur im Arbeitsspeicher des Zielgeräts, bis jemand speichert. Sie sind ohne Rückfrage weg, wenn
- das Startgerät den nächsten Schuss auslöst (`goal.ts`, `onMsg` → `startRun` → `reset`), im Test nachgestellt,
- die Seite neu lädt, im Test nachgestellt,
- man unten auf einen Tab tippt (die Ansicht räumt beim Verlassen alles ab),
- eine neue Version der App erscheint: `registerType: 'autoUpdate'` lädt die Seite dann von selbst neu, auch mitten im Lauf.

**Umsetzung**
- Startzeit, Zeiten, Personen und Schuhe nach jeder Änderung als Entwurf auf dem Handy ablegen (IndexedDB, wie die Warteschlange aus Ticket 16). Beim nächsten Öffnen: „Ungespeicherter Lauf von 17:42 · Weiter / Verwerfen“.
- Bilder und Video nicht dauerhaft ablegen (zu groß). Nach einem Neuladen sind die Zeiten da, der Zeitstrahl nicht; das steht dann dabei.
- Kommt ein neuer Schuss, während noch Zeiten offen sind: neuen Lauf starten, den alten als Entwurf behalten. „2 Läufe noch zuweisen“ führt dorthin.
- Tab-Wechsel und „Zielgerät verlassen“ während Lauf oder Zuweisung: Rückfrage.
- App-Update nur anwenden, wenn kein Lauf und kein Entwurf offen ist. Sonst Hinweis „Neue Version, nach dem Speichern laden“.

**Akzeptanzkriterien**
- Zwei Schüsse hintereinander ohne Speichern: beide Läufe lassen sich danach zuweisen und speichern.
- Neuladen während der Zuweisung: Zeiten und Personen sind noch da.
- Neue App-Version während eines Laufs: kein automatisches Neuladen.

**Hängt zusammen mit:** Ticket 24 ändert dieselbe Datei (`goal.ts`), deshalb erst danach umsetzen.

**SQL nötig:** nein. **Status:** erledigt (22.12.2026). Test auf echten Handys offen.
