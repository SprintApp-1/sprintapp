# 32 Standort sparsam, weniger fremde Dienste, Schutz im Browser

**Bereich:** Vertraulichkeit · **Priorität:** mittel

**Befund (Prüfung 22.12.)**
- Ohne Strecke speichert die App den GPS-Standort in voller Genauigkeit an der Session, für alle in der Gruppe lesbar. Bei einem Lauf vor der Haustür ist das die Adresse.
- Der genaue Standort geht außerdem an BigDataCloud (für den Ortsnamen). An Open-Meteo gehen gerundete Werte. Nirgends steht, wohin der Standort geht.
- Schriften kommen von Google, damit geht die IP-Adresse bei jedem ersten Öffnen dorthin, und ohne Google sieht die App anders aus.
- `vercel.json` setzt keine Schutz-Header. Die Anmeldung liegt im Browser-Speicher, deshalb lohnt sich eine zweite Schutzschicht gegen eingeschleusten Code.

**Umsetzung**
- Standort vor Speichern und Verschicken auf zwei Nachkommastellen runden (rund 1 km), fürs Wetter reicht das. Der Server rundet zusätzlich. Vorhandene Werte einmal nachrunden.
- Schalter „Standort für Wetter nutzen“. Kurze Seite „Was speichert die App?“: Daten, wer sie sieht, welche Dienste (Supabase, Vercel, Open-Meteo, BigDataCloud, Esri).
- Schriften Barlow und Barlow Condensed mit der App ausliefern.
- Header in beiden `vercel.json`: Content-Security-Policy (nur eigene Dateien und die genannten Dienste), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (Kamera, Mikrofon, Standort nur für die App), Einbetten in fremde Seiten verbieten.

**Akzeptanzkriterien**
- In Datenbank und Netzwerk-Protokoll taucht kein genauerer Standort auf als zwei Nachkommastellen.
- Kein Abruf bei Google. Karte, Wetter, Koppeln, Kamera, eigene Stimme und Video gehen mit den Headern ohne Fehler in der Konsole.

**SQL nötig:** ja, klein (runden). **Status:** offen.
