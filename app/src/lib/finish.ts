import type { Frame } from './camera'
import { StripDetector } from './strip'

/**
 * Zielerkennung. Bekommt Startzeit, Position der Ziellinie (0..1 der Bildbreite) und jedes Kamerabild
 * und meldet den Zeitpunkt (Geraeteuhr) des ersten Zieleinlaufs. Alle weiteren Zeiten setzt man auf dem Zeitstrahl.
 */
export interface FinishDetector {
  start(t0: number, lineX: number, onFinish: (t: number) => void): void
  frame(f: Frame): void
  stop(): void
}

const W = 64, H = 36

/** Streifen um die Ziellinie: Bild verkleinern, 3 Spalten Graustufen an StripDetector geben */
export class FirstCrossingDetector implements FinishDetector {
  private det: StripDetector | null = null
  private cb: ((t: number) => void) | null = null
  private x = 0
  private ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true })!

  constructor(private minMs: number) {}

  start(t0: number, lineX: number, onFinish: (t: number) => void) {
    this.det = new StripDetector(t0, { minMs: this.minMs })
    this.cb = onFinish
    this.x = Math.min(W - 2, Math.max(1, Math.round(lineX * W)))
  }

  frame(f: Frame) {
    if (!this.det || this.det.done) return
    this.ctx.drawImage(f.img, 0, 0, W, H)
    const px = this.ctx.getImageData(this.x - 1, 0, 3, H).data
    const gray = new Uint8Array(3 * H)
    for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8
    const t = this.det.feed(f.t, gray)
    if (t !== null) { this.cb?.(t); this.stop() }
  }

  stop() { this.cb = null }
}

/** Mindestzeit fuer eine Distanz: schneller als 12 m/s laeuft niemand im Schnitt */
export const minFinishMs = (meters: number) => (meters / 12) * 1000
