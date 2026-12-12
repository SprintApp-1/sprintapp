# 03 Gruppen

- Tabellen `groups` (Name, Gruppen-Code) und `group_members` (Rolle admin/member)
- Gruppe erstellen (Ersteller wird Gruppen-Admin), per Code `GRP-XXXX-XXXX` beitreten, verlassen
- Gruppen-Admin kann umbenennen; verlässt er die Gruppe, rückt das älteste Mitglied nach; letztes Mitglied löscht die Gruppe
- Aktive Gruppe wird auf dem Gerät gemerkt
- Sessions und Statistiken hängen ab Ticket 04/07 an der aktiven Gruppe

SQL: `supabase/migrations/0002_groups.sql`

**Fertig, wenn:** Zwei Nutzer sind in derselben Gruppe und sehen dieselben Mitglieder.
