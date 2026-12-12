# 08 Wetter per Standort

- Beim Öffnen von „Neue Session“ wird der Standort abgefragt (mit Erlaubnis)
- Wetter von Open-Meteo (Temperatur, Wind, Windrichtung, Niederschlag, Wettercode), Ortsname von BigDataCloud; beides ohne Schlüssel
- Startgerät hängt Ort, Koordinaten und Wetter an die Session (`set_session_weather`)
- Anzeige in Session, Sessions-Liste und Statistik „Bedingungen“

**Hinweis:** Gegenwind lässt sich ohne Laufrichtung nicht bestimmen, die Statistik zeigt deshalb „Wind über 20 km/h“. Laufrichtung könnte man später pro Ort speichern.
