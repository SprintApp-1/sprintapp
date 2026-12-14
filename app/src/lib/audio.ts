// Ticket 22: Ton fuer Start und Allein-Modus.
// Kommandos und Schuss kommen als feste Audiodateien mit der App (public/sounds, auch offline im Cache).
// Abgespielt wird ueber Web Audio auf voller Lautstaerke, damit der Schuss sofort und messbar kommt.
// Wer will, nimmt „On your marks“ und „Set“ mit der eigenen Stimme auf (bleibt nur auf dem Handy).
import { load, save } from './dom'

export type Cmd = 'marks' | 'set'
type Sound = Cmd | 'shot'

const FILES: Record<Sound, string> = { marks: '/sounds/marks.wav', set: '/sounds/set.wav', shot: '/sounds/shot.wav' }
const TEXT: Record<Cmd, string> = { marks: 'On your marks', set: 'Set' }
const OWN = 'sprintapp.voice.'   // eigene Aufnahme als Data-URL

let ac: AudioContext | undefined
const buffers = new Map<string, AudioBuffer>()
let loading: Promise<void> | null = null

export function actx() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!ac) {
    // iPhone: als Medien-Ton abspielen, damit der Stummschalter die Kommandos nicht verschluckt (Safari 16.4+)
    const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (s) try { s.type = 'playback' } catch { /* egal */ }
    ac = new AC()
  }
  if (ac.state === 'suspended') void ac.resume()
  return ac
}

async function decode(url: string) {
  const r = await fetch(url)
  if (!r.ok) throw new Error('Ton fehlt: ' + url)
  return actx().decodeAudioData(await r.arrayBuffer())
}

/** Alle Toene laden (beim Oeffnen von Start und Allein), eigene Stimme bevorzugt */
export function preloadSounds(): Promise<void> {
  loading ??= (async () => {
    await Promise.all((Object.keys(FILES) as Sound[]).map(async k => {
      try { buffers.set(k, await decode(FILES[k])) } catch { /* dann Ersatz */ }
    }))
    await Promise.all((['marks', 'set'] as Cmd[]).map(loadOwn))
  })().finally(() => { loading = null })
  return loading
}

async function loadOwn(c: Cmd) {
  const url = load<string | null>(OWN + c, null)
  if (!url) { buffers.delete('own.' + c); return }
  try { buffers.set('own.' + c, trim(await decode(url))) } catch { buffers.delete('own.' + c) }
}

/** Eigene Aufnahme: Stille am Anfang weg, auf volle Lautstaerke bringen */
function trim(b: AudioBuffer) {
  const d = b.getChannelData(0)
  let peak = 0
  for (const x of d) peak = Math.max(peak, Math.abs(x))
  if (peak < 0.01) return b
  let i = 0
  while (i < d.length && Math.abs(d[i]) < peak * 0.08) i++
  const from = Math.max(0, i - Math.round(b.sampleRate * 0.03))
  const out = actx().createBuffer(1, d.length - from, b.sampleRate)
  const o = out.getChannelData(0), g = 0.98 / peak
  for (let j = 0; j < o.length; j++) o[j] = d[from + j] * g
  return out
}

function play(key: string) {
  const b = buffers.get(key)
  if (!b) return false
  try {
    const c = actx(), src = c.createBufferSource()
    src.buffer = b
    src.connect(c.destination)
    src.start()
    return true
  } catch { return false }
}

/**
 * iPhone mit aelterem iOS: Web Audio ist bei Stummschalter stumm. Eine stumme Endlos-Datei ueber
 * ein Audio-Element schaltet die Wiedergabe auf „Medien“, dann ist auch Web Audio zu hoeren.
 */
let keepAlive: HTMLAudioElement | null = null
function silentWav() {
  const sr = 8000, n = sr / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true)
  v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

/** Bei einem Tippen aufrufen: Ton freischalten (iOS) und Toene laden */
export function unlockAudio() {
  actx()
  void preloadSounds()
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    try {
      keepAlive ??= Object.assign(new Audio(silentWav()), { loop: true })
      keepAlive.setAttribute('playsinline', '')
      void keepAlive.play().catch(() => {})
    } catch { /* egal */ }
  }
  // Sprachausgabe als Ersatz braucht auf iOS ebenfalls einen ersten Aufruf aus dem Tippen
  const s = window.speechSynthesis
  if (s && !buffers.has('marks')) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; s.speak(u) }
}
/** Beim Verlassen von Start oder Allein */
export function releaseAudio() { keepAlive?.pause() }

export function beep(f: number, d: number, vol = 0.5) {
  try {
    const c = actx(), t = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.type = 'square'
    o.frequency.value = f
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + d)
    o.connect(g).connect(c.destination)
    o.start(t); o.stop(t + d + 0.05)
  } catch { /* kein Audio */ }
}

/** Startschuss. Der Knall beginnt genau mit dem ersten Abtastwert der Datei. */
export function gunshot() {
  if (play('shot')) return
  // Ersatz, falls die Datei (noch) nicht geladen ist: erzeugter Knall, so laut es geht
  try {
    const c = actx(), t = c.currentTime, sr = c.sampleRate, len = Math.floor(sr * 0.5)
    const buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      const x = i / sr
      d[i] = Math.tanh(3 * (Math.random() * 2 - 1) * (Math.exp(-x / 0.008) + 0.55 * Math.exp(-x / 0.06) + 0.18 * Math.exp(-x / 0.3)))
    }
    const n = c.createBufferSource(); n.buffer = buf
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400
    n.connect(hp).connect(c.destination)
    n.start(t)
  } catch { /* kein Audio */ }
}

/** Kommando ansagen: eigene Aufnahme, sonst feste Datei, sonst Sprachausgabe des Handys, sonst Piepton */
export function command(c: Cmd) {
  if (play('own.' + c) || play(c)) return
  const s = window.speechSynthesis
  if (!s) { beep(c === 'marks' ? 440 : 660, 0.25); return }
  s.cancel()
  const u = new SpeechSynthesisUtterance(TEXT[c])
  u.lang = 'en-GB'; u.rate = 0.9; u.volume = 1
  const v = s.getVoices().find(x => x.lang === 'en-GB') || s.getVoices().find(x => x.lang.startsWith('en'))
  if (v) u.voice = v
  else beep(c === 'marks' ? 440 : 660, 0.25)
  s.speak(u)
}

/** Ton testen: On your marks, Set, Schuss nacheinander */
export function testSound() {
  unlockAudio()
  const ts = [0, 1600, 2800].map((ms, i) => window.setTimeout(() => {
    if (i === 0) command('marks'); else if (i === 1) command('set'); else gunshot()
  }, ms + 150))
  return () => ts.forEach(clearTimeout)
}

// ---------- Eigene Stimme ----------
export const hasOwnVoice = (c: Cmd) => !!load<string | null>(OWN + c, null)

/** Kommando einsprechen (max. 3 s). Gibt false zurueck, wenn das Handy nicht aufnehmen kann. */
export async function recordOwn(c: Cmd, ms = 2500): Promise<boolean> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return false
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } })
  try {
    const rec = new MediaRecorder(stream)
    const parts: Blob[] = []
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    const done = new Promise<void>(r => { rec.onstop = () => r() })
    rec.start()
    await new Promise(r => setTimeout(r, Math.min(ms, 3000)))
    rec.stop()
    await done
    const blob = new Blob(parts, { type: rec.mimeType || parts[0]?.type })
    const url = await new Promise<string>((ok, fail) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => fail(f.error); f.readAsDataURL(blob) })
    save(OWN + c, url)
    await loadOwn(c)
    return true
  } finally { stream.getTracks().forEach(t => t.stop()) }
}
export async function clearOwn(c: Cmd) { save(OWN + c, null); await loadOwn(c) }
export const playOwn = (c: Cmd) => { unlockAudio(); return play('own.' + c) }
