# 36 Bedienung am Sportplatz

**Bereich:** UI · **Priorität:** hoch

**Befund (Prüfung 22.12., 390 × 844 und 360 × 640)**
- Der Bildschirm bleibt nicht an. Wartet das Zielgerät auf den Schuss, geht es nach der eingestellten Zeit aus, und Kamera und Verbindung brechen ab.
- „Neue Session“: Die wichtigste Wahl (Startgerät, Zielgerät, Allein) steht ganz unten, unter Arena, Strecke, Wetter und Boden. Auf beiden Größen muss man dafür scrollen.
- Der Sync-Code ist auf dem Startgerät das Wichtigste beim Koppeln, steht dort aber klein in der Unterzeile.
- Tippt man während einer Session auf einen anderen Tab, führt kein Weg zurück. „Sprint“ zeigt wieder „Neue Session“, das Startgerät muss neu anlegen und neu koppeln.
- Wer gerade misst, sieht die Tab-Leiste und kann sie aus Versehen treffen.

**Umsetzung**
- Bildschirm anlassen (Screen Wake Lock) auf Start- und Zielgerät und in „Allein“, nach dem Zurückkehren neu anfordern. Kann das Handy es nicht: Hinweis, die Bildschirmsperre auszuschalten.
- „Neue Session“: Modus, Strecke, dann direkt die drei Geräte-Knöpfe. Arena, Wetter und Boden als eine Zeile, die man aufklappt. Letzte Wahl bleibt voreingestellt.
- Startgerät ohne Zielgerät: Sync-Code groß in der Mitte, dazu Knopf „Teilen“. Sobald verbunden, wird daraus „Bereit“.
- Laufende Session: Band oben „Session läuft · 60 m · Zurück“ in allen Ansichten.
- Während Kommando und Lauf Tab-Leiste ausblenden, dafür die Zeit größer.

**Akzeptanzkriterien**
- Zielgerät wartet 10 Minuten: Bildschirm an, Kamera und Verbindung stehen (auf einem echten iPhone und einem Android-Handy testen).
- Bei 360 × 640 sind die drei Geräte-Knöpfe ohne Scrollen sichtbar.
- Wechsel zu „Gruppe“ und zurück: gleiche Session, gleicher Code.

**Hängt zusammen mit:** Ticket 24 und 26 (`goal.ts`).

**SQL nötig:** nein. **Status:** offen.
