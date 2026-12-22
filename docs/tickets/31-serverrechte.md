# 31 Rechte und Prüfungen auf dem Server nachschärfen

**Bereich:** Vertraulichkeit, Integrität · **Priorität:** hoch (klein, zuerst machen)

**Ergebnis der Prüfung (22.12.)**
Alle Migrationen 0001 bis 0011 lokal ausgeführt und mit verschiedenen Nutzern getestet. Der Kern hält: Auf allen Tabellen ist Row Level Security an. Wer kein Profil hat, sieht nichts. Wer nicht in der Gruppe ist, sieht weder Sessions noch Zeiten, Keys oder Codes, und interne Funktionen sind gesperrt.

**Umsetzung**
- Ein Punkt aus der Prüfung steht nur im Projekt-Thread, weil dieses Repo öffentlich ist. Er gehört zu diesem Ticket.
- Wetter und Koordinaten prüfen: Der Server nimmt heute beliebiges JSON und unmögliche Werte an. Nur bekannte Felder, Zahlen in sinnvollen Grenzen, begrenzte Größe.
- Verbindung zwischen Start- und Zielgerät auf private Realtime-Kanäle umstellen ([Doku](https://supabase.com/docs/guides/realtime/authorization)): Regel auf `realtime.messages`, nur Mitglieder der Gruppe dieser Session. Danach in Supabase „Allow public access“ für Realtime ausschalten. Empfangene Nachrichten in `link.ts` prüfen, bevor sie eine Messung starten.
- Tabellenrechte auf das Nötige kürzen (kein `TRUNCATE`, `TRIGGER`, `REFERENCES` für `anon` und `authenticated`), Hilfsfunktionen wie `shares_group` nicht mehr direkt aufrufbar machen.
- Profile (Name, Bild) nur noch für Leute sichtbar, mit denen man eine Gruppe teilt, und für den App-Admin. Heute sieht jeder mit Account alle Accounts.
- Die SQL-Tests als Datei ins Repo legen, damit jede neue Migration dagegen läuft.

**Reihenfolge beim Realtime-Umbau:** erst Regel anlegen, dann App ausliefern, zuletzt den Schalter umlegen. Sonst koppeln ältere App-Versionen nicht mehr.

**Akzeptanzkriterien**
- Tests mit Mitglied, Nicht-Mitglied, ehemaligem Mitglied, Nutzer ohne Profil und nicht angemeldet laufen durch.
- Koppeln zweier Handys geht wie vorher, ein Fremder kann dem Kanal nicht beitreten.

**SQL nötig:** ja, eine Migration, dazu ein Schalter in Supabase. **Status:** erledigt (22.12.2026), SQL `0012_rights_save_once.sql`. Tests: `supabase/tests/run.sh`. Offen: „Allow public access“ in Supabase ausschalten, sobald alle Handys die neue Version haben, und das Koppeln auf echten Handys testen.
