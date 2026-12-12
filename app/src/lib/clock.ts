// Uhrenabgleich zwischen zwei Handys nach dem NTP-Prinzip.
// Zielgeraet schickt ping (t0, eigene Uhr), Startgeraet antwortet mit t1 (seine Uhr), Antwort kommt bei t2 an.
// offset = Startuhr - Zieluhr. Fehler hoechstens rtt/2, darum zaehlen die schnellsten Runden.

export type Sample = { rtt: number; offset: number }

/** Hochaufloesende Uhr in Millisekunden seit 1970 */
export const now = () => performance.timeOrigin + performance.now()

export function sample(t0: number, t1: number, t2: number): Sample {
  const rtt = t2 - t0
  return { rtt, offset: t1 - (t0 + t2) / 2 }
}

/** Schaetzung aus mehreren Runden: Median der Offsets der schnellsten Runden, Fehlerschranke = halbe Laufzeit */
export function estimate(samples: Sample[]): { offset: number; err: number } | null {
  const ok = samples.filter(s => isFinite(s.rtt) && s.rtt >= 0)
  if (!ok.length) return null
  const sorted = [...ok].sort((a, b) => a.rtt - b.rtt)
  const fast = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.3)))
  const offs = fast.map(s => s.offset).sort((a, b) => a - b)
  const mid = offs.length >> 1
  const offset = offs.length % 2 ? offs[mid] : (offs[mid - 1] + offs[mid]) / 2
  return { offset, err: fast[fast.length - 1].rtt / 2 }
}
