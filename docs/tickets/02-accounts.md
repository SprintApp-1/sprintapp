# 02 Accounts per Einladungs-Key

**Ziel:** Nur Freunde mit einem Key von Louis kommen rein.

- Tabelle `invite_keys` (key, created_by, redeemed_by, redeemed_at); nur der Admin kann Keys erzeugen und sehen
- Registrierung: Einladungs-Key + Name → Konto wird angelegt, Key verbraucht, Profil erstellt
- Dabei erzeugt die App einen persönlichen Login-Key (`SPR-XXXXX-XXXXX-XXXXX`), der einmal angezeigt wird. Er ist das Passwort; die E-Mail für Supabase wird intern aus dem Key abgeleitet.
- Login auf jedem Gerät nur mit dem Login-Key, Sitzung bleibt bestehen
- Row Level Security: ohne Profil kein Lesezugriff, `is_admin` nicht selbst setzbar
- Admin-Bereich (Gruppe → „Freund per Key einladen“): Keys erzeugen, Liste der Keys und Nutzer
- Der erste registrierte Nutzer wird Admin

SQL: `supabase/migrations/0001_accounts.sql`, Einrichtung siehe `supabase/README.md`.

**Fertig, wenn:** Ein neuer Key funktioniert genau einmal, Name ist eindeutig, ohne Key kein Zugang.

**Später:** Login-Key verloren → Admin kann einen neuen setzen (braucht eine Edge Function mit Service-Key).
