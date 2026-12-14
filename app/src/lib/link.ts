import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { estimate, now, sample, type Sample } from './clock'

// Verbindung zwischen Start- und Zielgeraet einer Session ueber Supabase Realtime (Broadcast + Presence).
// Zur Entwicklung ohne Server: ?local in der Adresse nutzt einen BroadcastChannel zwischen Browser-Tabs.

export type Role = 'start' | 'goal'
export type Msg =
  | { k: 'ping'; id: number; t0: number }
  | { k: 'pong'; id: number; t0: number; t1: number }
  | { k: 'synced'; err: number }
  | { k: 'cmd'; w: 'marks' | 'set' | 'abort' }
  | { k: 'shot'; t: number }
  | { k: 'finish'; times: number[] }
  /** Staffel (Ticket 21): alle bisherigen Stabwechsel in Startuhr, wird bei jedem Tippen ganz geschickt */
  | { k: 'xchg'; t: number[] }

export type LinkState = { peer: boolean; synced: boolean; err: number | null }

interface Transport {
  send(m: Msg): void
  close(): void
}

const PINGS = 10
const RESYNC_MS = 20000

export class Link {
  state: LinkState = { peer: false, synced: false, err: null }
  /** Startuhr minus eigene Uhr (nur am Zielgeraet bekannt) */
  offset = 0
  private t: Transport
  private samples: Sample[] = []
  private timers: number[] = []
  private pingId = 0

  constructor(
    readonly role: Role,
    sessionId: string,
    private onState: (s: LinkState) => void,
    private onMsg: (m: Msg) => void = () => {}
  ) {
    const recv = (m: Msg) => this.receive(m)
    const peer = (present: boolean) => this.peerChanged(present)
    this.t = new URLSearchParams(location.search).has('local')
      ? localTransport(sessionId, role, recv, peer)
      : realtimeTransport(sessionId, role, recv, peer)
  }

  send(m: Msg) { this.t.send(m) }

  /** Zeitpunkt in Startuhr in die eigene Uhr umrechnen */
  toLocal(startTime: number) { return startTime - this.offset }

  close() {
    this.timers.forEach(clearTimeout)
    this.t.close()
  }

  private set(p: Partial<LinkState>) {
    this.state = { ...this.state, ...p }
    this.onState(this.state)
  }

  private peerChanged(present: boolean) {
    if (present === this.state.peer) return
    if (!present) { this.set({ peer: false, synced: false, err: null }); return }
    this.set({ peer: true })
    if (this.role === 'goal') this.syncRound(true)
  }

  // Zielgeraet misst: mehrere Pings kurz hintereinander, danach regelmaessig nachmessen
  private syncRound(fresh: boolean) {
    if (fresh) this.samples = []
    for (let i = 0; i < PINGS; i++) {
      this.timers.push(window.setTimeout(() => {
        if (this.state.peer) this.send({ k: 'ping', id: ++this.pingId, t0: now() })
      }, i * 120))
    }
    this.timers.push(window.setTimeout(() => {
      const e = estimate(this.samples.slice(-30))
      if (e && this.state.peer) {
        this.offset = e.offset
        this.set({ synced: true, err: e.err })
        this.send({ k: 'synced', err: e.err })
      } else if (this.state.peer) {
        this.syncRound(true)
        return
      }
      this.timers.push(window.setTimeout(() => this.syncRound(false), RESYNC_MS))
    }, PINGS * 120 + 1500))
  }

  private receive(m: Msg) {
    if (m.k === 'ping' && this.role === 'start') {
      this.send({ k: 'pong', id: m.id, t0: m.t0, t1: now() })
      if (!this.state.peer) this.set({ peer: true })
      return
    }
    if (m.k === 'pong' && this.role === 'goal') {
      this.samples.push(sample(m.t0, m.t1, now()))
      return
    }
    if (m.k === 'synced' && this.role === 'start') {
      this.set({ peer: true, synced: true, err: m.err })
      return
    }
    this.onMsg(m)
  }
}

function realtimeTransport(id: string, role: Role, recv: (m: Msg) => void, peer: (p: boolean) => void): Transport {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  const sb = supabase
  const other = role === 'start' ? 'goal' : 'start'
  const ch: RealtimeChannel = sb.channel('sprint-' + id, { config: { broadcast: { self: false, ack: false }, presence: { key: role } } })
  ch.on('broadcast', { event: 'm' }, ({ payload }) => recv(payload as Msg))
  ch.on('presence', { event: 'sync' }, () => peer(other in ch.presenceState()))
  ch.subscribe(status => { if (status === 'SUBSCRIBED') void ch.track({ role, at: Date.now() }) })
  return {
    send: m => { void ch.send({ type: 'broadcast', event: 'm', payload: m }) },
    close: () => { void sb.removeChannel(ch) }
  }
}

// Fuer Tests: Tabs im selben Browser, optional mit kuenstlicher Verzoegerung (?local=80 → bis 80 ms)
function localTransport(id: string, role: Role, recv: (m: Msg) => void, peer: (p: boolean) => void): Transport {
  const bc = new BroadcastChannel('sprint-' + id)
  const jitter = Number(new URLSearchParams(location.search).get('local')) || 0
  const delay = (f: () => void) => jitter ? setTimeout(f, 10 + Math.random() * jitter) : f()
  let last = 0
  bc.onmessage = e => delay(() => {
    const d = e.data as { hello?: Role; bye?: Role; m?: Msg }
    if (d.hello && d.hello !== role) { last = Date.now(); peer(true) }
    if (d.bye && d.bye !== role) peer(false)
    if (d.m) recv(d.m)
  })
  const hb = setInterval(() => bc.postMessage({ hello: role }), 1000)
  const watch = setInterval(() => { if (last && Date.now() - last > 3000) peer(false) }, 1000)
  bc.postMessage({ hello: role })
  return {
    send: m => bc.postMessage({ m }),
    close: () => { clearInterval(hb); clearInterval(watch); bc.postMessage({ bye: role }); bc.close() }
  }
}
