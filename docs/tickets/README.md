# Tickets Sprintapp

Umsetzung der PWA nach dem Mockup (`mockup/index.html`, Stand 9.12.2026).
Stack: Vite + TypeScript, Supabase (Auth, Datenbank, Realtime), Hosting auf Vercel.

Reihenfolge = Abhängigkeiten. Jedes Ticket ist einzeln testbar.

| # | Ticket | Status |
|---|--------|--------|
| 01 | [Grundgerüst PWA](01-grundgeruest.md) | erledigt |
| 02 | [Accounts per Einladungs-Key](02-accounts.md) | erledigt |
| 03 | [Gruppen](03-gruppen.md) | erledigt |
| 04 | [Geräte-Sync Start/Ziel](04-geraete-sync.md) | erledigt |
| 05 | [Startgerät: Kommandos und Schuss](05-startgeraet.md) | erledigt |
| 06 | [Zielgerät: Video und Zeitmessung](06-zielgeraet.md) | erledigt |
| 07 | [Zeiten zuweisen, Bestzeiten, Statistik](07-statistik.md) | erledigt |
| 08 | [Wetter per Standort](08-wetter.md) | erledigt |
| 09 | [Zielerkennung und Video-Zeitstrahl](09-zielerkennung.md) | erledigt |
| 10 | [Key-Eingabe tolerant machen](10-key-eingabe.md) | erledigt |
| 11 | [Solo-Modus mit einem Handy](11-solo-modus.md) | erledigt |
| 12 | [Zeiten einer Session bearbeiten](12-zeiten-bearbeiten.md) | erledigt |
| 13 | [Arenen und Strecken auf der Karte](13-arenen-strecken.md) | erledigt |
| 14 | [Session mit Arena, Wetter, Wind und Boden](14-session-arena-wetter.md) | erledigt |
| 15 | [Windbereinigte Zeit (optional)](15-windbereinigt.md) | erledigt |
| 16 | [Offline-Modus für „Allein“](16-offline-allein.md) | erledigt |
| 17 | [Seite wackelt nicht, Icon ohne Rand](17-scrollen-icon.md) | erledigt |
| 18 | [Bestzeiten zum Wischen, Tabelle aller Zeiten](18-bestzeiten-tabelle.md) | erledigt |
| 19 | [Schuhwerk (optional)](19-schuhwerk.md) | erledigt |
| 20 | [Kartenausschnitt der Arena passt auf die Bahn](20-kartenausschnitt-arena.md) | erledigt |
| 21 | [Nebenmodi: Start üben, lange Strecken, Staffel](21-nebenmodi.md) | erledigt |
| 22 | [Lauter Start, hörbare Kommandos, drehbare Ziellinie](22-ton-ziellinie.md) | erledigt |
| 23 | [Profil: Name, Profilbild, eigene Bestzeiten](23-profil.md) | erledigt |
| 24 | [Zeiten genauer verschieben (feines Spulen)](24-feines-spulen.md) | erledigt |
| 25 | [Personen ohne Account in der Gruppe](25-personen-ohne-account.md) | erledigt |
| 26 | [Ein gemessener Lauf geht nie verloren](26-lauf-nicht-verlieren.md) | erledigt |
| 27 | [Speichern klappt immer genau einmal](27-speichern-ohne-doppelte.md) | erledigt |
| 28 | [Backup und Export](28-backup-export.md) | offen |
| 29 | [Key verloren, Key ersetzen, Account löschen](29-zugang-retten.md) | offen |
| 30 | [Gruppe verwalten: entfernen, Code erneuern, nichts aus Versehen löschen](30-gruppe-verwalten.md) | offen |
| 31 | [Rechte und Prüfungen auf dem Server nachschärfen](31-serverrechte.md) | erledigt |
| 32 | [Standort sparsam, weniger fremde Dienste, Schutz im Browser](32-standort-fremddienste.md) | offen |
| 33 | [Statistik stimmt auch mit mehr als 1000 Zeiten](33-ueber-1000-zeiten.md) | offen |
| 34 | [Änderungsverlauf, Papierkorb und Prüfung unmöglicher Zeiten](34-verlauf-papierkorb.md) | offen |
| 35 | [App bleibt bei schlechtem Netz benutzbar](35-schlechtes-netz.md) | offen |
| 36 | [Bedienung am Sportplatz](36-bedienung-am-platz.md) | offen |
| 37 | [Besser lesbar, leichter zu treffen, mehr Übersicht](37-lesbarkeit-uebersicht.md) | offen |

Zielerkennung: erst Tippen + Video, automatische Erkennung wird in 06 vorbereitet und direkt nach der fertigen App umgesetzt (Ticket 09).

Tickets 26 bis 37 stammen aus der Prüfung von Oberfläche und Datensicherheit am 22.12.2026. Vorgeschlagene Reihenfolge: 31, 27, 26, 36, 30, 29, 28, 33, 35, 34, 32, 37.
