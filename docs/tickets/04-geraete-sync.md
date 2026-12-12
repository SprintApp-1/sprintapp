# 04 Geräte-Sync Start/Ziel

**Ziel:** Zwei Handys koppeln und eine gemeinsame Zeitbasis herstellen.

- Startgerät erzeugt Session + Sync-Code (wie im Mockup), Zielgerät tritt per Code bei
- Kanal über Supabase Realtime (Broadcast/Presence)
- Uhrenabgleich: mehrere Ping-Pong-Runden, Offset aus der Runde mit kürzester Laufzeit (NTP-Prinzip); Ziel < 30 ms Abweichung, Qualität anzeigen
- Kommando-Button bleibt gesperrt, bis Zielgerät verbunden und synchronisiert ist
- Verbindungsabbruch erkennen und anzeigen

**Fertig, wenn:** Beide Geräte zeigen „verbunden“, gemessener Offset ist stabil.
