# 23 Profil: Name, Profilbild, eigene Bestzeiten

**Wunsch (Louis, 14.12.):** Man kann das eigene Profil bearbeiten, also den Namen ändern und ein Profilbild setzen. Im Profil stehen die eigenen Bestzeiten. Auf der ersten Seite (Gruppe) kann man auf andere Leute tippen und ihr Profil ansehen.

**Umsetzung**
- Neue Ansicht „Profil“. Sie öffnet sich über den eigenen Namen oben rechts und über einen Tipp auf eine Person in der Mitgliederliste der Gruppe.
- Kopf: großes Profilbild (ohne Bild wie bisher der farbige Kreis mit Anfangsbuchstaben), Name, „Admin“ falls Gruppen-Admin, dabei seit.
- Bestzeiten: 60, 100 und 200 m, dazu alle weiteren gelaufenen Distanzen, jeweils mit Datum. Dazu die Zahl der Sprints und Sessions. Gezählt wird über alle Gruppen, die man mit der Person teilt.
- Letzte Zeiten: die 10 neuesten Läufe mit Distanz, Datum und Schuh.
- Nur im eigenen Profil:
  - „Name ändern“: 2 bis 24 Zeichen, eindeutig, gleiche Regeln wie bei der Registrierung.
  - „Bild ändern“: Foto aus der Galerie oder Kamera. Die App schneidet es quadratisch zu und verkleinert es auf 256 × 256 px (JPEG, ca. 15–30 KB). „Bild entfernen“ setzt wieder den Buchstaben.
- Das Profilbild erscheint überall, wo bisher der farbige Kreis steht (Mitgliederliste, Zuordnen, Statistik).

**Technik**
- `profiles.avatar text`: das Bild als kleine Data-URL (`data:image/jpeg;base64,…`, max. 60 000 Zeichen). Kein Supabase Storage nötig, und lesen dürfen nur Mitglieder (RLS von `profiles` gilt schon).
- RPCs `set_my_name(new_name)` (prüft Länge und Eindeutigkeit, Fehler `name_invalid`/`name_taken`) und `set_my_avatar(img)` (prüft Format und Größe, Fehler `avatar_invalid`).
- Bestzeiten werden im Browser aus den Gruppendaten berechnet (wie Statistik).

**Akzeptanzkriterien**
- Tipp auf den eigenen Namen oben öffnet das eigene Profil, Tipp auf ein Mitglied dessen Profil.
- Name ändern klappt, ein schon vergebener Name wird abgelehnt. Der neue Name erscheint sofort oben und in der Gruppe.
- Ein Foto wird quadratisch, klein und erscheint in Profil und Mitgliederliste, auch bei den anderen.
- Fremde Profile haben keine Knöpfe zum Bearbeiten, und über die Datenbank kann man fremde Profile nicht ändern.
- Tests: SQL lokal mit Postgres, Ansicht im Headless-Browser mit gemockten Daten ohne Konsolenfehler.

**SQL nötig:** ja, eine Migration. **Status:** erledigt (14.12.).
