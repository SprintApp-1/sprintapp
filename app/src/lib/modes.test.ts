// Aufruf: node app/src/lib/modes.test.ts
import assert from 'node:assert/strict'
import { distOrder, relayLegs, statDist } from './modes.ts'

// Teilzeiten der Staffel ergeben zusammen die Gesamtzeit
assert.deepEqual(relayLegs(46.2, [11.5, 23.0, 34.6]), [11.5, 11.5, 11.6, 11.6])
const legs = relayLegs(45.87, [11.31, 22.64, 34.12])!
assert.equal(Math.round(legs.reduce((a, x) => a + x, 0) * 100) / 100, 45.87)
assert.equal(relayLegs(46.2, null), null)
assert.equal(relayLegs(46.2, [11.5, 10, 34.6]), null)   // Wechsel nicht aufsteigend
assert.equal(relayLegs(30, [11.5, 23, 34.6]), null)     // letzter Wechsel nach dem Ziel

// Start-Uebungen getrennt von normalen Laeufen
assert.equal(statDist({ distance: 30, kind: 'start' }), -30)
assert.equal(statDist({ distance: 30, kind: 'sprint' }), 30)
assert.equal(statDist({ distance: 30 }), 30)

// 60, 100, 200 zuerst, dann weitere, Start-Uebungen am Ende
assert.deepEqual([400, -30, 200, 30, 60, 300, 100, -10].sort(distOrder), [60, 100, 200, 30, 300, 400, -10, -30])
console.log('modes ok')
