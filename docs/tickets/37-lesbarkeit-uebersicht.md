# 37 Besser lesbar, leichter zu treffen, mehr Übersicht

**Bereich:** UI · **Priorität:** mittel

**Befund (Prüfung 22.12., neun Ansichten bei 360 und 390 px, Start- und Zielgerät bei 390 px)**
- Gut: Kontraste und Beschriftungen bestehen in den neun Ansichten die automatische Prüfung (axe), nichts läuft bei 360 px seitlich heraus.
- Vergrößern mit zwei Fingern ist abgeschaltet (`maximum-scale=1`).
- Viele Knöpfe sind klein: Profil oben rechts 25 px hoch, Personen beim Zuweisen 30, „Ändern“ 31, Filter 32, Distanzen 37. Empfohlen sind etwa 44, erst recht mit kalten Händen. Viel Text ist nur 11 bis 13 px groß, draußen in der Sonne schwer zu lesen.
- Zuweisen: Alle Personen stehen bei jeder Zeit alphabetisch. Bei zehn Leuten und fünf Zeiten sucht man lange.
- „Sessions“ ist eine lange Liste ohne Monate, Filter oder Suche. Jede Karte wiederholt „Zeiten ansehen und bearbeiten ›“.
- „Statistik“ zeigt bis zu sieben Filterknöpfe, bevor die erste Zeit kommt. „Sprints pro Tag“ hat keine Zahlen. Eine Entwicklung über die Zeit fehlt, obwohl man genau die beim Training sehen will.
- „Gruppe“ mischt Bestzeiten, Schuhe, Gruppenwechsel, Verlassen und Abmelden. „Abmelden“ hat keine Rückfrage, obwohl man ohne Key nicht zurückkommt (Ticket 29).

**Umsetzung**
- Zoom erlauben (auf der Karte und im Zeitstrahl eigene Gesten behalten). Tippflächen mindestens 44 px, Text mindestens 13 px, wichtige Angaben 15.
- Zuweisen: zuletzt gelaufene Personen zuerst, schon vergebene nach hinten, nach dem Tippen springt die Auswahl zur nächsten Zeit.
- Sessions: nach Monat gruppiert, Filter für Distanz und Person, kompaktere Karten.
- Statistik: Bestzeiten zuerst, Filter hinter einem Knopf „Filter“ mit Zahl der aktiven. Zahlen an den Tagen. Neu: Verlauf pro Person und Distanz als Linie, mit markierter Bestzeit.
- Schuhe, Abmelden und Konto ins eigene Profil. „Gruppe“ zeigt nur noch die Gruppe. Abmelden mit Rückfrage „Hast du deinen Key?“.
- Neue persönliche Bestzeit nach dem Speichern feiern: „Bestzeit! 8,20 s, 0,12 schneller“.

**Akzeptanzkriterien**
- Kein Knopf unter 44 px Höhe bei 360 px Breite (Karte ausgenommen), Zoom geht auf iPhone und Android.
- Fünf Zeiten an fünf Personen zuweisen mit fünf Tipps, wenn die Vorschläge passen.
- Vorher und nachher als Bilder in der PR.

**SQL nötig:** nein. **Status:** offen.
