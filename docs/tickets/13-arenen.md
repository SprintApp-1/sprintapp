# 13 Arenen, Strecken, Wind und Bodenbedingungen

**Wunsch (Louis, 12.12.):** Statt Standort per GPS wählt man beim Anlegen einer Session eine Arena. Vorinstalliert ist erst nur die Tartanbahn am Niklas-Luhmann-Gymnasium. Auf einer Karte (Satellitenbild) sieht man die Bahn und wählt, wo man läuft und wo man startet. Daraus kennt die App die Laufrichtung und kann den Wind als Rücken- oder Gegenwind ausrechnen. Wetter und Bodenbedingungen gehören zu jeder Session, auch zu nachgetragenen.

## Vorschlag

**Arena und Strecken**
- Arena = Name + Ort auf der Karte (z. B. „NLG Tartanbahn“)
- Strecke = Startpunkt und Ziellinie auf der Karte, mit Distanz (z. B. „100 m Gerade“, „60 m“, „200 m mit Kurve“). Aus Start → Ziel ergibt sich die Laufrichtung
- Einmal einrichten: Strecke anlegen, auf dem Satellitenbild Start und Ziel antippen, Distanz wählen. Danach ist sie für alle in der Gruppe auswählbar
- Die App merkt sich die zuletzt gewählte Arena und Strecke, damit man nicht jedes Mal neu wählen muss

**Session anlegen**
- „Neue Session“: Arena und Strecke wählen statt Distanz (die Distanz kommt von der Strecke). Kein GPS mehr nötig; GPS kann nur die nächste Arena vorschlagen
- Wetter kommt für die Koordinaten der Arena von Open-Meteo, jetzt wie bisher
- Wind: Windstärke und -richtung mit der Laufrichtung verrechnet → „+1,4 m/s Rückenwind“ oder „−0,8 m/s Gegenwind“ (nur der Anteil längs der Bahn zählt, wie im Wettkampf)
- Bodenbedingungen: Auswahl trocken / feucht / nass / Pfützen / Frost, vorgeschlagen aus dem Regen der letzten Stunden, per Tippen änderbar

**Nachgetragene Sessions**
- Arena und Strecke wählen wie oben
- Wetter für Datum und Uhrzeit automatisch aus dem Open-Meteo-Archiv (stündliche Werte, auch Wind), von Hand änderbar
- Bodenbedingungen von Hand

**Statistik**
- Zeiten zeigen Wind und Boden
- Filter: Rückenwind / Gegenwind / ohne Wind (|Wind| ≤ 0,5 m/s), Boden trocken / nass
- „windbereinigte“ Bestzeit wäre möglich, aber nur als Schätzung

## Grenzen
- Der Wind von Open-Meteo ist ein Wettermodell für die Gegend, keine Messung an der Bahn. Bäume rund um die Bahn bremsen den Wind stark. Ein echter Windmesser wäre genauer
- Karte: Satellitenbild über einen freien Kartendienst (z. B. Esri World Imagery mit Leaflet), mit Quellenangabe

## Technik (Skizze)
- Tabellen `arenas` (Gruppe, Name, lat, lon) und `tracks` (Arena, Name, Distanz, Start lat/lon, Ziel lat/lon), RLS wie Sessions
- `sessions` bekommt `track_id`, `wind_along` (m/s), `ground`
- Karte mit Leaflet (npm), Kartenkacheln werden zur Laufzeit geladen
- Migration mit der vorinstallierten Arena NLG Tartanbahn

**Status:** Konzept, wird mit Louis abgestimmt.
