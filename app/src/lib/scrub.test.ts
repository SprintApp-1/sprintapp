// Aufruf: node app/src/lib/scrub.test.ts
import assert from 'node:assert/strict'
import { cropAround, fineHalf, fineStart, fmtDelta, fpsOf, lineInCrop } from './scrub.ts'

// Bilder pro Sekunde
assert.equal(Math.round(fpsOf(Array.from({ length: 61 }, (_, i) => 1000 + i * 1000 / 30))), 30)
assert.equal(Math.round(fpsOf(Array.from({ length: 121 }, (_, i) => i * 1000 / 60))), 60)
assert.equal(fpsOf([5]), 30)
assert.equal(fineHalf(30), 30)
assert.equal(fineHalf(2), 5)

// Feinregler-Fenster: Bild in der Mitte, am Rand angeschlagen, kurzer Lauf ab 0
assert.equal(fineStart(100, 500, 30), 70)
assert.equal(fineStart(5, 500, 30), 0)
assert.equal(fineStart(495, 500, 30), 439)
assert.equal(fineStart(20, 40, 30), 0)

// Aenderung mit Vorzeichen
assert.equal(fmtDelta(-33), '−0,03')
assert.equal(fmtDelta(100), '+0,10')
assert.equal(fmtDelta(4), '±0,00')
assert.equal(fmtDelta(-1234), '−1,23')

// Ausschnitt um eine senkrechte Linie: schmal und hoch, Linie bleibt in der Mitte
const vl = { x1: 0.5, y1: 0.04, x2: 0.5, y2: 0.96 }
const c = cropAround(vl, 1280, 720)
assert.equal(c.sy, 0); assert.equal(c.sh, 720)
assert.ok(c.sw < 200 && c.sw > 150)
assert.equal(Math.max(c.ow, c.oh), 640)
const l = lineInCrop(vl, c, 1280, 720)
assert.ok(Math.abs(l.x1 - 0.5) < 0.01 && Math.abs(l.x2 - 0.5) < 0.01)
assert.ok(Math.abs(l.y1 - 0.04) < 0.01)
// Kleines Bild wird nicht vergroessert
const s = cropAround(vl, 320, 180)
assert.equal(s.ow, s.sw); assert.equal(s.oh, s.sh)
// Schraege Linie am Rand bleibt im Bild
const e = cropAround({ x1: 0.95, y1: 0.1, x2: 0.99, y2: 0.5 }, 1280, 720)
assert.ok(e.sx + e.sw <= 1280 && e.sy >= 0)

console.log('scrub ok')
