# Supabase

Die SQL-Dateien in `migrations/` werden der Reihe nach im Supabase-Dashboard unter **SQL Editor** eingefügt und ausgeführt (jede genau einmal).

## Einmalige Einstellungen

- **Authentication → Sign In / Providers → Email**: „Confirm email“ ausschalten. Die App nutzt intern abgeleitete Adressen, es wird nie eine Mail verschickt.
- „Allow new users to sign up“ bleibt an. Wer keinen Einladungs-Key hat, bekommt trotzdem kein Profil und sieht dank Row Level Security nichts.

## Migrationen

| Datei | Inhalt |
|-------|--------|
| `0001_accounts.sql` | Profile, Einladungs-Keys, Registrierung, Admin. Gibt am Ende den ersten Einladungs-Key aus. Wer sich als Erstes registriert, wird Admin. |
| `0002_groups.sql` | Gruppen, Mitglieder, Beitreten per Gruppen-Code |
| `0003_sessions.sql` | Sessions mit Sync-Code für die Kopplung von Start- und Zielgerät |
| `0004_runs.sql` | Läufe speichern, Ort und Wetter an der Session |
| `0005_key_normalize.sql` | Einladungs-Key tolerant: Leerzeichen, Bindestriche und Kleinschreibung egal |
| `0006_runs_edit.sql` | Gespeicherte Zeiten ändern, löschen, nachtragen (wer gespeichert hat, Session-Ersteller, Admins); alte Sessions ohne Aufnahme nachtragen |
| `0007_shoes.sql` | Schuhwerk: eigene Schuhe, Schuh pro Zeit |
| `0008_tracks.sql` | Arenen (vorinstalliert: NLG Tartanbahn) und Strecken pro Gruppe mit Start, Kurvenausgang, Ziel und Laufrichtung |
| `0009_session_conditions_offline.sql` | Session mit Strecke, Wind längs der Bahn (rechnet der Server aus Wetter und Laufrichtung) und Boden; Offline-Sessions in einem Schritt hochladen, ohne doppelte Zeiten |
| `0010_arena_view_modes_profile.sql` | Ticket 20: NLG-Arena auf die Bahn, eigener Kartenausschnitt pro Gruppe (nur Gruppen-Admins). Ticket 21: Art der Session (Sprint, Start üben, Staffel), Runden-Strecken, kein Wind ab 300 m, Staffeln mit Teilzeiten. Ticket 23: Profilbild, Name ändern |
| `0011_guests.sql` | Ticket 25: Personen ohne Account in der Gruppe, Personen-Code zum Registrieren oder Übernehmen der Daten |
