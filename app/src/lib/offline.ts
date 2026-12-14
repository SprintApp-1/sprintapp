import { supabase } from './supabase'
import { isNetError } from './cache'
import { weatherAtTime, type Weather } from './weather'
import type { Ground } from './wind'

// Ticket 16: Offline-Sessions „Allein“. Zeiten warten in IndexedDB auf dem Handy, bis wieder Netz da ist.
// Jedes „Zeiten speichern“ ist ein Paket (bid). Alle Pakete einer Session teilen die Kennung oid.
// upload_offline_session (0009) legt Session und Zeiten in einem Schritt an und ignoriert ein Paket, das schon oben ist.

export type OfflineItem = { user_id: string; time: number; shoe_kind?: string | null; shoe_id?: string | null }
export type OfflineSession = {
  oid: string; user: string; group_id: string; distance: number; at: string
  track_id: string | null; place: string; lat: number | null; lon: number | null
  weather: Weather | null; ground: Ground | null
  /** Art der Session (Ticket 21); Staffeln gibt es offline nicht */
  kind?: 'sprint' | 'start'
}
export type Batch = OfflineSession & { bid: string; saved: number; items: OfflineItem[]; error?: string }

const DB = 'sprintapp', STORE = 'queue'

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'bid' }) }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  try {
    return await new Promise<T>((ok, fail) => {
      const t = d.transaction(STORE, mode)
      const r = f(t.objectStore(STORE))
      t.oncomplete = () => ok(r.result)
      t.onerror = () => fail(t.error)
      t.onabort = () => fail(t.error)
    })
  } finally { d.close() }
}

const listeners = new Set<() => void>()
/** Bescheid geben, wenn sich die Warteschlange aendert (Hinweis oben, Sessions-Liste) */
export function onQueue(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }
const changed = () => listeners.forEach(f => f())

export async function pending(user?: string): Promise<Batch[]> {
  try {
    const all = await tx('readonly', s => s.getAll() as IDBRequest<Batch[]>)
    return all.filter(b => !user || b.user === user).sort((a, b) => a.saved - b.saved)
  } catch { return [] }
}

/** Zeiten in die Warteschlange legen */
export async function enqueue(s: OfflineSession, items: OfflineItem[]) {
  const b: Batch = { ...s, bid: crypto.randomUUID(), saved: Date.now(), items }
  await tx('readwrite', st => st.put(b))
  changed()
  return b
}

/** Wartende Sessions (eine Session kann aus mehreren Paketen bestehen) */
export function bySession(bs: Batch[]) {
  const m = new Map<string, Batch[]>()
  for (const b of bs) m.set(b.oid, [...(m.get(b.oid) ?? []), b])
  return [...m.values()]
}

let running: Promise<number> | null = null
/** Alles Wartende des Nutzers hochladen. Gibt die Zahl der hochgeladenen Pakete zurueck. */
export function flush(user: string | undefined): Promise<number> {
  if (!user || !supabase) return Promise.resolve(0)
  running ??= (async () => {
    let n = 0
    const weather = new Map<string, Weather | null>()
    for (const b of await pending(user)) {
      if (!navigator.onLine) break
      // Wetter holt die App beim Hochladen aus dem Archiv nach (einmal pro Session)
      let w = b.weather
      if (!w && b.lat != null && b.lon != null) {
        if (!weather.has(b.oid)) weather.set(b.oid, await weatherAtTime(b.lat, b.lon, new Date(b.at)).catch(() => null))
        w = weather.get(b.oid) ?? null
      }
      const { error } = await supabase!.rpc('upload_offline_session', {
        oid: b.oid, bid: b.bid, gid: b.group_id, dist: b.distance, at: b.at, tid: b.track_id,
        place_name: b.place, la: b.lat, lo: b.lon, w, gr: b.ground, items: b.items,
        ...(b.kind && b.kind !== 'sprint' ? { k: b.kind } : {})
      })
      if (error) {
        if (isNetError(error)) break
        // Der Server lehnt ab (z. B. Person nicht mehr in der Gruppe): liegen lassen und merken, die anderen weiter versuchen
        await tx('readwrite', st => st.put({ ...b, error: error.message }))
        continue
      }
      await tx('readwrite', st => st.delete(b.bid))
      n++
    }
    return n
  })().finally(() => { running = null; changed() })
  return running
}
