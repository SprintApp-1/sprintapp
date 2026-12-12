# 16 Offline-Modus für „Allein“ (ein Handy)

**Wunsch (Louis, 12.12.):** Mit einem Handy Sessions aufnehmen, auch ohne Internet. Zwei Handys offline ist vorerst nicht nötig.

**Stand heute:** Die App lädt offline (PWA), aber ohne Netz landet man im Login, und Session anlegen und Zeiten speichern gehen über den Server.

**Ablauf**
- App startet offline mit dem zuletzt angemeldeten Konto, der Gruppe und den Mitgliedern aus dem Speicher des Handys
- „Neue Session“ ohne Netz: nur „Allein“ ist wählbar, Start- und Zielgerät sind ausgegraut mit Hinweis „braucht Internet“
- Aufnahme, Erkennung, Zeitstrahl, Personen zuweisen und Video speichern wie bisher
- „Zeiten speichern“ legt Session und Zeiten in einer Warteschlange auf dem Handy ab: „3 Zeiten gespeichert, werden hochgeladen sobald du online bist“
- Sobald wieder Netz da ist (oder beim nächsten Öffnen), lädt die App die Warteschlange automatisch hoch: erst die Session mit ursprünglichem Datum und Uhrzeit, dann die Zeiten
- Oben ein kleiner Hinweis „Offline · 2 Sessions warten auf Upload“; in „Sessions“ erscheinen sie schon, markiert mit „noch nicht hochgeladen“
- Wetter: offline gibt es keins; beim Hochladen holt die App das Wetter für Ort, Datum und Uhrzeit aus dem Wetterarchiv nach (wie bei nachgetragenen Sessions, Ticket 14)

**Grenzen**
- Wer sich offline zum ersten Mal anmelden will, braucht Internet; offline geht nur ein Handy, das schon einmal angemeldet war
- Statistik und Bestzeiten der anderen sind offline auf dem Stand des letzten Online-Öffnens
- Wird die App vor dem Upload gelöscht oder der Browser-Speicher geleert, sind die wartenden Zeiten weg

**Technik**
- Profil, Gruppen und Mitglieder nach jedem Online-Laden in `localStorage` zwischenspeichern; `restore()` und `myGroups()` fallen offline darauf zurück
- Warteschlange in IndexedDB: Session (Gruppe, Distanz bzw. Strecke, Zeitpunkt, Ort) plus Zeiten
- Hochladen über `add_past_session` und `add_run` (gibt es schon seit Ticket 12) bzw. eine neue RPC `upload_offline_session`, die beides in einem Schritt anlegt, damit nichts doppelt hochgeladen wird (Kennung pro Offline-Session)
- Upload bei `online`-Ereignis und beim Start der App

**SQL nötig:** ja, eine kleine Migration (Upload in einem Schritt, Schutz vor doppeltem Upload).
