# 27 Speichern klappt immer genau einmal

**Bereich:** Integrität, Verfügbarkeit · **Priorität:** hoch

**Befund (Prüfung 22.12.)**
- Bricht das Netz beim Speichern ab, kann der Server die Zeiten schon haben, während die App einen Fehler zeigt. Tippt man nochmal, stehen sie doppelt in der Datenbank: `save_runs` erkennt eine Wiederholung nicht (mit lokaler Datenbank nachgestellt). `save_relay` ist genauso gebaut. Offline-Sessions sind schon geschützt (`offline_batch`).
- In einer online gestarteten Session gibt es bei Netzausfall nur die Meldung „TypeError: Failed to fetch“. Die Warteschlange greift nur bei offline gestarteten Sessions.
- Lehnt der Server ein wartendes Paket ab (z. B. weil eine Person nicht mehr in der Gruppe ist), bleibt es für immer mit „Server lehnt ab“ liegen. Man kann es weder ändern noch löschen.

**Umsetzung**
- Jedes Speichern bekommt eine Kennung vom Handy. `save_runs` und `save_relay` nehmen sie an und speichern dasselbe Paket nur einmal. Eindeutigkeit in der Datenbank absichern, nicht nur im Code.
- Klappt das Speichern wegen des Netzes nicht, geht das Paket in die vorhandene Warteschlange: „Gespeichert, wird hochgeladen, sobald du Netz hast“.
- Abgelehnte Pakete in „Sessions“ antippen: Person ändern, erneut versuchen oder nach Rückfrage löschen.
- `navigator.storage.persist()` anfragen, damit der Browser wartende Zeiten seltener wegräumt.
- Beim Abmelden warnen, wenn noch etwas wartet.

**Akzeptanzkriterien**
- Antwort des Servers geht verloren, zweimal speichern: jede Zeit steht genau einmal in der Datenbank.
- Netz weg beim Speichern einer Online-Session: Zeit wartet und lädt später hoch.
- Ein abgelehntes Paket lässt sich mit anderer Person hochladen.

**SQL nötig:** ja, eine Migration. **Status:** erledigt (22.12.2026), SQL `0012_rights_save_once.sql`.
