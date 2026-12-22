// Ticket 26: welche nicht gespeicherten Laeufe bleiben. Rein, getestet in runs.test.ts.

/** So viele Bilder duerfen zurueckgelegte Laeufe zusammen im Arbeitsspeicher halten */
export const PARKED_FRAMES = 1200

/** Wie viele der aeltesten Laeufe ihre Bilder abgeben muessen. frames: aeltester zuerst; der neueste behaelt sie immer. */
export function stripCount(frames: number[], max = PARKED_FRAMES): number {
  let sum = frames.reduce((a, b) => a + b, 0), n = 0
  while (n < frames.length - 1 && sum > max) sum -= frames[n++]
  return n
}

/** Laeuft noch ein Lauf und es faellt ein neuer Schuss: behalten, wenn schon jemand im Ziel sein kann (sonst Fehlstart) */
export const worthKeeping = (elapsedMs: number, minFinish: number, finished: boolean) => finished || elapsedMs >= minFinish
