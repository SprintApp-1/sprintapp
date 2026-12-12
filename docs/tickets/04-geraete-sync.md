# 04 Geräte-Sync Start/Ziel

**Ziel:** Zwei Handys koppeln und eine gemeinsame Zeitbasis herstellen.

- Startgerät legt eine Session an (`create_session`) und bekommt einen 4-stelligen Sync-Code; Zielgerät gibt ihn ein (`find_session`, nur in eigenen Gruppen)
- Kanal über Supabase Realtime (Broadcast + Presence), Kanalname aus der Session-ID
- Uhrenabgleich am Zielgerät: 10 Ping-Pong-Runden, Median der schnellsten 30 %, Fehlerschranke = halbe Laufzeit; alle 20 s nachmessen. Logik in `app/src/lib/clock.ts`, Test mit `npm test`
- Kommando-Button bleibt gesperrt, bis Zielgerät verbunden und abgeglichen ist; Chip zeigt die Genauigkeit (±ms)
- Startgerät sendet On your marks, Set, Abbruch und den Schuss (Zeitpunkt inkl. Audio-Latenz) in seiner Uhr; Zielgerät rechnet in die eigene Uhr um
- Verbindungsabbruch wird erkannt, der Start wird wieder gesperrt
- Zum Testen ohne Server: `?local` in der Adresse koppelt zwei Browser-Tabs (`?local=60` mit bis zu 60 ms künstlicher Verzögerung)

Vorgezogen aus 06: Zielgerät erfasst Zieldurchgänge per Tippen, mehrere Läufer pro Lauf, Zeiten gehen in „Zeiten zuweisen“.

SQL: `supabase/migrations/0003_sessions.sql`

**Fertig, wenn:** Beide Geräte zeigen „verbunden“, der Schuss startet die Uhr am Zielgerät.
