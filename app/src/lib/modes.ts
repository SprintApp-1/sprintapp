// Ticket 21: Art der Session. Normaler Sprint, Start ueben (bis 60 m, eigene Bestzeiten) oder Staffel 4 x 100 m.
export type Kind = 'sprint' | 'start' | 'relay'
export const KIND_NAMES: [Kind, string][] = [['sprint', 'Sprint'], ['start', 'Start üben'], ['relay', 'Staffel 4×100']]
export const START_DISTS = [10, 20, 30, 40, 50, 60]
export const RELAY_DIST = 400

/**
 * Distanz fuer Bestzeiten und Statistik: Start-Uebungen zaehlen getrennt, darum negativ
 * (−30 heisst „Start 30 m“, fmtM zeigt es so an). Normale Sessions behalten ihre Distanz.
 */
export const statDist = (s: { distance: number; kind?: Kind | null }) => s.kind === 'start' ? -Math.abs(s.distance) : s.distance

/** Reihenfolge der Distanzen: 60, 100, 200 m zuerst, dann weitere, Start-Uebungen am Ende */
export function distOrder(a: number, b: number) {
  const main = (x: number) => [60, 100, 200].indexOf(x)
  const ka = main(a) >= 0 ? 0 : a > 0 ? 1 : 2, kb = main(b) >= 0 ? 0 : b > 0 ? 1 : 2
  if (ka !== kb) return ka - kb
  return ka === 0 ? main(a) - main(b) : Math.abs(a) - Math.abs(b)
}

/** Teilzeiten der vier Laeufer aus den drei Wechseln (Zeit seit dem Schuss) und der Gesamtzeit */
export function relayLegs(total: number, exchanges: readonly number[] | null | undefined): number[] | null {
  if (!exchanges || exchanges.length !== 3) return null
  const pts = [0, ...exchanges, total]
  const legs = pts.slice(1).map((t, i) => Math.round((t - pts[i]) * 100) / 100)
  return legs.every(x => x > 0) ? legs : null
}
