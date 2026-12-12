// Aufruf: node app/src/lib/clock.test.ts
import { sample, estimate } from './clock.ts'
import assert from 'node:assert/strict'

// Startuhr geht 1234 ms vor. Laufzeiten zufaellig und unsymmetrisch, einige Ausreisser.
const trueOffset = 1234
let worst = 0
for (let run = 0; run < 200; run++) {
  const samples = []
  for (let i = 0; i < 12; i++) {
    const up = 20 + Math.random() * (i % 4 === 0 ? 400 : 40)
    const down = 20 + Math.random() * (i % 5 === 0 ? 400 : 40)
    const t0 = 1000 * i
    const t1 = t0 + up + trueOffset
    const t2 = t0 + up + down
    samples.push(sample(t0, t1, t2))
  }
  const e = estimate(samples)!
  const diff = Math.abs(e.offset - trueOffset)
  assert.ok(diff <= e.err + 1e-9, `Fehler ${diff} groesser als Schranke ${e.err}`)
  worst = Math.max(worst, diff)
}
assert.equal(estimate([]), null)
console.log('clock ok, groesster Fehler', worst.toFixed(1), 'ms')
