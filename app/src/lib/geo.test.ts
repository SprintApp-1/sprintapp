// Aufruf: node app/src/lib/geo.test.ts
import assert from 'node:assert/strict'
import { bearingDeg, compass, deviation, distanceM, mapLength, runBearing, type LatLon } from './geo.ts'

// Ein Breitengrad sind gut 111 km
assert.ok(Math.abs(distanceM([51, 8], [52, 8]) - 111195) < 10)

// Himmelsrichtungen, gleiche Werte wie geo_bearing in 0008_tracks.sql
assert.equal(bearingDeg([0, 0], [1, 0]), 0)
assert.equal(bearingDeg([0, 0], [0, 1]), 90)
assert.equal(bearingDeg([0, 0], [-1, 0]), 180)
assert.equal(bearingDeg([0, 0], [0, -1]), 270)
assert.equal(bearingDeg([51.962, 8.659], [51.963, 8.660]), 31.6)
assert.equal(compass(0), 'N'); assert.equal(compass(31.6), 'NO'); assert.equal(compass(350), 'N'); assert.equal(compass(225), 'SW')

// Punkt in Metern vom Ursprung verschieben (nord, ost)
const o: LatLon = [51.96278, 8.65988]
const at = (n: number, e: number): LatLon => [o[0] + n / 111195, o[1] + e / (111195 * Math.cos(o[0] * Math.PI / 180))]

// 100 m nach Osten
const g = { start: at(0, -100), curve: null, finish: at(0, 0) }
assert.ok(Math.abs(mapLength(g) - 100) < 0.5)
assert.equal(runBearing(g), 90)

// 200 m: Halbkreis mit Radius 36,8 m (Bahn 1), dann 84,4 m Zielgerade nach Osten
const r = 36.8
const k = { start: at(2 * r, -84.4), curve: at(0, -84.4), finish: at(0, 0) }
assert.ok(Math.abs(mapLength(k) - 200) < 1, String(mapLength(k)))
assert.equal(Math.round(runBearing(k)), 90)
assert.ok(deviation(k, 200) < 0.01)
assert.ok(deviation(g, 60) > 0.1)

console.log('geo ok')
