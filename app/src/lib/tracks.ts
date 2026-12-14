import { supabase } from './supabase'
import { cached } from './cache'
import { load, save } from './dom'
import type { LatLon, TrackPoints } from './geo'

// Arenen und Strecken (Ticket 13). Arenen sieht jeder, Strecken gehoeren einer Gruppe.
export type Arena = { id: string; name: string; place: string | null; lat: number; lon: number; zoom: number }
export type Track = TrackPoints & {
  id: string; group_id: string; arena_id: string; name: string; distance: number; bearing: number
  created_by: string | null; creator: string
  /** Ganze Runde (Ticket 21): Start = Ziel */
  loop?: boolean
}
export type TrackInput = TrackPoints & { name: string; distance: number; loop?: boolean }
/** Gespeicherter Kartenausschnitt einer Gruppe (Ticket 20) */
export type ArenaView = { lat: number; lon: number; zoom: number }

type Row = {
  id: string; group_id: string; arena_id: string; name: string; distance: number; bearing: number; created_by: string | null
  start_lat: number; start_lon: number; curve_lat: number | null; curve_lon: number | null; finish_lat: number; finish_lon: number; loop?: boolean
  profiles?: { name: string } | null
}

function sb() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

const ARENA = 'sprintapp.arena'
export let lastArenaId: string | null = load<string | null>(ARENA, null)
export function setLastArena(id: string) { lastArenaId = id; save(ARENA, id) }

export function allArenas(): Promise<Arena[]> { return cached('arenas', loadArenas) }
async function loadArenas(): Promise<Arena[]> {
  const { data, error } = await sb().from('arenas').select('id,name,place,lat,lon,zoom').order('created_at')
  if (error) throw error
  return (data ?? []) as Arena[]
}

const toTrack = (r: Row): Track => ({
  id: r.id, group_id: r.group_id, arena_id: r.arena_id, name: r.name, distance: Number(r.distance), bearing: Number(r.bearing),
  created_by: r.created_by, creator: r.profiles?.name ?? '?',
  start: [r.start_lat, r.start_lon],
  curve: r.curve_lat == null || r.curve_lon == null ? null : [r.curve_lat, r.curve_lon],
  finish: [r.finish_lat, r.finish_lon],
  loop: !!r.loop
})

/** Strecken einer Gruppe, optional nur in einer Arena */
export function groupTracks(groupId: string, arenaId?: string): Promise<Track[]> {
  return cached(`tracks.${groupId}.${arenaId ?? ''}`, () => loadTracks(groupId, arenaId))
}
async function loadTracks(groupId: string, arenaId?: string): Promise<Track[]> {
  // Erst mit Spalte loop (ab Migration 0010), sonst ohne
  const query = (cols: string) => {
    let q = sb().from('tracks').select(cols).eq('group_id', groupId)
    if (arenaId) q = q.eq('arena_id', arenaId)
    return q.order('distance').order('created_at')
  }
  const cols = 'id,group_id,arena_id,name,distance,bearing,created_by,start_lat,start_lon,curve_lat,curve_lon,finish_lat,finish_lon,profiles:created_by(name)'
  let { data, error } = await query(cols + ',loop')
  if (error) ({ data, error } = await query(cols))
  if (error) throw error
  return (data as unknown as Row[]).map(toTrack)
}

const args = (t: TrackInput) => ({
  track_name: t.name, dist: t.distance,
  s_la: t.start[0], s_lo: t.start[1], f_la: t.finish[0], f_lo: t.finish[1],
  c_la: t.curve?.[0] ?? null, c_lo: t.curve?.[1] ?? null,
  ...(t.loop ? { lp: true } : {})
})

/** Ausschnitt der Gruppe fuer eine Arena, null = Standard der Arena */
export async function arenaView(groupId: string, arenaId: string): Promise<ArenaView | null> {
  const { data, error } = await sb().from('arena_views').select('lat,lon,zoom').eq('group_id', groupId).eq('arena_id', arenaId).maybeSingle()
  if (error) return null   // vor Migration 0010 gibt es die Tabelle nicht
  return data as ArenaView | null
}
export async function setArenaView(groupId: string, arenaId: string, v: ArenaView) {
  const { error } = await sb().rpc('set_arena_view', { gid: groupId, aid: arenaId, la: v.lat, lo: v.lon, z: Math.round(v.zoom) })
  if (error) throw error
}
export async function resetArenaView(groupId: string, arenaId: string) {
  const { error } = await sb().rpc('reset_arena_view', { gid: groupId, aid: arenaId })
  if (error) throw error
}

export async function addTrack(groupId: string, arenaId: string, t: TrackInput) {
  const { error } = await sb().rpc('add_track', { gid: groupId, aid: arenaId, ...args(t) })
  if (error) throw error
}
export async function updateTrack(id: string, t: TrackInput) {
  const { error } = await sb().rpc('update_track', { tid: id, ...args(t) })
  if (error) throw error
}
export async function deleteTrack(id: string) {
  const { error } = await sb().rpc('delete_track', { tid: id })
  if (error) throw error
}

/** Feste Farben: 60 m gelb, 100 m cyan, 200 m lila, sonst nach Reihenfolge */
const MORE = ['#4fd18b', '#ff8fa3', '#ff9d57', '#7fb2ff', '#e6d35a']
export function trackColor(t: { distance: number }, i = 0) {
  return t.distance === 60 ? '#ffb400' : t.distance === 100 ? '#35d0e6' : t.distance === 200 ? '#c17cff' : MORE[i % MORE.length]
}

export const samePoint = (a: LatLon, b: LatLon) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7
