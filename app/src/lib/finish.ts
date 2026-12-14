import type { Frame } from './camera'
import { StripDetector } from './strip'
import { stripIndices, type Line } from './line'

/**
 * Zielerkennung. Bekommt Startzeit, Ziellinie (0..1 im Videobild, beliebiger Winkel) und jedes Kamerabild
 * und meldet den Zeitpunkt (Geraeteuhr) des ersten Zieleinlaufs. Alle weiteren Zeiten setzt man auf dem Zeitstrahl.
 */
export interface FinishDetector {
  start(t0: number, line: Line, onFinish: (t: number) => void): void
  frame(f: Frame): void
  stop(): void
}

const W = 64, H = 36

/** Streifen um die Ziellinie: Bild verkleinern, 3 Pixel breiten Streifen entlang der Linie an StripDetector geben */
export class FirstCrossingDetector implements FinishDetector {
  private det: StripDetector | null = null
  private cb: ((t: number) => void) | null = null
  private idx: Int32Array = new Int32Array(0)
  private ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true })!

  constructor(private minMs: number) {}

  start(t0: number, line: Line, onFinish: (t: number) => void) {
    this.det = new StripDetector(t0, { minMs: this.minMs })
    this.cb = onFinish
    this.idx = stripIndices(line, W, H)
  }

  frame(f: Frame) {
    if (!this.det || this.det.done) return
    this.ctx.drawImage(f.img, 0, 0, W, H)
    const px = this.ctx.getImageData(0, 0, W, H).data
    const gray = new Uint8Array(this.idx.length)
    for (let i = 0; i < gray.length; i++) { const p = this.idx[i] * 4; gray[i] = (px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) >> 8 }
    const t = this.det.feed(f.t, gray)
    if (t !== null) { this.cb?.(t); this.stop() }
  }

  stop() { this.cb = null }
}

/** Mindestzeit fuer eine Distanz: schneller als 12 m/s laeuft niemand im Schnitt */
export const minFinishMs = (meters: number) => (meters / 12) * 1000
