# 17 Seite wackelt nicht mehr, Icon ohne weißen Rand

**Problem (Louis, 12.12.):**
- Auf dem iPhone lässt sich die ganze Seite hoch und runter schieben. Dabei verschwindet oben das Logo oder unten die Leiste mit den Reitern.
- Auf Android hat das App-Icon einen weißen Rand.

**Umsetzung**
- Die Seite selbst scrollt nie: `html` und `body` fest, nur der Inhaltsbereich scrollt. Kein Gummiband-Effekt, Kopf und Reiterleiste bleiben stehen
- Kein Zoomen durch Doppeltippen oder beim Antippen von Eingabefeldern (`maximum-scale=1`, `touch-action: manipulation`)
- Icon: zusätzlich ein maskierbares Icon in 192 px, und eine feste App-`id` im Manifest. Android nutzt damit das randlose Icon, sobald die App über „App installieren“ installiert ist

**Hinweis:** Ein schon angelegtes Icon ändert sich nicht von selbst. Icon vom Startbildschirm löschen, die Seite in Chrome öffnen und über das Menü „App installieren“ wählen. Steht dort nur „Zum Startbildschirm hinzufügen“, legt Chrome eine Verknüpfung an, und die bekommt auf manchen Handys immer einen Rand.

**Test:** iPhone-13-Emulation im Headless-Browser: Statistik, Sessions und Gruppe, Seite bleibt bei Wischen stehen (Dokumenthöhe = Fensterhöhe), Reiterleiste immer unten sichtbar.

**Status:** erledigt.
