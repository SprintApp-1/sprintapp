// Platzhalterdaten, bis Supabase angebunden ist (Ticket 02 bis 07)
export const demoUsers = [
  { name: 'Louis', color: '#ffb400', best100: 11.84, admin: true },
  { name: 'Max', color: '#35d0e6', best100: 12.1 },
  { name: 'Jana', color: '#ff8fa3', best100: 12.47 },
  { name: 'Tom', color: '#4fd18b', best100: 12.93 },
  { name: 'Sam', color: '#b69cff', best100: 13.3 }
]

export const demoBest: Record<string, [string, number][]> = {
  60: [['Louis', 7.92], ['Max', 7.98], ['Jana', 8.31], ['Tom', 8.55], ['Sam', 8.9]],
  100: [['Louis', 11.84], ['Max', 12.1], ['Jana', 12.47], ['Tom', 12.93], ['Sam', 13.3]],
  30: [['Jana', 4.31], ['Louis', 4.35], ['Max', 4.4], ['Tom', 4.62], ['Sam', 4.8]]
}

export const demoSessions = [
  { date: 'So, 6. Dez.', wx: '☀ 11 °C · 14 km/h', place: 'Sportplatz Nord', n: 4, dist: 60, best: '7,92 Louis' },
  { date: 'Sa, 29. Nov.', wx: '☁ 6 °C · 22 km/h', place: 'Stadion Süd', n: 9, dist: 100, best: '11,84 Louis' },
  { date: 'Di, 25. Nov.', wx: '🌧 4 °C · 9 km/h', place: 'Sportplatz Nord', n: 6, dist: 30, best: '4,31 Jana' },
  { date: 'Di, 18. Nov.', wx: '☀ 13 °C · 8 km/h', place: 'Sportplatz Nord', n: 11, dist: 60, best: '7,88 Max' }
]

/** Laeufe, die das Zielgeraet gemessen hat (Platzhalter) */
export const demoRuns: { t: number; u: string | null }[] = [
  { t: 8.12, u: null }, { t: 7.92, u: null }, { t: 8.57, u: null }, { t: 9.03, u: null }
]
