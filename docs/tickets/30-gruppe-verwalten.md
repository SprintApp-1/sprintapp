# 30 Gruppe verwalten: entfernen, Code erneuern, nichts aus Versehen löschen

**Bereich:** Vertraulichkeit, Integrität · **Priorität:** hoch

**Befund (Prüfung 22.12.)**
- Gruppen-Admins können niemanden entfernen.
- Der Gruppen-Code gilt für immer. Wer ihn einmal hatte und einen Account hat, kann jederzeit (wieder) beitreten und sieht alle Zeiten, Orte und Profile der Gruppe.
- Verlässt das letzte Mitglied mit Account die Gruppe, löscht der Server die Gruppe mit allen Sessions und Zeiten. Die Rückfrage lautet nur „Wirklich verlassen?“.
- Zeiten von Leuten, die gegangen sind, bleiben, stehen aber als „?“ oder „Unbekannt“ da.
- Eine zweite Person zum Gruppen-Admin machen geht nicht.

**Umsetzung**
- Für Gruppen-Admins im Profil eines Mitglieds: „Aus Gruppe entfernen“, „Zum Admin machen“.
- „Neuer Gruppen-Code“, der alte gilt sofort nicht mehr. Nach dem Entfernen einer Person bietet die App das direkt an.
- Letztes Mitglied: deutliche Warnung „Löscht die Gruppe mit 9 Sessions und 45 Zeiten“, dazu „Vorher sichern“ (Ticket 28). Der Server löscht nur, wenn die App das Löschen ausdrücklich mitschickt.
- Ehemalige: Name bleibt an ihren Zeiten, mit Zusatz „nicht mehr dabei“. Dafür liefert der Server Namen zu allen Läufern der Gruppe.

**Akzeptanzkriterien**
- Entfernte Person sieht nichts mehr von der Gruppe und kommt mit dem alten Code nicht zurück.
- Normales Mitglied kann weder entfernen noch den Code ändern (auch nicht direkt über die Datenbank).
- Zeiten der entfernten Person stehen weiter mit Namen in der Statistik.

**SQL nötig:** ja, eine Migration. **Status:** offen.
