# 33 Statistik stimmt auch mit mehr als 1000 Zeiten

**Bereich:** Integrität, Verfügbarkeit · **Priorität:** mittel, vor der 1000. Zeit

**Befund (Prüfung 22.12.)**
- Supabase gibt pro Abfrage standardmäßig höchstens 1000 Zeilen zurück, ohne Fehlermeldung. `loadGroupData` holt alle Läufe der Gruppe in einer Abfrage und ohne Reihenfolge. Ab der 1001. Zeit fehlen Läufe, dann stimmen Bestzeiten, Tabelle und Profil nicht, und niemand merkt es. Bei 30 Sprints pro Training ist das nach etwa 34 Trainings so weit.
- Alle Session-Kennungen stehen in der Adresse der Abfrage. Bei mehreren hundert Sessions wird sie zu lang und kann abgelehnt werden. Auch angefangene Sessions ohne Zeiten zählen mit.
- Jeder Wechsel auf Gruppe, Statistik oder Sessions lädt alles neu.

**Umsetzung**
- Läufe seitenweise laden (feste Reihenfolge, `range`), über die Gruppe filtern statt über eine Liste von Kennungen. Dasselbe für Sessions und Staffeln.
- Nach dem Laden mit der Gesamtzahl vom Server vergleichen; fehlt etwas, Fehler zeigen statt falscher Bestzeiten.
- Nur Geändertes nachladen, solange die App offen ist.
- Sessions ohne Zeiten nach 24 Stunden aufräumen (nicht die nachgetragenen).

**Akzeptanzkriterien**
- Testgruppe mit 2500 Läufen und 600 Sessions: Zahl der Sprints und Bestzeiten stimmen mit der Datenbank überein, auch wenn die schnellste Zeit die älteste ist.

**SQL nötig:** vielleicht eine kleine Migration (Aufräumen). **Status:** offen.
