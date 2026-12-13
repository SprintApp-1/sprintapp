// Aufruf: node app/src/lib/wind.test.ts
import assert from 'node:assert/strict'
import { stillAirTime, suggestGround, windAlong, windMatches, windText } from './wind.ts'

// Gleiche Werte wie public.wind_along in 0009 (18 km/h = 5 m/s, Laufrichtung Ost)
assert.equal(windAlong(18, 270, 90), 5)    // Wind aus Westen: Rueckenwind
assert.equal(windAlong(18, 90, 90), -5)    // Wind aus Osten: Gegenwind
assert.equal(windAlong(18, 0, 90), 0)      // Seitenwind
assert.equal(windAlong(36, 270, 90), 10)
assert.equal(windAlong(7.2, 225, 31.6), 1.9) // SW-Wind, Bahn nach NO

assert.equal(windText(1.2), '+1,2 m/s Rückenwind')
assert.equal(windText(-0.8), '−0,8 m/s Gegenwind')
assert.equal(windText(0), '0,0 m/s windstill')
assert.equal(windText(null), '')

assert.equal(suggestGround(0, 8), 'dry')
assert.equal(suggestGround(0.3, 8), 'damp')
assert.equal(suggestGround(2, 8), 'wet')
assert.equal(suggestGround(0, -1), 'frost')

// Windbereinigt: Rueckenwind macht die Zeit bei Windstille langsamer, Gegenwind schneller
const r = (n: number) => Math.round(n * 100) / 100
assert.equal(r(stillAirTime(12.1, 1.6, 100)), 12.23)
assert.ok(stillAirTime(11, -2, 100) < 11)
assert.equal(stillAirTime(11, 0, 100), 11)
// 200 m: halber Effekt
const full = stillAirTime(24, 2, 200, false), half = stillAirTime(24, 2, 200)
assert.ok(Math.abs((half - 24) * 2 - (full - 24)) < 1e-9)

assert.ok(windMatches(1, 'tail') && !windMatches(0.4, 'tail') && windMatches(0.4, 'calm') && windMatches(-0.6, 'head'))
assert.ok(windMatches(null, '') && !windMatches(null, 'calm'))

console.log('wind ok')
