# 10 Key-Eingabe tolerant machen

**Problem:** Beim Registrieren kam „ungültig oder benutzt“, obwohl der Key stimmte. Heute muss der Key Zeichen für Zeichen passen. Leerzeichen, fehlende oder zusätzliche Bindestriche und Kleinschreibung führen zum Fehler.

**Umsetzung**
- Einheitliche Normalisierung: Großbuchstaben, alles außer A–Z und 0–9 entfernen (Leerzeichen, Bindestriche, Punkte)
- Neue Migration `0005_key_normalize.sql`: `check_registration` und `redeem_invite` vergleichen normalisiert
- Verwechselbare Zeichen: `random_key` erzeugt künftig kein O/0 und I/1/L mehr
- Die App normalisiert die Eingabe beim Registrieren genauso wie beim Login
- Bestehende Keys bleiben gültig

**Test:** SQL lokal: Key mit Leerzeichen, Kleinbuchstaben oder ohne Bindestriche wird angenommen; ein benutzter Key wird weiterhin abgelehnt.

**SQL nötig:** ja, eine Migration im SQL Editor.
