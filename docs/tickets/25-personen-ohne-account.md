# 25 Personen ohne Account in der Gruppe

**Wunsch (Louis, 16.12.):** In einer Gruppe kann man Personen hinzufügen, die nicht angemeldet sind. Ihre Zeiten und Daten pflegt die Gruppe. Später können sie, wenn sie wollen, mit einem Code einen Account bekommen und dabei alle ihre Daten übernehmen. Müssen sie aber nicht.

**Umsetzung**
- In der Gruppe unter der Mitgliederliste: „+ Person ohne Account“ (nur für Gruppen-Admins sichtbar). Name eingeben, fertig. Die Person steht dann in der Mitgliederliste mit dem Zusatz „ohne Account“.
- Sie taucht überall auf, wo man Läufer auswählt: Zeiten zuweisen im Zielgerät, Solo, Session bearbeiten, alte Sessions nachtragen, Staffel. Bestzeiten, Statistik, Verlauf und Profil zählen sie wie alle anderen.
- Ihr Profil zeigt „Ohne Account · Daten pflegt die Gruppe“ und diese Knöpfe:
  - „Umbenennen“: nur Gruppen-Admins.
  - „Code für eigenen Account“: zeigt den Personen-Code (z. B. `PER-7K2M-QX9P`) mit Kopieren-Knopf und kurzer Erklärung. Jedes Gruppenmitglied darf ihn sehen und weitergeben.
  - „Person löschen“ (mit Rückfrage, nennt die Zahl der Zeiten, die mit weggehen): nur Gruppen-Admins.
- Übernehmen mit dem Personen-Code, zwei Wege:
  - **Neu registrieren:** Auf „Registrieren“ statt des Einladungs-Keys den Personen-Code eingeben. Der Name ist dann optional, leer bleibt der Name aus der Gruppe. Man bekommt seinen persönlichen Login-Key wie sonst auch, ist in der Gruppe und hat alle Zeiten.
  - **Schon einen Account:** Im eigenen Profil „Daten übernehmen“ und den Code eingeben. Alle Zeiten und Staffeln der Person gehen auf den eigenen Account über, man wird Mitglied der Gruppe, und die Person ohne Account verschwindet.
- Ein Code geht genau einmal, danach gibt es die Person nicht mehr.

**Annahmen (bitte bestätigen oder ändern)**
- **Entschieden (Louis, 16.12.):** Nur der Admin der Gruppe kann Personen ohne Account erstellen. Umbenennen und Löschen deshalb ebenfalls nur Gruppen-Admins. Zeiten zuweisen und den Code zeigen kann jedes Mitglied.
- Eine Person ohne Account gehört zu genau einer Gruppe. Ihr Name muss nur in dieser Gruppe eindeutig sein. Ist er bei der Registrierung schon an einen Account vergeben, wählt man einen anderen.
- Der Personen-Code wirkt auch wie ein Einladungs-Key. Damit kann ein Gruppen-Admin indirekt jemanden einladen, aber nur für genau diese Person und diese Gruppe. Bei einer Freundesgruppe passt das.
- Code-Format wie die anderen Keys: `PER-XXXX-XXXX`, Leerzeichen, Bindestriche und Kleinschreibung egal.
- Personen ohne Account haben keine eigenen Schuhe und kein Profilbild. Die Schuhart pro Zeit geht trotzdem.
- Verlässt das letzte Mitglied mit Account die Gruppe, wird die Gruppe samt Personen ohne Account gelöscht. Admin wird nur jemand mit Account.

**Technik**
- `profiles` bekommt `guest_of` (Gruppe, null = echter Account) und `created_by`. Die Fremdschlüssel-Verbindung `profiles.id → auth.users` entfällt, ein Trigger löscht das Profil weiter mit, wenn ein Auth-Nutzer gelöscht wird.
- Personen ohne Account stehen normal in `group_members`. Dadurch funktionieren alle bisherigen Prüfungen (`runner_not_in_group` usw.) ohne Änderung.
- Namen: eindeutig nur unter echten Accounts, Personen ohne Account eindeutig pro Gruppe.
- Codes liegen in einer eigenen Tabelle `guest_codes`, die niemand direkt lesen kann. RPCs: `add_guest`, `rename_guest`, `delete_guest`, `guest_code`, `claim_guest`. `check_registration` und `redeem_invite` nehmen zusätzlich Personen-Codes.
- Profile von Personen ohne Account sehen nur Mitglieder ihrer Gruppe.

**Akzeptanzkriterien**
- Person ohne Account anlegen, ihr in einer Session eine Zeit zuweisen, Bestzeit erscheint in der Gruppe.
- Mit dem Code neu registrieren: neuer Account hat die Zeiten, ist in der Gruppe, der Code geht danach nicht mehr.
- Mit bestehendem Account übernehmen: Zeiten wandern auf den Account.
- Wer nicht in der Gruppe ist, sieht weder Person noch Code. Anlegen, Umbenennen oder Löschen durch ein normales Mitglied wird abgelehnt.
- Tests: SQL lokal mit Postgres, Ansichten im Headless-Browser mit gemockten Daten ohne Konsolenfehler.

**SQL nötig:** ja, `0011_guests.sql`. **Status:** umgesetzt (16.12.), wartet auf Merge.
