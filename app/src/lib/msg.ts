// Nachrichten zwischen Start- und Zielgeraet. Rein, ohne DOM und Server, getestet in msg.test.ts.

export type Msg =
  | { k: 'ping'; id: number; t0: number }
  | { k: 'pong'; id: number; t0: number; t1: number }
  | { k: 'synced'; err: number }
  | { k: 'cmd'; w: 'marks' | 'set' | 'abort' }
  | { k: 'shot'; t: number }
  | { k: 'finish'; times: number[] }
  /** Staffel (Ticket 21): alle bisherigen Stabwechsel in Startuhr, wird bei jedem Tippen ganz geschickt */
  | { k: 'xchg'; t: number[] }

const n = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const list = (x: unknown, max: number): x is number[] => Array.isArray(x) && x.length <= max && x.every(n)

/** Ticket 31: nur vollstaendige, bekannte Nachrichten annehmen, sonst null */
export function parseMsg(x: unknown): Msg | null {
  if (typeof x !== 'object' || x === null) return null
  const m = x as Record<string, unknown>
  switch (m.k) {
    case 'ping': return n(m.id) && n(m.t0) ? { k: 'ping', id: m.id, t0: m.t0 } : null
    case 'pong': return n(m.id) && n(m.t0) && n(m.t1) ? { k: 'pong', id: m.id, t0: m.t0, t1: m.t1 } : null
    case 'synced': return n(m.err) && m.err >= 0 ? { k: 'synced', err: m.err } : null
    case 'cmd': return m.w === 'marks' || m.w === 'set' || m.w === 'abort' ? { k: 'cmd', w: m.w } : null
    case 'shot': return n(m.t) ? { k: 'shot', t: m.t } : null
    case 'finish': return list(m.times, 200) ? { k: 'finish', times: m.times } : null
    case 'xchg': return list(m.t, 3) ? { k: 'xchg', t: m.t } : null
    default: return null
  }
}

/** Ein Schuss muss gerade eben gefallen sein (beide Zeiten in derselben Uhr, ms) */
export const freshShot = (shot: number, now: number) => Math.abs(now - shot) < 30000
