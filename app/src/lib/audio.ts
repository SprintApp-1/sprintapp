// Toene fuer das Startgeraet: Signaltoene und Pistolenschuss, alles erzeugt, nichts nachzuladen
let ac: AudioContext | undefined

export function actx() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  ac = ac || new AC()
  if (ac.state === 'suspended') void ac.resume()
  return ac
}

export function beep(f: number, d: number) {
  try {
    const c = actx(), t = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.frequency.value = f
    g.gain.setValueAtTime(0.15, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + d)
    o.connect(g).connect(c.destination)
    o.start(t); o.stop(t + d + 0.05)
  } catch { /* kein Audio */ }
}

/** Knall aus Rauschen plus tiefer Druckwelle */
export function gunshot() {
  try {
    const c = actx(), t = c.currentTime, sr = c.sampleRate, len = Math.floor(sr * 0.4)
    const buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      const x = i / len
      d[i] = (Math.random() * 2 - 1) * (Math.pow(1 - x, 8) * 0.9 + Math.pow(1 - x, 2) * 0.1)
    }
    const n = c.createBufferSource(); n.buffer = buf
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320
    const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 2200; pk.Q.value = 0.8; pk.gain.value = 8
    const ng = c.createGain(); ng.gain.setValueAtTime(1, t)
    n.connect(hp).connect(pk).connect(ng).connect(c.destination)
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16)
    og.gain.setValueAtTime(0.85, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.26)
    o.connect(og).connect(c.destination)
    n.start(t); o.start(t); o.stop(t + 0.3)
  } catch { /* kein Audio */ }
}

/** iOS spricht nur, wenn die erste Ansage aus einem Tippen kommt: stumme Ansage zum Freischalten */
export function unlockSpeech() {
  actx()
  const s = window.speechSynthesis
  if (!s) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  s.speak(u)
}

/** Kommando ansagen (englisch wie im Wettkampf). Ohne Sprachausgabe gibt es einen Piepton. */
export function say(text: string, fallbackHz: number) {
  const s = window.speechSynthesis
  if (!s) { beep(fallbackHz, 0.2); return }
  s.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-GB'
  u.rate = 0.9
  const v = s.getVoices().find(x => x.lang === 'en-GB') || s.getVoices().find(x => x.lang.startsWith('en'))
  if (v) u.voice = v
  else if (!s.getVoices().length) beep(fallbackHz, 0.2)
  s.speak(u)
}
