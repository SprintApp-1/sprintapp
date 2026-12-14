// Aufruf: node app/src/lib/line.test.ts
import assert from 'node:assert/strict'
import { angle, boxToFrame, horizontal, moveLine, parseLine, setEnd, stripIndices, vertical } from './line.ts'

// Alte Speicherung (nur x) wird zur senkrechten Linie
assert.deepEqual(parseLine(0.3), vertical(0.3))
assert.deepEqual(parseLine(null), vertical(0.5))
assert.deepEqual(parseLine({ x1: 0.2, y1: 0.2, x2: 0.21, y2: 0.2 }), vertical(0.5))  // zu kurz
assert.equal(angle(vertical(0.5)), 90)
assert.equal(angle(horizontal(0.5)), 0)
assert.equal(angle({ x1: 0.2, y1: 0.8, x2: 0.8, y2: 0.2 }), 45)

// Verschieben bleibt im Bild
const m = moveLine(vertical(0.5), 0.7, 0)
assert.ok(Math.abs(m.x1 - 0.99) < 1e-9 && m.y1 === 0.04)
assert.deepEqual(setEnd(vertical(0.5), 1, 0.5, 0.95), vertical(0.5))  // wuerde zu kurz

// Senkrechte Linie: 3 Spalten ueber die ganze Hoehe (wie der alte Detektor)
const W = 64, H = 36
const v = stripIndices({ x1: 0.5, y1: 0, x2: 0.5, y2: 1 }, W, H)
const cols = new Set([...v].map(i => i % W))
assert.equal(cols.size, 3)
assert.equal(new Set([...v].map(i => Math.floor(i / W))).size, H)
// Waagerechte Linie: 3 Zeilen ueber die ganze Breite
const h = stripIndices(horizontal(0.5), W, H)
assert.equal(new Set([...h].map(i => Math.floor(i / W))).size, 3)
assert.ok(new Set([...h].map(i => i % W)).size >= 58)
// 45 Grad: alle Punkte in der Naehe der Diagonale
const d = stripIndices({ x1: 0.1, y1: 0.1, x2: 0.9, y2: 0.9 }, W, H)
for (const i of d) {
  const x = (i % W) / (W - 1), y = Math.floor(i / W) / (H - 1)
  assert.ok(Math.abs(x - y) < 0.1, `Punkt ${x},${y} zu weit weg`)
}

// object-fit: cover. Kasten 4:3, Video 16:9: links und rechts abgeschnitten
const f = boxToFrame(vertical(0.5), 400, 300, 1600, 900)
assert.ok(Math.abs(f.x1 - 0.5) < 1e-9)                      // Mitte bleibt Mitte
const e = boxToFrame(vertical(0), 400, 300, 1600, 900)
assert.ok(Math.abs(e.x1 - 0.125) < 1e-9)                    // linker Rand des Kastens = 12,5 % ins Bild
assert.ok(Math.abs(e.y1 - 0.04) < 1e-9)
console.log('line ok')
