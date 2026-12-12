import type { Frame } from './camera'
import { now } from './clock'

/**
 * Zielerkennung. Bekommt den Startzeitpunkt und alle Kamerabilder mit Zeitstempel
 * und meldet Zieldurchgaenge (Zeitpunkt in der Geraeteuhr).
 * Erste Umsetzung: Tippen. Die automatische Erkennung (Ticket 09) implementiert dieselbe Schnittstelle
 * und nutzt lineX (Position der Ziellinie, 0..1 der Bildbreite).
 */
export interface FinishDetector {
  start(t0: number, lineX: number, onFinish: (t: number) => void): void
  frame(f: Frame): void
  stop(): void
}

export class TapDetector implements FinishDetector {
  private cb: ((t: number) => void) | null = null
  start(_t0: number, _lineX: number, onFinish: (t: number) => void) { this.cb = onFinish }
  frame() {}
  stop() { this.cb = null }
  tap() { this.cb?.(now()) }
}

export type Snap = { t: number; url: string }

/**
 * Haelt die letzten Bilder im Speicher. Nach einem Zieldurchgang werden die Bilder um diesen
 * Zeitpunkt als JPEG gesichert, damit man die Zeit danach Bild fuer Bild pruefen kann.
 */
export class FrameBuffer {
  private frames: Frame[] = []
  private waiting: { t: number; done: (s: Snap[]) => void }[] = []

  constructor(private keepMs = 1200, private before = 700, private after = 400) {}

  push(f: Frame) {
    this.frames.push(f)
    for (const w of [...this.waiting]) {
      if (f.t >= w.t + this.after) {
        this.waiting.splice(this.waiting.indexOf(w), 1)
        void this.snapshot(w.t).then(w.done)
      }
    }
    const limit = f.t - Math.max(this.keepMs, this.before + 100)
    while (this.frames.length && this.frames[0].t < limit && !this.waiting.some(w => this.frames[0].t >= w.t - this.before)) {
      this.frames.shift()!.img.close()
    }
  }

  /** Bilder rund um t sichern, sobald genug Bilder danach da sind */
  around(t: number): Promise<Snap[]> {
    return new Promise(done => this.waiting.push({ t, done }))
  }

  /** Laufende Sicherungen sofort abschliessen (z. B. am Laufende) */
  flush() {
    const w = this.waiting.splice(0)
    w.forEach(x => void this.snapshot(x.t).then(x.done))
  }

  private async snapshot(t: number): Promise<Snap[]> {
    const sel = this.frames.filter(f => f.t >= t - this.before && f.t <= t + this.after)
    const out: Snap[] = []
    for (const f of sel) {
      const c = new OffscreenCanvas(f.img.width, f.img.height)
      c.getContext('2d')!.drawImage(f.img, 0, 0)
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 })
      out.push({ t: f.t, url: URL.createObjectURL(blob) })
    }
    return out
  }

  clear() {
    this.flush()
    this.frames.forEach(f => f.img.close())
    this.frames = []
  }
}
