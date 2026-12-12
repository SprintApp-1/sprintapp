// Ort und Wetter zum Standort. Open-Meteo und BigDataCloud brauchen keinen Schluessel.

export type Weather = { temp: number; wind: number; windDir: number; precip: number; code: number }
export type Spot = { place: string; lat: number; lon: number; weather: Weather | null }

export function position(): Promise<GeolocationPosition> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) { fail(new Error('Kein Standort verfügbar')); return }
    navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 })
  })
}

export async function weatherAt(lat: number, lon: number): Promise<Weather> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh'
  const r = await fetch(u)
  if (!r.ok) throw new Error('Wetter nicht abrufbar')
  const c = (await r.json()).current
  return { temp: c.temperature_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m, precip: c.precipitation, code: c.weather_code }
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
