# 02 Accounts per Einladungs-Key

**Ziel:** Nur Freunde mit einem Key von Louis kommen rein.

- Tabelle `invite_keys` (key, erstellt_von, eingeloest_von, eingeloest_am); nur Admin (Louis) kann Keys anlegen
- Registrierung: Key eingeben + Namen wählen → Key wird verbraucht, Profil angelegt
- Login danach dauerhaft auf dem Gerät (Supabase Auth, Session bleibt); erneuter Login auf neuem Gerät per persönlichem Login-Key, den man bei der Registrierung angezeigt bekommt
- Row Level Security: ohne Profil kein Lesezugriff
- Kleiner Admin-Bereich für Louis: Keys erzeugen, Liste der Nutzer

**Fertig, wenn:** Ein neuer Key funktioniert genau einmal, Name ist eindeutig, ohne Key kein Zugang.
