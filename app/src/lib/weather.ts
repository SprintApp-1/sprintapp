// Ort und Wetter zum Standort. Open-Meteo und BigDataCloud brauchen keinen Schluessel.

/** wind in km/h, windDir = woher der Wind kommt, rain3h = Regen der letzten 3 Stunden in mm, src = woher die Werte stammen */
export type Weather = { temp: number; wind: number; windDir: number; precip: number; code: number; rain3h?: number; src?: 'live' | 'archive' | 'hand' }
export type Spot = { place: string; lat: number; lon: number; weather: Weather | null }

export function position(): Promise<GeolocationPosition> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) { fail(new Error('Kein Standort verfügbar')); return }
    navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 })
  })
}

const HOURLY = 'temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m'
type Hourly = { time: string[]; temperature_2m: number[]; precipitation: number[]; weather_code: number[]; wind_speed_10m: number[]; wind_direction_10m: number[] }

/** Wetter jetzt, mit Regen der letzten drei Stunden (fuer den Bodenvorschlag) */
export async function weatherAt(lat: number, lon: number): Promise<Weather> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m&hourly=precipitation&past_hours=3&forecast_hours=1&wind_speed_unit=kmh'
  const r = await fetch(u)
  if (!r.ok) throw new Error('Wetter nicht abrufbar')
  const j = await r.json()
  const c = j.current
  const h = j.hourly as { time?: string[]; precipitation?: number[] } | undefined
  let rain3h: number | undefined
  if (h?.time && h.precipitation && typeof c.time === 'string') {
    // Stunden, die schon vorbei sind (gleiche Zeitzone wie current.time)
    rain3h = round1(h.time.reduce((a, t, i) => t <= c.time ? a + (h.precipitation![i] ?? 0) : a, 0))
  }
  return { temp: c.temperature_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m, precip: c.precipitation, code: c.weather_code, rain3h, src: 'live' }
}

const round1 = (n: number) => Math.round(n * 10) / 10
const pad = (n: number) => String(n).padStart(2, '0')
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Aus stuendlichen Werten die Stunde zu einem Zeitpunkt (Ortszeit) waehlen */
export function pickHour(h: Hourly, at: Date): Weather | null {
  const r = new Date(at.getTime() + 30 * 60 * 1000) // auf volle Stunde runden
  const key = `${day(r)}T${pad(r.getHours())}:00`
  const i = h.time.indexOf(key)
  if (i < 0 || h.temperature_2m[i] == null) return null
  const rain3h = round1([i - 2, i - 1, i].reduce((a, k) => a + (k >= 0 ? h.precipitation[k] ?? 0 : 0), 0))
  return { temp: h.temperature_2m[i], wind: h.wind_speed_10m[i], windDir: h.wind_direction_10m[i], precip: h.precipitation[i] ?? 0, code: h.weather_code[i], rain3h, src: 'archive' }
}

/**
 * Wetter zu Datum und Uhrzeit (nachgetragene und offline aufgenommene Sessions).
 * Die letzten gut zwei Monate liefert die Vorhersage-API, aeltere Tage das Open-Meteo-Archiv.
 */
export async function weatherAtTime(lat: number, lon: number, at: Date): Promise<Weather> {
  const prev = new Date(at); prev.setDate(prev.getDate() - 1)
  const recent = Date.now() - at.getTime() < 80 * 24 * 3600 * 1000
  const base = recent ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive'
  const u = `${base}?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=${HOURLY}` +
    `&start_date=${day(prev)}&end_date=${day(at)}&timezone=auto&wind_speed_unit=kmh`
  const r = await fetch(u)
  if (!r.ok) throw new Error('Wetter für dieses Datum nicht abrufbar')
  const w = pickHour((await r.json()).hourly as Hourly, at)
  if (!w) throw new Error('Wetter für dieses Datum nicht abrufbar')
  return w
}

export async function placeAt(lat: number, lon: number): Promise<string> {
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=de`)
    const j = await r.json()
    return j.locality || j.city || j.principalSubdivision || ''
  } catch {
    return ''
  }
}

let cached: Promise<Spot> | null = null
/** Standort, Ort und Wetter einmal pro App-Start ermitteln */
export function currentSpot(): Promise<Spot> {
  cached ??= (async () => {
    const p = await position()
    const { latitude: lat, longitude: lon } = p.coords
    const [weather, place] = await Promise.all([weatherAt(lat, lon).catch(() => null), placeAt(lat, lon)])
    return { place: place || `${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat, lon, weather }
  })()
  cached.catch(() => { cached = null })
  return cached
}

/** WMO-Wettercode grob als Symbol */
export function icon(w: Weather) {
  if (w.precip > 0 || (w.code >= 51 && w.code <= 99)) return w.code >= 71 && w.code <= 77 ? '❄' : '🌧'
  if (w.code >= 45 && w.code <= 48) return '🌫'
  if (w.code >= 2) return '☁'
  return '☀'
}

export function weatherText(w: Weather | null | undefined, long = false) {
  if (!w) return 'Wetter unbekannt'
  const base = `${icon(w)} ${Math.round(w.temp)} °C · ${long ? 'Wind ' : ''}${Math.round(w.wind)} km/h`
  return long ? base + (w.precip > 0 ? ' · nass' : ' · trocken') : base
}
