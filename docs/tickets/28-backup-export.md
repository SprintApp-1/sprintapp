# 28 Backup und Export

**Bereich:** Verfügbarkeit · **Priorität:** hoch

**Befund (Prüfung 22.12.)**
- Im kostenlosen Supabase-Tarif sind automatische Backups nicht enthalten ([Preise](https://supabase.com/pricing)). Ein falscher Befehl im SQL Editor oder ein gelöschtes Projekt, und alle Zeiten sind weg.
- Projekte mit wenig Nutzung pausiert Supabase dort nach 7 Tagen. Vorher kommt eine Mail, wiederherstellen geht bis zu einem Jahr ([Doku](https://supabase.com/docs/guides/platform/free-project-pausing)). In der Winterpause steht die App dann plötzlich still.
- In der App gibt es keinen Export.

**Umsetzung**
- In der Gruppe für Gruppen-Admins: „Daten sichern“. Lädt eine JSON-Datei mit Mitgliedern, Sessions, Läufen, Staffeln, Strecken und Schuhen der Gruppe aufs Handy (über Teilen, wie beim Video).
- In der Statistik für alle: „Als Tabelle speichern“ (CSV, öffnet in Excel).
- Hinweis an Admins, wenn die letzte Sicherung älter als 30 Tage ist.
- Kurze Anleitung in `supabase/README.md`: vollständige Kopie der Datenbank mit `pg_dump` ziehen und zurückspielen, was bei einer Pause zu tun ist. Einmal wirklich zurückspielen und prüfen.

**Wichtig:** Das Repo ist öffentlich. Sicherungen und Datenbank-Passwort dürfen weder ins Repo noch in Artefakte von GitHub Actions.

**Entscheidung für Louis:** Sicherung von Hand (kostenlos) oder Supabase Pro (ab 25 $ im Monat, tägliche Backups für 7 Tage, keine Pause). Vorschlag: von Hand, für eine Freundesgruppe reicht das.

**Akzeptanzkriterien**
- Sicherung enthält alle Daten der Gruppe, auch bei mehr als 1000 Zeiten (Ticket 33), aber keine Keys und Codes.
- Aus einem `pg_dump` lässt sich eine lokale Datenbank mit denselben Zahlen aufbauen.

**SQL nötig:** nein. **Status:** offen.
