# 06 Zielgerät: Video und Zeitmessung

- Rückkamera im Zielgerät-Screen, Ziellinie als Overlay, per Finger verschiebbar (Position wird gespeichert)
- Ab „Set“ werden Bilder mit Aufnahmezeitpunkt (`requestVideoFrameCallback`, `captureTime`) gepuffert, ca. 1,2 s Ringpuffer
- Zieldurchgang per Tippen; zu jedem Tippen werden die Bilder von 0,7 s davor bis 0,4 s danach als JPEG gesichert
- „Prüfen“: Bild für Bild vor und zurück, Zeit des gewählten Bilds übernehmen (auch nach „Lauf beenden“)
- Zielerkennung steckt hinter der Schnittstelle `FinishDetector` (`app/src/lib/finish.ts`): bekommt Startzeit, Linienposition und jedes Bild, meldet Zielzeitpunkte. `TapDetector` ist die erste Umsetzung, die Automatik aus Ticket 09 wird eine zweite.
- Ohne Kamera(erlaubnis) funktioniert das Tippen weiter, nur ohne Prüfen

**Für Ticket 09 offen:** ganze Videos der Läufe speichern (Supabase Storage oder Download), um die Automatik an echten Läufen zu testen.
