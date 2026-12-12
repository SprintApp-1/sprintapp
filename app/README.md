# Sprintapp (PWA)

Vite + TypeScript ohne Framework. Supabase-URL und Publishable Key stehen in `.env` (öffentliche Werte, Schutz über Row Level Security).

```
cd app
npm install
npm run dev      # lokal auf http://localhost:5173
npm run build    # Typprüfung und Build nach app/dist
```

Vercel baut über die `vercel.json` im Repo-Root, es muss nichts eingestellt werden.

Aufbau: `src/views/` ein Modul pro Screen, `src/lib/` Router, Audio, Supabase, Sprintformen. Platzhalterdaten in `src/lib/demo.ts` verschwinden mit den Tickets 02 bis 07.
