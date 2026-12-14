import type { Frame } from './camera'

// Nimmt einen Lauf auf: jedes Bild als kleines JPEG mit exaktem Zeitstempel (fuer den Zeitstrahl)
// und parallel ein normales Video (zum optionalen Speichern aufs Handy).

export type Shot = { t: number; url: string; w: number; h: number }
const MAX_FRAMES = 2400 // ca. 40 s bei 60 Bildern/s

export class Recorder {
  frames: Shot[] = []
  private pending: Promise<void>[] = []
  private mr: MediaRecorder | null = null
  private chunks: Blob[] = []
  private canvas: OffscreenCanvas | null = null
  private stopped = false
  mime = ''

  constructor(stream: MediaStream | null) {
    if (!stream || typeof MediaRecorder === 'undefined') return
    const types = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    this.mime = types.find(t => MediaRecorder.isTypeSupported(t)) ?? ''
    try {
      this.mr = new MediaRecorder(stream, this.mime ? { mimeType: this.mime, videoBitsPerSecond: 4_000_000 } : undefined)
      this.mr.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data) }
      this.mr.start(1000)
    } catch {
      this.mr = null
    }
  }

  push(f: Frame) {
    if (this.stopped || this.frames.length + this.pending.length >= MAX_FRAMES) { f.img.close(); return }
    const c = (this.canvas ??= new OffscreenCanvas(f.img.width, f.img.height))
    const w = f.img.width, h = f.img.height
    c.getContext('2d')!.drawImage(f.img, 0, 0)
    f.img.close()
    const p = c.convertToBlob({ type: 'image/jpeg', quality: 0.75 })
      .then(b => { this.frames.push({ t: f.t, url: URL.createObjectURL(b), w, h }) })
      .catch(() => {})
    this.pending.push(p)
  }

  async stop() {
    this.stopped = true
    const mr = this.mr
    if (mr && mr.state !== 'inactive') await new Promise<void>(ok => { mr.onstop = () => ok(); mr.stop() })
    await Promise.all(this.pending)
    this.pending = []
    this.frames.sort((a, b) => a.t - b.t)
  }

  /** Video zum Speichern, falls das Handy aufnehmen konnte */
  video(): File | null {
    if (!this.chunks.length) return null
    const type = this.mime.split(';')[0] || this.chunks[0].type || 'video/webm'
    const ext = type.includes('mp4') ? 'mp4' : 'webm'
    const d = new Date()
    const name = `sprint-${d.toISOString().slice(0, 10)}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.${ext}`
    return new File(this.chunks, name, { type })
  }

  dispose() {
    this.stopped = true
    if (this.mr && this.mr.state !== 'inactive') this.mr.stop()
    this.frames.forEach(f => URL.revokeObjectURL(f.url))
    this.frames = []
    this.chunks = []
  }
}

/** Video aufs Handy: iPhone/Android ueber Teilen (z. B. „Video sichern“), sonst Download */
export async function saveVideo(file: File) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: 'Sprint' }); return 'shared' } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return 'downloaded'
}
