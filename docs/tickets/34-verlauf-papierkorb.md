# 34 Änderungsverlauf, Papierkorb und Prüfung unmöglicher Zeiten

**Bereich:** Integrität · **Priorität:** mittel

**Befund (Prüfung 22.12.)**
- „Bearbeitet“ steht an einer geänderten Zeit, aber nicht, wer sie geändert hat und was vorher da stand. Ein geänderter Schuh wird gar nicht markiert.
- Gelöschte Zeiten, Staffeln und Personen ohne Account sind sofort endgültig weg.
- Daten einer Person ohne Account übernehmen lässt sich nicht rückgängig machen. Den Code sieht jedes Mitglied, ein Fehlgriff trifft also schnell die falsche Person.
- Der Server nimmt 0,01 s über 100 m an. Im Zeitstrahl kann man eine Zeit vor dem Schuss setzen; im Test stand dort „−0,01 s“, erst der Server lehnt sie ab.

**Umsetzung**
- Tabelle für Änderungen an Zeiten und Staffeln: wer, wann, alter und neuer Wert. Schreibt nur die Datenbank selbst (Trigger). In den Session-Details klappt „bearbeitet“ den Verlauf auf.
- Löschen legt in den Papierkorb, 30 Tage wiederherstellbar durch die, die auch löschen dürfen. Statistik zählt Gelöschtes nicht mit.
- „Daten übernehmen“: vorher Name, Gruppe und Zahl der Zeiten zeigen und bestätigen lassen. Gruppen-Admin kann es 30 Tage lang zurücknehmen.
- Zeiten schneller als 12 m/s im Schnitt (`minFinishMs`, gibt es schon) nur nach Rückfrage speichern. „+ Zeit hier“ vor dem Schuss sperren.

**Akzeptanzkriterien**
- Zeit ändern, löschen, wiederherstellen: Wert und Verlauf stimmen.
- Verlauf lässt sich von niemandem über die App ändern, und nur Mitglieder der Gruppe sehen ihn.

**SQL nötig:** ja, eine Migration. **Status:** offen.
