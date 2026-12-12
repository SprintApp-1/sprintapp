# 09 Automatische Zielerkennung und Video-Zeitstrahl

Besprochen mit Louis am 12.12.2026. Meist laufen mehrere nebeneinander, iPhones und Android.

- Automatisch erkannt wird nur der **erste Zieleinlauf**: Streifen um die Ziellinie, ab Schuss, mit Mindestzeit aus der Distanz gegen Fehlauslöser
- Die App nimmt den Lauf als **Video** auf (ab kurz vor dem ersten Einlauf bzw. ab Schuss, falls nichts erkannt wird) bis „Stopp“
- **Zeitstrahl** über dem Video: Marker für jeden Zieleinlauf setzen, Bild für Bild verschieben, Person zuweisen (ersetzt Tippen und „Zeiten zuweisen“)
- Video ist **optional speicherbar aufs Handy** (Fotos/Downloads), sonst verfällt es nach dem Lauf. Kein Upload.
- Grenzen: Auslösung eher an Arm/Fuß als an der Brust, deshalb verschiebbar; iPhone meist 30 Bilder/s, viele Android 60; Handy braucht festen Stand

## Umsetzung
- `app/src/lib/strip.ts`: Erkennung im Streifen um die Linie (Hintergrund wird nachgeführt, Schwelle 18 % Fläche, 2 Bilder Bestätigung, Mindestzeit Distanz / 12 m/s), Test `strip.test.ts`
- `app/src/lib/finish.ts`: `FirstCrossingDetector` (Schnittstelle `FinishDetector`)
- `app/src/lib/recorder.ts`: Bilder als JPEG mit Zeitstempel für den Zeitstrahl, parallel Video per `MediaRecorder`; Speichern übers Teilen-Menü (iPhone: „Video sichern“) oder als Download
- `app/src/views/goal.ts`: Ablauf Schuss → Aufnahme → Stopp → Zeitstrahl mit Markern, Personen, Speichern
