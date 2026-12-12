# 07 Zeiten zuweisen, Bestzeiten, Statistik

- Am Zielgerät: Zeiten Gruppenmitgliedern zuweisen oder verwerfen, „Zeiten speichern“ schreibt sie in `runs` (`save_runs`, prüft Gruppenzugehörigkeit und Plausibilität)
- Gruppe: Bestzeiten je Mitglied über 100 m (sonst die meistgelaufene Distanz)
- Statistik: Bestzeiten je Distanz, Sprints pro Tag (letzte 7 Tage), Durchschnittszeit nach Wetterlage
- Sessions: Liste mit Datum, Ort, Wetter, Anzahl Sprints und Bestzeit
- Auswertung läuft im Browser (`app/src/lib/stats.ts`), für eine Freundesgruppe reicht das

SQL: `supabase/migrations/0004_runs.sql`
