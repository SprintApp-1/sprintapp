# 14 Session mit Arena, Wetter, Wind und Boden

**Entscheidungen (Louis, 12.12.):** Wetter mit Grad ist wichtig. Wind wird über die Laufrichtung der Strecke verrechnet und nur angezeigt. Bodenbedingungen sind optional. Gilt auch für nachgetragene Sessions.

**Neue Session**
- Arena und Strecke wählen statt Distanz; die Distanz kommt von der Strecke. Die letzte Wahl ist vorausgewählt
- Ohne passende Strecke geht es weiter wie bisher mit Distanz und GPS (z. B. auswärts)
- Wetter für die Koordinaten der Arena: Temperatur in Grad, Regen, Wind (Open-Meteo, aktuell)
- Wind längs der Bahn: Windanteil in Laufrichtung, „+1,2 m/s Rückenwind“ oder „−0,8 m/s Gegenwind“
- Boden (optional): trocken / feucht / nass / Frost; Vorschlag aus dem Regen der letzten Stunden

**Nachgetragene Session**
- Arena und Strecke wählen wie oben
- Wetter für Datum und Uhrzeit automatisch aus dem Open-Meteo-Archiv (stündlich: Grad, Regen, Wind), von Hand änderbar
- Boden optional von Hand

**Anzeige**
- Session-Liste und Details: Grad, Wind längs der Bahn, Boden
- Statistik: Filter Rückenwind / Gegenwind / ohne Wind (±0,5 m/s) und Boden trocken / nass

**Grenze:** Der Wind kommt aus einem Wettermodell für die Gegend, nicht von einem Messgerät an der Bahn. Bäume um die Bahn bremsen ihn; die Werte sind Richtwerte.

**Technik:** `sessions` bekommt `track_id`, `wind_along` (m/s), `ground`; `set_session_weather` wird erweitert. Wind längs der Bahn = −Windstärke · cos(Windrichtung − Laufrichtung) (Windrichtung = woher der Wind kommt).

**SQL nötig:** ja, eine Migration.
