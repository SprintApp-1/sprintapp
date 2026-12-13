// Wind laengs der Bahn (Ticket 14) und windbereinigte Zeit (Ticket 15). Reine Funktionen, ohne DOM.

export type Ground = 'dry' | 'damp' | 'wet' | 'frost'
export const GROUNDS: [Ground, string][] = [['dry', 'trocken'], ['damp', 'feucht'], ['wet', 'nass'], ['frost', 'Frost']]
export const groundName = (g: string | null | undefined) => GROUNDS.find(x => x[0] === g)?.[1] ?? ''

/**
 * Windanteil in Laufrichtung in m/s, plus = Rueckenwind. Gleiche Formel wie public.wind_along in 0009.
 * windKmh: Windstaerke in km/h, windDir: woher der Wind kommt (Grad), bearing: Laufrichtung (Grad).
 */
export function windAlong(windKmh: number, windDir: number, bearing: number) {
  const v = -(windKmh / 3.6) * Math.cos((windDir - bearing) * Math.PI / 180)
  const r = Math.round(v * 10) / 10
  return r === 0 ? 0 : r
}

/** Grenze fuer „ohne Wind“ in der Statistik */
export const CALM = 0.5

const fmt1 = (n: number) => Math.abs(n).toFixed(1).replace('.', ',')
/** „+1,2 m/s Rückenwind“, „−0,8 m/s Gegenwind“, „0,0 m/s windstill“ */
export function windText(w: number | null | undefined) {
  if (w == null) return ''
  if (w === 0) return '0,0 m/s windstill'
  return w > 0 ? `+${fmt1(w)} m/s Rückenwind` : `−${fmt1(w)} m/s Gegenwind`
}
/** Kurz fuer Chips: „+1,2 m/s“ */
export const windShort = (w: number) => (w > 0 ? '+' : w < 0 ? '−' : '') + fmt1(w) + ' m/s'

/** Bodenvorschlag aus Regen der letzten Stunden (mm) und Temperatur */
export function suggestGround(rainMm: number | null | undefined, temp: number | null | undefined): Ground {
  if (temp != null && temp <= 0) return 'frost'
  if (rainMm != null && rainMm >= 1) return 'wet'
  if (rainMm != null && rainMm > 0) return 'damp'
  return 'dry'
}

/**
 * Geschaetzte Zeit bei Windstille (Ticket 15): t0 ≈ t · (1,03 − 0,03 · (1 − w·t/d)²).
 * Bei Kurvenstrecken (200 m) wirkt der Wind nur auf etwa die Haelfte, darum halber Effekt.
 */
export function stillAirTime(t: number, wind: number, distance: number, curve = distance >= 150) {
  if (!wind || !(t > 0) || !(distance > 0)) return t
  const full = t * (1.03 - 0.03 * (1 - wind * t / distance) ** 2)
  return curve ? t + (full - t) / 2 : full
}

/** Filter der Statistik: Rueckenwind / Gegenwind / ohne Wind (±0,5 m/s) */
export type WindFilter = '' | 'tail' | 'head' | 'calm'
export function windMatches(w: number | null | undefined, f: WindFilter) {
  if (!f) return true
  if (w == null) return false
  if (f === 'calm') return Math.abs(w) <= CALM
  return f === 'tail' ? w > CALM : w < -CALM
}
