// Aufruf: node app/src/lib/msg.test.ts
import { freshShot, parseMsg } from './msg.ts'
import assert from 'node:assert/strict'

for (const m of [{ k: 'ping', id: 1, t0: 2 }, { k: 'pong', id: 1, t0: 2, t1: 3 }, { k: 'synced', err: 4 }, { k: 'cmd', w: 'set' }, { k: 'shot', t: 5 }, { k: 'xchg', t: [1, 2, 3] }, { k: 'xchg', t: [] }])
  assert.deepEqual(parseMsg(m), m)
for (const m of [null, 1, 'x', {}, { k: 'shot' }, { k: 'shot', t: '5' }, { k: 'shot', t: NaN }, { k: 'shot', t: Infinity }, { k: 'cmd', w: 'los' }, { k: 'xchg', t: [1, 2, 3, 4] }, { k: 'xchg', t: ['1'] }, { k: 'synced', err: -1 }, { k: 'hack' }])
  assert.equal(parseMsg(m), null, JSON.stringify(m))
assert.deepEqual(parseMsg({ k: 'shot', t: 5, extra: 'weg' }), { k: 'shot', t: 5 })
assert.ok(freshShot(1000, 1400) && freshShot(1400, 1000) && !freshShot(0, 60000))
console.log('msg ok')
