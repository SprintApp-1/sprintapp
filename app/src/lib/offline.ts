import { supabase } from './supabase'
import { all, keepStorage, write } from './db'
import type { Draft } from './drafts'
import type { Kind } from './modes'
import { weatherAtTime, type Weather } from './weather'
import type { Ground } from './wind'

// Ticket 16: Offline-Sessions „Allein“. Zeiten warten in IndexedDB auf dem Handy, bis wieder Netz da ist.
// Jedes „Zeiten speichern“ ist ein Paket (bid). Alle Pakete einer Session teilen die Kennung oid.
// Ticket 27: Auch Zeiten einer Online-Session gehen hier durch und warten, wenn das Netz weg ist.
// upload_offline_session (0009) legt Session und Zeiten in einem Schritt an und ignoriert ein Paket, das schon oben ist.

export type OfflineItem = { user_id: string; time: number; shoe_kind?: string | null; shoe_id?: string | null }
export type OfflineSession = {
  oid: string; user: string; group_id: string; distance: number; at: string
  track_id: string | null; place: string; lat: number | null; lon: number | null
  weather: Weather | null; ground: Ground | null
  /** Art der Session (Ticket 21); Staffeln gibt es offline nicht */
  kind?: 'sprint' | 'start'
}
export type RelayItem = { runners: string[]; total: number; exchanges: number[] | null }
/**
 * Ein Paket Zeiten. Ohne sid: offline aufgenommene Session (oid = ihre Kennung).
 * Mit sid (Ticket 27): Zeiten zu einer Session, die es auf dem Server schon gibt (oid = sid).
 */
export type Batch = Omit<OfflineSession, 'kind'> & {
  kind?: Kind; sid?: string; relay?: RelayItem
  bid: string; saved: number; items: OfflineItem[]
  /** Ablehnung des Servers: bleibt liegen, bis jemand sie in „Sessions“ aendert oder loescht */
  error?: string
}

const listeners = new Set<() => void>()
/** Bescheid geben, wenn sich die Warteschlange aendert (Hinweis oben, Sessions-Liste) */
export function onQueue(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }
const changed = () => listeners.forEach(f => f())

export async function pending(user?: string): Promise<Batch[]> {
  try {
    return (await all<Batch>('queue')).filter(b => !user || b.user === user).sort((a, b) => a.saved - b.saved)
  } catch { return [] }
}

/** Wartende Sessions (eine Session kann aus mehreren Paketen bestehen) */
export function bySession(bs: Batch[]) {
  const m = new Map<string, Batch[]>()
  for (const b of bs) m.set(b.oid, [...(m.get(b.oid) ?? []), b])
  return [...m.values()]
}

/** Pakete, die gerade unterwegs sind, damit nichts zweimal gleichzeitig laeuft */
const busy = new Set<string>()

/** Nur eine klare Antwort der Datenbank zaehlt als Ablehnung. Alles andere (Netz, Zeitgrenze, Anmeldung abgelaufen) wird wiederholt. */
const rejected = (e: { code?: string }) => /^(P0001|22|23)/.test(e.code ?? '')

type Result = { ok: true } | { ok: false; error: string | null }
async function send(b: Batch, weather: Weather | null): Promise<Result> {
  const signal = AbortSignal.timeout(10000)
  const q = b.relay
    ? supabase!.rpc('save_relay', { sid: b.sid, rs: b.relay.runners, tot: b.relay.total, ex: b.relay.exchanges, bid: b.bid, at: b.at })
    : b.sid
    ? supabase!.rpc('save_runs', { sid: b.sid, items: b.items, bid: b.bid, at: b.at })
    : supabase!.rpc('upload_offline_session', {
        oid: b.oid, bid: b.bid, gid: b.group_id, dist: b.distance, at: b.at, tid: b.track_id,
        place_name: b.place, la: b.lat, lo: b.lon, w: weather, gr: b.ground, items: b.items,
        ...(b.kind && b.kind !== 'sprint' ? { k: b.kind } : {})
      })
  try {
    const { error } = await q.abortSignal(signal)
    return error ? { ok: false, error: rejected(error) ? error.message : null } : { ok: true }
  } catch { return { ok: false, error: null } }
}

/**
 * Zeiten speichern (Ticket 27): erst auf dem Handy ablegen, dann hochladen. Der Entwurf des Laufs wird im selben
 * Schritt geaendert, damit eine Zeit nie doppelt und nie nirgends liegt.
 * 'sent' = auf dem Server, 'waiting' = wartet auf Netz. Lehnt der Server ab, kommt alles zurueck und der Fehler fliegt.
 */
export async function submit(s: Omit<Batch, 'bid' | 'saved' | 'error'>, draft?: { id: string; before: Draft; after: Draft | null }): Promise<'sent' | 'waiting'> {
  const b: Batch = { ...s, bid: crypto.randomUUID(), saved: Date.now() }
  keepStorage()
  busy.add(b.bid)
  try {
    await write(st => {
      st('queue').put(b)
      if (draft) draft.after ? st('drafts').put(draft.after) : st('drafts').delete(draft.id)
    })
    if (!supabase || !navigator.onLine) return 'waiting'
    const r = await send(b, b.weather)
    if (!r.ok && r.error === null) return 'waiting'
    await write(st => {
      st('queue').delete(b.bid)
      if (!r.ok && draft) st('drafts').put(draft.before)
    })
    if (!r.ok) throw new Error(r.error!)
    return 'sent'
  } finally { busy.delete(b.bid); changed() }
}

/** Abgelehntes Paket: mit geaenderten Personen nochmal versuchen */
export async function retryBatch(b: Batch) {
  const { error: _, ...rest } = b
  await write(st => { st('queue').put(rest) })
  changed()
  await flush(b.user)
}
export async function dropBatches(bids: string[]) {
  await write(st => { for (const x of bids) st('queue').delete(x) })
  changed()
}

const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>(ok => setTimeout(() => ok(null), ms))])

let running: Promise<number> | null = null
/** Alles Wartende des Nutzers hochladen. Gibt die Zahl der hochgeladenen Pakete zurueck. */
export function flush(user: string | undefined): Promise<number> {
  if (!user || !supabase) return Promise.resolve(0)
  running ??= (async () => {
    let n = 0, touched = false
    const weather = new Map<string, Weather | null>()
    try {
      for (const { bid } of await pending(user)) {
        if (!navigator.onLine) break
        if (busy.has(bid)) continue
        // Frisch lesen: inzwischen geaendert oder geloescht?
        const b = (await pending(user)).find(x => x.bid === bid)
        if (!b || busy.has(bid)) continue
        busy.add(b.bid)
        try {
          // Wetter holt die App beim Hochladen aus dem Archiv nach (einmal pro Session)
          let w = b.weather
          if (!b.sid && !w && b.lat != null && b.lon != null) {
            if (!weather.has(b.oid)) weather.set(b.oid, await within(weatherAtTime(b.lat, b.lon, new Date(b.at)).catch(() => null), 8000))
            w = weather.get(b.oid) ?? null
          }
          const r = await send(b, w)
          if (r.ok) { await write(st => { st('queue').delete(b.bid) }); n++; touched = true }
          // Kein Netz: alle weiteren warten auch. Abgelehnt: merken und die anderen weiter versuchen
          else if (r.error === null) break
          else if (r.error !== b.error) { await write(st => { st('queue').put({ ...b, error: r.error! }) }); touched = true }
        } finally { busy.delete(b.bid) }
      }
    } finally { if (touched) changed() }
    return n
  })().finally(() => { running = null })
  return running
}
