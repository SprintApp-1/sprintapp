# 22 Lauter Startschuss, hörbare Kommandos, drehbare Ziellinie

**Befund aus dem Test (Louis, 13.12.)**
- Der Startschuss ist viel zu leise.
- „On your marks“ und „Set“ hört man gar nicht, oder sie sind so leise, dass man sie nicht versteht.
- Die Ziellinie im Kamerabild lässt sich nur senkrecht nach links und rechts schieben. Sie soll sich auch waagerecht und schräg stellen lassen, also frei drehbar sein.

## Ursachen (Stand Code)
- Die Kommandos kommen heute aus der Sprachausgabe des Browsers (`speechSynthesis`, en-GB). Ist auf dem Handy keine englische Stimme installiert, bleibt es oft stumm, oder eine leise Systemstimme spricht. Die Lautstärke lässt sich dabei nicht steuern.
- Schuss und Pieptöne laufen über Web Audio mit eher vorsichtiger Lautstärke und Filtern. Beim iPhone schaltet der Stummschalter Web Audio komplett stumm.
- Die Ziellinie speichert nur eine x-Position (`lineX`), und die Erkennung prüft senkrechte Spalten an dieser Stelle.

## Umsetzung

**Ton**
- Feste englische Ansagen als Audiodateien in der App, „On your marks“ und „Set“, mit klarer Wettkampfstimme. Sie werden mit der App geladen und funktionieren auch offline. Die Browser-Stimme bleibt nur als Rückfall.
- Ein lauter, aufgenommener Pistolenschuss statt des erzeugten Rauschens, auf volle Lautstärke normalisiert, über einen Kompressor ohne Übersteuern.
- Alles läuft über einen gemeinsamen Audio-Weg mit voller Lautstärke. Das Startzeit-Timing (Lautsprecher-Latenz) bleibt wie bisher.
- iPhone: Wiedergabe als Medien-Ton (`navigator.audioSession.type = 'playback'`, wo vorhanden), damit der Stummschalter nicht stört. Ein Hinweis erscheint, wenn die Medienlautstärke niedrig ist bzw. falls der Ton gesperrt ist.
- Neuer Knopf „Ton testen“ am Startgerät und im Modus „Allein“: spielt Kommandos und Schuss einmal ab, damit man die Lautstärke vorher prüfen kann.
- Optional: eigene Stimme aufnehmen („On your marks“ und „Set“ einmal einsprechen), gespeichert nur auf dem Handy.

**Ziellinie**
- Die Linie hat zwei Griffe an den Enden. Man zieht die Linie als Ganzes oder dreht und verlängert sie über die Griffe, in jedem Winkel, auch waagerecht.
- Ein Knopf „Senkrecht / Waagerecht“ stellt schnell einen geraden Winkel ein. Die Lage wird wie bisher auf dem Handy gespeichert.
- Die Erkennung prüft einen schmalen Streifen entlang der gedrehten Linie statt fester Spalten. Der Streifen-Detektor bleibt gleich, nur die Pixel werden entlang der Linie gesammelt.
- Der Zeitstrahl zeigt die Linie im selben Winkel.

**Test**
- Erkennung mit Test-Videos bei 0°, 45° und 90°, plus Unit-Test für das Sammeln der Pixel entlang der Linie
- Ton: Lautstärke-Pegel der Dateien prüfen, Ablauf mit „Ton testen“ im Browser; echte Prüfung nur auf iPhone und Android draußen

**SQL nötig:** nein. **Status:** erledigt (14.12.). Stimme: englische Ansagen als Audiodateien (erzeugt mit dem freien Sprachmodell Kokoro, Stimme „George“, britisch), Schuss als WAV, beides auf volle Lautstärke normalisiert. Echte Prüfung draußen auf iPhone und Android steht noch aus.
