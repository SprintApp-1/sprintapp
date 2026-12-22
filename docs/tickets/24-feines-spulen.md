# 24 Zeiten genauer verschieben (feines Spulen)

**Befund aus dem Test (Louis, 14.12.)**
- Das Spulen im Zeitstrahl ist sehr ungenau. Beim Verschieben einer Zeit soll man viel feiner einstellen können.

## Stand Code (14.12.)
- Automatisch erkannt wird nur der erste Zieleinlauf (`strip.ts`, `FirstCrossingDetector`); er erscheint als Marker „automatisch“.
- Weitere Zeiten setzt man selbst: zum Bild spulen, „+ Zeit hier“. Pro Zeit gibt es „Hierhin“ (setzt sie auf das angezeigte Bild), „Anzeigen“ und „Entfernen“.
- Spulen geht über **einen** Regler über den ganzen Lauf und die Knöpfe ◀ ▶ (ein Bild pro Tipp).

## Ursachen der Ungenauigkeit
- Der Regler deckt alle Bilder ab (bis 2400). Auf ca. 330 px Handybreite springt ein Pixel Fingerbewegung bei 30 Bildern/s und 15 s Lauf schon 1–2 Bilder, bei 60 Bildern/s 3 und mehr. Genau treffen geht nur mit vielen Tipps auf ◀ ▶.
- ◀ ▶ lassen sich nicht gedrückt halten, es gibt keine Zeitlupe.
- Eine Zeit verschiebt man nur indirekt: spulen, dann „Hierhin“. Man sieht nicht, um wie viel sie sich ändert.
- Die Bilder im Zeitstrahl sind nur 320 px breit (`FRAME_WIDTH`) und mit geringer Qualität. Arm, Fuß und Brust an der Linie sind schwer zu unterscheiden.

## Umsetzung
**Feinregler**
- Unter dem groben Regler ein zweiter Regler „fein“: ±1 s um das aktuelle Bild (bei 30 Bildern/s 60 Bilder auf voller Breite, also ca. 5 px pro Bild). Lässt man ihn los, zentriert er sich neu.
- Ticks der Zeiten auch auf dem Feinregler.

**Bild für Bild und Zeitlupe**
- ◀ ▶ gedrückt halten: läuft in Zeitlupe weiter (ca. 8 Bilder/s), kurz tippen bleibt ein Bild.
- Wischen auf dem Bild nach links/rechts: Bild für Bild, wie ein Drehrad.
- Knopf „Zeitlupe“ (▶ ¼ Tempo) zum Abspielen um die Linie herum.

**Zeit direkt verschieben**
- Antippen einer Zeit wählt sie aus und springt zu ihrem Bild. Solange sie ausgewählt ist, wandert sie beim Spulen mit (kein extra „Hierhin“ mehr nötig), mit Knopf „Fertig“.
- An der ausgewählten Zeit Knöpfe −1 Bild / +1 Bild und die Änderung als Anzeige, z. B. „12,47 s (−0,03)“.
- Hundertstel immer sichtbar, dazu die Bildnummer.

**Schärfere Bilder an der Linie**
- Zeitstrahl-Bilder größer speichern, aber nur einen Ausschnitt um die Ziellinie (z. B. 480 px breit in voller Auflösung), damit der Speicher reicht. Das ganze Bild bleibt klein als Überblick.
- Zoom: Doppeltipp oder zwei Finger auf dem Bild vergrößert die Stelle an der Linie.

## Grenzen
- Genauer als ein Bild geht nicht: bei 30 Bildern/s liegen zwischen zwei Bildern 0,033 s, bei 60 Bildern/s 0,017 s. Die App zeigt den Abstand an, damit klar ist, wie genau die Zeit ist.
- Mehr Speicher für schärfere Bilder: bei sehr langen Läufen (Nebenmodi, Ticket 21) bleibt die Grenze von 2400 Bildern.

**SQL nötig:** nein.

## Umgesetzt (22.12.)
- `app/src/lib/scrub.ts` (mit Test `scrub.test.ts`): Bilder pro Sekunde, Fenster des Feinreglers, Anzeige der Änderung, Lupen-Ausschnitt um die Linie.
- `app/src/lib/camera.ts` / `recorder.ts`: während des Laufs zusätzlich ein Ausschnitt um die Ziellinie in voller Auflösung (lange Seite höchstens 640 px).
- `app/src/views/goal.ts`: Feinregler (±1 s), ◀ ▶ halten = Zeitlupe (8 Bilder/s), „▶ ¼“ spielt in Viertel-Tempo ab, Wischen auf dem Bild (12 px = 1 Bild, nach rechts = später), Lupe per 🔍 oder Doppeltipp.
- „Verschieben“ an jeder Zeit (und an der Staffel-Gesamtzeit) ersetzt „Hierhin“ und „Anzeigen“: die Zeit wandert beim Spulen mit, oben steht die Änderung, z. B. „(−0,03)“, mit „Fertig“ oder „Abbrechen“. −1/+1 Bild sind die Knöpfe ◀ ▶.
- Getestet im Headless-Browser mit Testkamera. Auf echten Handys noch nicht.

**Status:** erledigt (22.12.).
