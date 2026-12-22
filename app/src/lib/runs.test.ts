// Aufruf: node app/src/lib/runs.test.ts
import { stripCount, worthKeeping } from './runs.ts'
import assert from 'node:assert/strict'

assert.equal(stripCount([], 100), 0)
assert.equal(stripCount([500], 100), 0, 'der neueste behaelt seine Bilder')
assert.equal(stripCount([50, 50], 100), 0)
assert.equal(stripCount([60, 50], 100), 1)
assert.equal(stripCount([10, 80, 90], 100), 2)
assert.equal(worthKeeping(2000, 5000, false), false, 'Fehlstart')
assert.equal(worthKeeping(6000, 5000, false), true)
assert.equal(worthKeeping(2000, 5000, true), true)
console.log('runs ok')
