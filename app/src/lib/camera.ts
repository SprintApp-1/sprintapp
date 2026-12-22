// Rueckkamera am Zielgeraet. Liefert jedes Bild mit Aufnahmezeitpunkt in der Geraeteuhr.

import type { Crop } from './scrub'

/** img: kleines Bild (Erkennung, Zeitstrahl); crop: Ausschnitt um die Ziellinie in voller Aufloesung (Lupe, Ticket 24) */
export type Frame = { t: number; img: ImageBitmap; crop?: ImageBitmap }
type Meta = { captureTime?: number; presentationTime: number }
type RVFC = (cb: (now: number, meta: Meta) => void) => number

export const FRAME_WIDTH = 320

export class Camera {
  private stream: MediaStream | null = null
  private handle = 0
  private grab: ((f: Frame) => void) | null = null
  fps = 0
  /** Ausschnitt fuer die Lupe, nur waehrend eines Laufs gesetzt */
  crop: Crop | null = null

  get mediaStream() { return this.stream }

  constructor(readonly video: HTMLVideoElement) {}

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, frameRate: { ideal: 60 }, width: { ideal: 1280 }, height: { ideal: 720 } }
    })
    this.video.srcObject = this.stream
    this.video.muted = true
    this.video.playsInline = true
    await this.video.play()
    this.fps = this.stream.getVideoTracks()[0]?.getSettings().frameRate ?? 0
    this.loop()
  }

  /** Bilder an f liefern (null = aus). Nur waehrend eines Laufs, das spart Akku. */
  frames(f: ((f: Frame) => void) | null) { this.grab = f }

  private loop() {
    const v = this.video as HTMLVideoElement & { requestVideoFrameCallback?: RVFC }
    if (v.requestVideoFrameCallback) {
      const step = (_: number, meta: Meta) => {
        this.capture(performance.timeOrigin + (meta.captureTime ?? meta.presentationTime))
        this.handle = v.requestVideoFrameCallback!(step)
      }
      this.handle = v.requestVideoFrameCallback(step)
    } else {
      // Ohne Bildzeitstempel: Animationsframe als Naeherung
      const step = () => { this.capture(performance.timeOrigin + performance.now()); this.handle = requestAnimationFrame(step) }
      this.handle = requestAnimationFrame(step)
    }
  }

  private capture(t: number) {
    const g = this.grab
    if (!g || !this.video.videoWidth) return
    const c = this.crop
    const small = createImageBitmap(this.video, { resizeWidth: FRAME_WIDTH, resizeQuality: 'low' })
    const big = c ? createImageBitmap(this.video, c.sx, c.sy, c.sw, c.sh, { resizeWidth: c.ow, resizeHeight: c.oh, resizeQuality: 'medium' }).catch(() => undefined) : Promise.resolve(undefined)
    Promise.all([small, big])
      .then(([img, crop]) => { if (this.grab) g({ t, img, crop }); else { img.close(); crop?.close() } })
      .catch(() => {})
  }

  close() {
    const v = this.video as HTMLVideoElement & { cancelVideoFrameCallback?: (h: number) => void }
    v.cancelVideoFrameCallback?.(this.handle)
    cancelAnimationFrame(this.handle)
    this.grab = null
    this.stream?.getTracks().forEach(t => t.stop())
    this.stream = null
  }
}
