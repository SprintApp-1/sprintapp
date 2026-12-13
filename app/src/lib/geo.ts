// Geometrie auf der Karte (Ticket 13): Abstaende, Laufrichtung, Laenge einer Strecke

export type LatLon = [number, number]

const R = 6371008.8
const rad = (d: number) => d * Math.PI / 180
const deg = (r: number) => r * 180 / Math.PI

/** Abstand zweier Punkte in Metern */
export function distanceM(a: LatLon, b: LatLon) {
  const dLa = rad(b[0] - a[0]), dLo = rad(b[1] - a[1])
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLo / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Richtung von a nach b in Grad, 0 = Nord, im Uhrzeigersinn (wie in 0008_tracks.sql) */
export function bearingDeg(a: LatLon, b: LatLon) {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]))
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]))
  return Math.round(((deg(Math.atan2(y, x)) + 360) % 360) * 10) / 10 % 360
}

const DIRS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW']
/** Himmelsrichtung wie „NO“ */
export const compass = (b: number) => DIRS[Math.round(((b % 360) + 360) % 360 / 45) % 8]

export type TrackPoints = { start: LatLon; curve: LatLon | null; finish: LatLon }

/** Laufrichtung, die fuer den Wind zaehlt: Start -> Ziel, bei Kurve die Zielgerade */
export const runBearing = (p: TrackPoints) => bearingDeg(p.curve ?? p.start, p.finish)

/**
 * Laenge der Strecke auf der Karte. Bei einer Kurve liegen Start und Kurvenausgang
 * gegenueber auf dem Halbkreis: Bogen = Pi/2 * Luftlinie, dazu die Zielgerade.
 */
export function mapLength(p: TrackPoints) {
  if (!p.curve) return distanceM(p.start, p.finish)
  return Math.PI / 2 * distanceM(p.start, p.curve) + distanceM(p.curve, p.finish)
}

/** Abweichung der Karte von der Distanz, z. B. 0.12 = 12 % */
export const deviation = (p: TrackPoints, dist: number) => Math.abs(mapLength(p) - dist) / dist
