# 12 Zeiten einer gespeicherten Session bearbeiten

**Stand heute:** Nicht möglich. Gespeicherte Zeiten lassen sich in der App weder ändern noch löschen; in der Datenbank ist Ändern für Nutzer gesperrt.

**Ablauf**
- In „Sessions“ eine Session antippen, Detailansicht mit allen Zeiten
- Pro Zeit: Wert ändern (Hundertstel), Person ändern, löschen
- Zeit nachtragen (z. B. per Hand gestoppt), Person wählen
- Kennzeichen „bearbeitet“ an geänderten Zeiten, damit die Gruppe es sieht
- Bestzeiten und Statistik rechnen danach automatisch neu

**Alte Sessions nachtragen (Louis, 12.12.)**
- In „Sessions“: „+ Alte Session nachtragen“ mit Datum, Uhrzeit, Distanz und Ort (optional), ohne Aufnahme
- Danach öffnet sich die Session und man trägt die Zeiten mit Person ein
- In der Liste steht „nachgetragen“; die Zeiten zählen in der Statistik am Tag der Session
- Eine leere nachgetragene Session kann man wieder löschen
- SQL: `add_past_session`, `delete_session` (in derselben Migration 0006)

**Wer darf bearbeiten (Vorschlag):** wer die Zeit gespeichert hat, wer die Session angelegt hat, und Admins. Andere Gruppenmitglieder sehen nur.

**Technik**
- Neue Migration `0006_runs_edit.sql`: Spalten `edited_at`, `edited_by`; RPCs `update_run`, `delete_run`, `add_run` mit Rechteprüfung und denselben Grenzen wie `save_runs`
- Neue Ansicht „Session-Details“, erreichbar aus der Sessions-Liste

**Grenze:** Das Video gibt es nur, wenn es aufs Handy gespeichert wurde. Nachträglich Bild für Bild nachmessen geht in der App deshalb nicht.

**SQL nötig:** ja, eine Migration im SQL Editor.

**Status:** erledigt. Die Detailansicht öffnet sich per Tippen auf eine Session in „Sessions“. Bearbeitet wird nur, was die Rechte erlauben; der Server prüft es zusätzlich.
