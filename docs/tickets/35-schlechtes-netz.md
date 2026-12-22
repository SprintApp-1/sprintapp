# 35 App bleibt bei schlechtem Netz benutzbar

**Bereich:** Verfügbarkeit, UI · **Priorität:** mittel

**Befund (Prüfung 22.12.)**
Ganz ohne Netz funktioniert die App (Ticket 16). Schwierig ist der Fall dazwischen: Das Handy meldet Empfang, aber nichts kommt durch.
- Start mit abgelaufener Anmeldung: rund 25 Sekunden leerer Bildschirm, danach der Login, obwohl alles auf dem Handy liegt (nachgestellt). Wer den Key nicht dabei hat, steht am Platz ohne App da.
- „Allein“ prüft nur, ob das Handy Empfang meldet, und versucht dann, die Session auf dem Server anzulegen.
- Das Startgerät zeigt „Startzeit an Zielgerät gesendet“ immer an, auch wenn die Nachricht nie ankam. Der Lauf ist dann nicht gemessen.
- Technische Meldungen wie „TypeError: Failed to fetch“ auf Englisch.

**Umsetzung**
- Mit gespeichertem Konto sofort starten, Anmeldung und Daten im Hintergrund erneuern. Zum Login nur, wenn der Server die Anmeldung wirklich ablehnt.
- Alle Abfragen mit Zeitgrenze (ca. 6 s), danach zählt es als offline. Banner „Schlechtes Netz, Stand von 17:40“.
- „Allein“ fällt automatisch auf den Offline-Weg zurück.
- Zielgerät bestätigt den Schuss. Ohne Bestätigung sendet das Startgerät erneut (mit derselben Startzeit, die Messung bleibt genau) und zeigt nach 2 s deutlich „Zielgerät hat den Start nicht bekommen“.
- Netzfehler einheitlich auf Deutsch mit „Nochmal versuchen“.

**Akzeptanzkriterien**
- Empfang gemeldet, Server nicht erreichbar, Anmeldung abgelaufen: Gruppe steht in höchstens 2 s da, eine Session „Allein“ geht.
- Verlorene Schuss-Nachricht: Zielgerät startet mit richtiger Zeit, oder das Startgerät warnt.

**SQL nötig:** nein. **Status:** offen.
