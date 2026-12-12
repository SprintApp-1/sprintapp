# 10 Key-Eingabe tolerant machen

**Problem:** Beim Registrieren kam „ungültig oder benutzt“, obwohl der Key stimmte. Heute muss der Key Zeichen für Zeichen passen. Leerzeichen, fehlende oder zusätzliche Bindestriche und Kleinschreibung führen zum Fehler.

**Umsetzung**
- Einheitliche Normalisierung: Großbuchstaben, alles außer A–Z und 0–9 entfernen (Leerzeichen, Bindestriche, Punkte)
- Neue Migration `0005_key_normalize.sql`: `check_registration` und `redeem_invite` vergleichen normalisiert
- Verwechselbare Zeichen: `random_key` nutzt schon jetzt kein O, 0, I und 1
- Die App schickt die Eingabe unverändert, der Server normalisiert
- Bestehende Keys bleiben gültig

**Test:** SQL lokal: Key mit Leerzeichen, Kleinbuchstaben oder ohne Bindestriche wird angenommen; ein benutzter Key wird weiterhin abgelehnt.

**SQL nötig:** ja, eine Migration im SQL Editor.

**Status:** erledigt. SQL getestet auf lokalem Postgres 16.
