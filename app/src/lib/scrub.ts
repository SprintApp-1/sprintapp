// Ticket 24: feines Spulen im Zeitstrahl. Reine Rechnungen ohne DOM, getestet in scrub.test.ts.
import type { Line } from './line'

/** Bilder pro Sekunde aus den Zeitstempeln (ms); ohne genug Bilder 30 */
export function fpsOf(times: number[]): number {
  if (times.length < 2) return 30
  const span = times[times.length - 1] - times[0]
  return span > 0 ? (times.length - 1) / (span / 1000) : 30
}

/** Halbe Breite des Feinreglers in Bildern: etwa 1 s nach jeder Seite, mindestens 5 Bilder */
export const fineHalf = (fps: number) => Math.max(5, Math.round(fps))

/** Erstes Bild des Feinreglers, so dass Bild k moeglichst in der Mitte liegt und das Fenster im Lauf bleibt */
export function fineStart(k: number, n: number, half: number): number {
  const width = 2 * half
  if (n - 1 <= width) return 0
  return Math.min(n - 1 - width, Math.max(0, k - half))
}

/** Aenderung einer Zeit in Sekunden mit Vorzeichen, z. B. „−0,03“, „+0,10“, „±0,00“ */
export function fmtDelta(ms: number): string {
  const h = Math.round(ms / 10)
  const s = (Math.abs(h) / 100).toFixed(2).replace('.', ',')
  return h === 0 ? '±0,00' : (h < 0 ? '−' : '+') + s
}

export type Crop = { sx: number; sy: number; sw: number; sh: number; ow: number; oh: number }

/**
 * Ausschnitt um die Ziellinie in voller Aufloesung (Lupe). line in 0..1 des Videobilds, vw/vh in Pixeln.
 * Rand um die Linie: 12 % der kurzen Bildseite. Ausgabe hoechstens maxSide Pixel an der langen Seite.
 */
export function cropAround(line: Line, vw: number, vh: number, maxSide = 640): Crop {
  const pad = 0.12 * Math.min(vw, vh)
  const x0 = Math.max(0, Math.min(line.x1, line.x2) * vw - pad), x1 = Math.min(vw, Math.max(line.x1, line.x2) * vw + pad)
  const y0 = Math.max(0, Math.min(line.y1, line.y2) * vh - pad), y1 = Math.min(vh, Math.max(line.y1, line.y2) * vh + pad)
  const sx = Math.floor(x0), sy = Math.floor(y0)
  const sw = Math.max(1, Math.ceil(x1) - sx), sh = Math.max(1, Math.ceil(y1) - sy)
  const f = Math.min(1, maxSide / Math.max(sw, sh))
  return { sx, sy, sw, sh, ow: Math.max(1, Math.round(sw * f)), oh: Math.max(1, Math.round(sh * f)) }
}

/** Linie (0..1 im Videobild) in Koordinaten des Ausschnitts (0..1 im Ausschnitt) */
export function lineInCrop(line: Line, c: Crop, vw: number, vh: number): Line {
  const x = (v: number) => (v * vw - c.sx) / c.sw, y = (v: number) => (v * vh - c.sy) / c.sh
  return { x1: x(line.x1), y1: y(line.y1), x2: x(line.x2), y2: y(line.y2) }
}
