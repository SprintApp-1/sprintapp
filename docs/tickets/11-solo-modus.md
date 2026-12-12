# 11 Solo-Modus: Zeiten mit nur einem Handy

**Stand heute:** Nicht möglich. Eine Session braucht immer ein Startgerät und ein Zielgerät, die Startzeit kommt vom Startgerät.

**Idee:** Ein einziges Handy steht am Ziel, filmt und gibt die Kommandos selbst. Weil Schuss und Aufnahme auf demselben Gerät passieren, fällt der Uhrenabgleich weg, die Zeit wird dadurch eher genauer.

**Ablauf**
- „Neue Session“ bekommt eine dritte Wahl: „Allein (ein Handy)“
- Handy am Ziel aufstellen, Ziellinie wie gewohnt ziehen
- Start-Knopf: wählbarer Vorlauf (z. B. 10 s, um zum Start zu gehen), dann „On your marks“, „Set“, Schuss
- Kommandos laut über den Lautsprecher, dazu ein Bildschirm-Flash als Signal, falls man am Start schlecht hört
- Ab dem Schuss alles wie Ticket 09: Aufnahme, automatische Erkennung des ersten Einlaufs, Zeitstrahl, Personen zuweisen, speichern, Video optional aufs Handy
- Wetter und Ort wie bei normalen Sessions

**Grenzen**
- Bei 60 m und mehr hört man das Handy am Start eventuell schlecht. Ausweg: Bluetooth-Lautsprecher am Start
- Reaktionszeit ist, wie bei zwei Geräten, in der Zeit enthalten

**Technik:** Start- und Ziellogik in einer Ansicht ohne `Link`; Schusszeitpunkt = lokaler Zeitpunkt der Tonausgabe (mit `AudioContext.outputLatency`). Session in der Datenbank wie gehabt, kein Sync-Code nötig.

**SQL nötig:** nein.

**Status:** erledigt. Ablauf: Vorlauf (5/10/20/30 s, letzte 3 s Piepton), On your marks, nach 5 s Set, nach 1,5–2,5 s Schuss. Danach Zeitstrahl wie Ticket 09. „Session beenden“ schließt die Session.
