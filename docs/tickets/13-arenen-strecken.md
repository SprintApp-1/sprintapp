# 13 Arenen und Strecken auf der Karte

**Entscheidungen (Louis, 12.12.):** Arena statt GPS. Vorinstalliert ist nur die Tartanbahn am Niklas-Luhmann-Gymnasium. Alle Mitglieder können Strecken anlegen; eine Strecke gehört zur Gruppe und alle in der Gruppe sehen sie. Standard: 60 m, 100 m und 200 m mit Kurve, alle mit demselben Ziel.

**Ablauf**
- Neuer Bereich „Arenen“ (aus „Neue Session“ und Gruppe erreichbar)
- Karte mit Satellitenbild der Arena, darauf die Strecken der Gruppe als Linien von Start zu Ziel
- Strecke anlegen: Namen und Distanz wählen, Start antippen, Ziel antippen (bei 200 m zusätzlich den Kurvenausgang, damit die Richtung der Zielgeraden stimmt)
- Gemeinsames Ziel: Wer schon eine Strecke hat, kann „gleiches Ziel wie …“ wählen und tippt nur noch den Start
- Strecke ändern oder löschen: wer sie angelegt hat, und Gruppen-Admins
- Beim ersten Öffnen der vorinstallierten Arena schlägt die App die drei Standardstrecken vor; man setzt nur einmal die Punkte

**Laufrichtung:** Für 60 und 100 m die Richtung Start → Ziel. Für 200 m zählt für den Wind die Zielgerade (Kurvenausgang → Ziel), wie im Wettkampf.

**Technik**
- Tabellen `arenas` (für alle sichtbar, Name, lat, lon, Zoom) und `tracks` (Gruppe, Arena, Name, Distanz, Start, Kurvenausgang optional, Ziel, `bearing` in Grad, angelegt von)
- RLS: Strecken sieht und ändert nur die eigene Gruppe; RPCs `add_track`, `update_track`, `delete_track`
- Migration legt die Arena „NLG Tartanbahn“ an
- Karte mit Leaflet (npm), Satellitenkacheln von Esri World Imagery mit Quellenangabe, werden zur Laufzeit geladen
- Distanz der Strecke prüft die App grob gegen den Abstand auf der Karte (Warnung bei mehr als 10 % Abweichung)

**SQL nötig:** ja, eine Migration.

**Status:** erledigt. Umgesetzt: Bereich „Arenen und Strecken“ (aus „Neue Session“ und der Gruppe), Satellitenkarte mit den Strecken der Gruppe, Strecke anlegen/ändern/löschen mit Punkten auf der Karte (verschiebbar), „gleiches Ziel wie …“, Kurve mit Kurvenausgang, Vorschlag der drei Standardstrecken (Ziel einmal, dann die Starts), Abstandsprüfung mit Warnung ab 10 % und Laufrichtung. Die Arena liegt auf der Adresse des NLG (Ravensberger Straße 11, Oerlinghausen); die Bahn sucht man auf der Karte. SQL: `0008_tracks.sql`.
