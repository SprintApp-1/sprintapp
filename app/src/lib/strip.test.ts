// Aufruf: node app/src/lib/strip.test.ts
import { StripDetector } from './strip.ts'
import assert from 'node:assert/strict'

const N = 108
const rnd = (a: number) => (Math.random() - 0.5) * a
const background = Array.from({ length: N }, () => 100 + rnd(40))
const frame = (cover: number, light = 0) => background.map((v, i) => (i < cover * N ? 30 : v + light + rnd(8)))

// 30 Bilder/s, Schuss bei t=0, Laeufer ab 7,0 s auf der Linie
let d = new StripDetector(0, { minMs: 5000 })
let found: number | null = null
for (let k = 0; k < 400 && found === null; k++) {
  const t = k * 33.3
  const cover = t >= 7000 ? 0.5 : 0
  // Licht wird langsam heller (Wolke zieht weg)
  found = d.feed(t, frame(cover, t / 400))
}
assert.ok(found !== null && Math.abs(found - 7000) < 34, 'erster Einlauf bei 7,0 s erkannt, war ' + found)

// Bewegung vor der Mindestzeit (Laeufer, der vorbeigeht) loest nicht aus
d = new StripDetector(0, { minMs: 5000 })
found = null
for (let k = 0; k < 140 && found === null; k++) {
  const t = k * 33.3
  found = d.feed(t, frame(t > 2000 && t < 2500 ? 0.6 : 0))
}
assert.equal(found, null)

// Ein einzelnes verrauschtes Bild loest nicht aus
d = new StripDetector(0, { minMs: 0 })
d.feed(0, frame(0))
assert.equal(d.feed(33, frame(0.4)), null)
assert.equal(d.feed(66, frame(0)), null)
assert.equal(d.feed(100, frame(0)), null)
console.log('strip ok')
