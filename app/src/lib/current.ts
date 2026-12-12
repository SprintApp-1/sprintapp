import { supabase } from './supabase'
import type { Role } from './link'

// Die laufende Session auf diesem Geraet. Ueberlebt ein Neuladen der Seite.
export type Current = { id: string; code: string; distance: number; group_id: string; role: Role | 'solo'; runs: Run[] }
export type Run = { t: number; u: string | null }

const KEY = 'sprintapp.current'

export let current: Current | null = (() => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') as Current | null } catch { return null }
})()

export function saveCurrent(c: Current | null) {
  current = c
  try { c ? sessionStorage.setItem(KEY, JSON.stringify(c)) : sessionStorage.removeItem(KEY) } catch { /* egal */ }
}

type Row = { id: string; sync_code: string; distance: number; group_id: string }

function sb() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

/** Startgeraet: neue Session in der aktiven Gruppe */
export async function startSession(groupId: string, distance: number) {
  const { data, error } = await sb().rpc('create_session', { gid: groupId, dist: distance })
  if (error) throw error
  const r = data as Row
  saveCurrent({ id: r.id, code: r.sync_code, distance: Number(r.distance), group_id: r.group_id, role: 'start', runs: [] })
}

/** Solo: ein Handy am Ziel gibt Kommandos und misst. Kein Sync-Code noetig. */
export async function startSolo(groupId: string, distance: number) {
  await startSession(groupId, distance)
  saveCurrent({ ...current!, role: 'solo' })
}

/** Zielgeraet: Session zum Sync-Code finden */
export async function joinSession(code: string) {
  const { data, error } = await sb().rpc('find_session', { code })
  if (error) throw error
  const r = data as Row
  saveCurrent({ id: r.id, code: r.sync_code, distance: Number(r.distance), group_id: r.group_id, role: 'goal', runs: [] })
}

export const fmtCode = (c: string) => c.split('').join(' ')
