import { supabase } from './supabase'
import type { Role } from './link'
import type { OfflineSession } from './offline'
import type { Kind } from './modes'

// Die laufende Session auf diesem Geraet. Ueberlebt ein Neuladen der Seite.
export type Current = {
  id: string; code: string; distance: number; group_id: string; role: Role | 'solo'; runs: Run[]
  /** Wind laengs der Bahn in m/s, falls bekannt (fuer „windbereinigt“ im Zeitstrahl) */
  wind?: number | null
  /** Ohne Netz aufgenommen (Ticket 16): Zeiten gehen in die Warteschlange */
  offline?: OfflineSession
  /** Art der Session (Ticket 21), fehlt bei alten Sessions = Sprint */
  kind?: Kind
  /** Staffel: vier Personen in Reihenfolge (null = noch offen) */
  runners?: (string | null)[]
}
export type Run = { t: number; u: string | null }

const KEY = 'sprintapp.current'

export let current: Current | null = (() => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') as Current | null } catch { return null }
})()

export function saveCurrent(c: Current | null) {
  current = c
  try { c ? sessionStorage.setItem(KEY, JSON.stringify(c)) : sessionStorage.removeItem(KEY) } catch { /* egal */ }
}

type Row = { id: string; sync_code: string; distance: number; group_id: string; kind?: Kind }

function sb() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

/** Startgeraet: neue Session in der aktiven Gruppe */
export async function startSession(groupId: string, distance: number, trackId: string | null = null, kind: Kind = 'sprint') {
  const { data, error } = await sb().rpc('create_session', { gid: groupId, dist: distance, ...(trackId ? { tid: trackId } : {}), ...(kind !== 'sprint' ? { k: kind } : {}) })
  if (error) throw error
  const r = data as Row
  saveCurrent({ id: r.id, code: r.sync_code, distance: Number(r.distance), group_id: r.group_id, role: 'start', runs: [], kind: r.kind ?? kind })
}

/** Solo: ein Handy am Ziel gibt Kommandos und misst. Kein Sync-Code noetig. */
export async function startSolo(groupId: string, distance: number, trackId: string | null = null, kind: Kind = 'sprint') {
  await startSession(groupId, distance, trackId, kind)
  saveCurrent({ ...current!, role: 'solo' })
}

/** Solo ohne Netz: Session nur auf dem Handy, hochgeladen wird spaeter */
export function startOfflineSolo(s: OfflineSession) {
  saveCurrent({ id: 'offline:' + s.oid, code: '', distance: s.distance, group_id: s.group_id, role: 'solo', runs: [], offline: s, kind: s.kind ?? 'sprint' })
}

/** Zielgeraet: Session zum Sync-Code finden */
export async function joinSession(code: string) {
  const { data, error } = await sb().rpc('find_session', { code })
  if (error) throw error
  const r = data as Row
  saveCurrent({ id: r.id, code: r.sync_code, distance: Number(r.distance), group_id: r.group_id, role: 'goal', runs: [], kind: r.kind ?? 'sprint' })
}

export const fmtCode = (c: string) => c.split('').join(' ')
