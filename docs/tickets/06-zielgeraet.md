# 06 Zielgerät: Video und Zeitmessung

- Kamera (Rückkamera) als Vollbild, Ziellinie als Overlay
- Aufnahme startet mit dem Startsignal, Frames mit Zeitstempel puffern
- Jetzt umsetzen: Tippen beim Zieldurchgang + Nachjustieren Frame für Frame im Video
- Vorbereiten für automatische Erkennung (wird direkt nach der fertigen App umgesetzt):
  - Zielerkennung hinter einer Schnittstelle `FinishDetector` (Eingabe: Frames mit Zeitstempel, Ausgabe: Zielzeitpunkt), Tippen ist die erste Implementierung
  - Frames mit exakten Zeitstempeln puffern (`requestVideoFrameCallback`), Position der Ziellinie speichern
  - Videos der Läufe behalten, damit die Automatik später an echten Daten getestet werden kann
- Zeit = Zielzeitpunkt − Startzeitpunkt, Speicherung als Lauf in der Session

**Entschieden (12.12.):** Erst Tippen, automatische Erkennung vorbereiten.

**Fertig, wenn:** Ein Lauf ergibt eine Zeit, die sich am Video nachprüfen lässt.
