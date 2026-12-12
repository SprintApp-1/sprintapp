// Erkennung des ersten Zieleinlaufs: beobachtet einen schmalen Streifen um die Ziellinie.
// Reine Logik ohne Browser-APIs, damit sie sich testen laesst (strip.test.ts).

export type StripOptions = {
  /** Vorher wird nichts erkannt (ms nach dem Schuss) */
  minMs: number
  /** Ab dieser Helligkeitsdifferenz (0..255) gilt ein Pixel als veraendert */
  pixelDiff?: number
  /** Anteil veraenderter Pixel im Streifen, ab dem jemand auf der Linie ist */
  coverage?: number
  /** So viele Bilder hintereinander muessen ueber der Schwelle liegen */
  confirm?: number
}

export class StripDetector {
  private bg: Float32Array | null = null
  private hits: number[] = []
  done = false
  private readonly pixelDiff: number
  private readonly coverage: number
  private readonly confirm: number
  private readonly t0: number
  private readonly o: StripOptions

  constructor(t0: number, o: StripOptions) {
    this.t0 = t0
    this.o = o
    this.pixelDiff = o.pixelDiff ?? 28
    this.coverage = o.coverage ?? 0.18
    this.confirm = o.confirm ?? 2
  }

  /** Graustufen des Streifens eines Bilds; liefert den Zeitpunkt des ersten Einlaufs oder null */
  feed(t: number, gray: ArrayLike<number>): number | null {
    if (this.done) return null
    if (!this.bg || this.bg.length !== gray.length) { this.bg = Float32Array.from(gray); return null }
    const bg = this.bg
    let changed = 0
    for (let i = 0; i < gray.length; i++) if (Math.abs(gray[i] - bg[i]) > this.pixelDiff) changed++
    const frac = changed / gray.length
    const early = t < this.t0 + this.o.minMs
    if (!early && frac >= this.coverage) {
      this.hits.push(t)
      if (this.hits.length >= this.confirm) { this.done = true; return this.hits[0] }
      return null
    }
    this.hits = []
    // Hintergrund langsam nachfuehren (Licht, Wolken), vor der Mindestzeit schneller
    const a = early ? 0.2 : 0.05
    for (let i = 0; i < gray.length; i++) bg[i] += (gray[i] - bg[i]) * a
    return null
  }
}
