# 29 Key verloren, Key ersetzen, Account löschen

**Bereich:** Verfügbarkeit, Vertraulichkeit · **Priorität:** hoch

**Befund (Prüfung 22.12.)**
- Der persönliche Key wird genau einmal gezeigt. Wer ihn verliert und sich abmeldet oder das Handy wechselt, kommt nicht mehr an seinen Account. Es gibt keinen Weg zurück, auch nicht für den Admin. Verliert Louis seinen Key, fehlt der einzige App-Admin.
- Hat jemand anderes den Key gesehen, kann man ihn nicht austauschen.
- „Abmelden“ meldet alle Geräte ab (Standard von Supabase), sagt das aber nicht. Ohne Netz bleibt die Anmeldung auf dem Handy gespeichert, obwohl die App den Login zeigt; nach dem nächsten Öffnen mit Netz ist man wieder angemeldet (nachgestellt).
- Seinen Account löschen kann man in der App nicht.

**Umsetzung**
- Profil, „Neuer Key“: Solange man angemeldet ist, einen neuen Key erzeugen, der alte gilt nicht mehr, andere Geräte werden abgemeldet. Zuerst prüfen, ob sich interne Adresse und Passwort zusammen ändern lassen, ohne dass Supabase eine Bestätigungsmail verlangt.
- Ersatz-Code vom App-Admin für jemanden ohne Key: einmalig, 24 Stunden gültig. Damit legt man einen neuen Zugang an, und alle Daten ziehen um (Vorbild: Personen-Code aus Ticket 25; zusätzlich Schuhe, Bild, Rollen, angelegte Sessions und Strecken).
- Zweiten App-Admin ernennen können.
- Key speichern leichter machen: „Teilen“ neben „Kopieren“ und ein Formular, das der Passwort-Manager des Handys erkennt.
- „Abmelden“ meldet nur dieses Gerät ab, auch ohne Netz. Extra Knopf „Überall abmelden“.
- „Account löschen“ mit Rückfrage. Wahl: Zeiten mitlöschen oder als Person ohne Account in der Gruppe lassen.

**Akzeptanzkriterien**
- Mit neuem Key geht der alte nicht mehr. Mit Ersatz-Code sind alle Zeiten, Gruppen und Schuhe da, der Code geht nur einmal.
- Abmelden im Flugmodus: nach Neustart mit Netz bleibt man abgemeldet.
- Ersatz-Codes erzeugen kann nur der App-Admin, die betroffene Person sieht es danach im Profil.

**SQL nötig:** ja, eine Migration. **Status:** offen.
