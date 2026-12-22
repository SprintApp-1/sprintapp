import { supabase } from './supabase'
import type { Weather } from './weather'
import type { ShoeKind, ShoePick } from './shoes'
import { cached } from './cache'
import { windMatches, type Ground, type WindFilter } from './wind'
import { statDist, type Kind } from './modes'

/** Erst mit Schuh-Spalten lesen; ohne Migration 0007 klappt es ohne sie */
async function withShoes<T>(q: (cols: string) => PromiseLike<{ data: T | null; error: unknown }>, base: string) {
  const a = await q(base + ',shoe_kind,shoe_id')
  return a.error ? q(base) : a
}

export type RunRow = { time: number; user_id: string; created_at: string; session_id: string; shoe_kind?: ShoeKind | null; shoe_id?: string | null }
export type SessionRow = {
  id: string; distance: number; created_at: string; place: string | null; weather: Weather | null; created_by: string | null; sync_code?: string
  // Ticket 14 (ab Migration 0009)
  track_id?: string | null; wind_along?: number | null; ground?: Ground | null; lat?: number | null; lon?: number | null
  tracks?: { name: string; arenas: { name: string } | null } | null
  // Ticket 21 (ab Migration 0010)
  kind?: Kind
}
/** Staffel (Ticket 21): vier Personen in Reihenfolge, Gesamtzeit, drei Wechsel seit dem Schuss */
export type RelayRow = {
  id: string; session_id: string; runners: string[]; total: number; exchanges: number[] | null
  created_at: string; recorded_by: string | null; edited_at?: string | null
}
const S_BASE = 'id,distance,created_at,place,weather,created_by,sync_code'
const S_MORE = ',track_id,wind_along,ground,lat,lon,tracks(name,arenas(name))'
/** Erst mit den neuen Spalten lesen; ohne Migration 0010 bzw. 0009 klappt es ohne sie */
async function withConditions<T>(q: (cols: string) => PromiseLike<{ data: T | null; error: unknown }>, base: string) {
  const a = await q(base + S_MORE + ',kind')
  if (!a.error) return a
  const b = await q(base + S_MORE)
  return b.error ? q(base) : b
}
const toRelay = (r: RelayRow): RelayRow => ({ ...r, total: Number(r.total), exchanges: r.exchanges ? r.exchanges.map(Number) : null })
const toSession = <T extends SessionRow>(s: T): T => ({ ...s, distance: Number(s.distance), wind_along: s.wind_along == null ? null : Number(s.wind_along) })
export type EditRun = { id: string; time: number; user_id: string; recorded_by: string | null; edited_at: string | null; shoe_kind?: ShoeKind | null; shoe_id?: string | null }

function sb() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

/** Alle Sessions und Laeufe einer Gruppe (fuer eine Freundesgruppe klein genug, um im Browser zu rechnen) */
export function groupData(gid: string) { return cached('data.' + gid, () => loadGroupData(gid)) }

async function loadGroupData(gid: string) {
  const { data: sessions, error: e1 } = await withConditions(c => sb()
    .from('sessions').select(c).eq('group_id', gid).order('created_at', { ascending: false }).returns<SessionRow[]>(), S_BASE)
  if (e1) throw e1
  const ids = (sessions ?? []).map(s => s.id)
  let runs: RunRow[] = []
  if (ids.length) {
    const { data, error } = await withShoes(c => sb().from('runs').select(c).in('session_id', ids).returns<RunRow[]>(), 'time,user_id,created_at,session_id')
    if (error) throw error
    runs = (data ?? []).map(r => ({ ...r, time: Number(r.time) }))
  }
  // Nachgetragene Zeiten zaehlen am Tag der Session, nicht am Tag des Eintragens
  const when = new Map((sessions ?? []).filter(s => s.sync_code === '----').map(s => [s.id, s.created_at as string]))
  runs = runs.map(r => when.has(r.session_id) ? { ...r, created_at: when.get(r.session_id)! } : r)
  // Staffeln (ab Migration 0010)
  let relays: RelayRow[] = []
  const rids = (sessions ?? []).filter(s => s.kind === 'relay').map(s => s.id)
  if (rids.length) {
    const { data } = await sb().from('relays').select('id,session_id,runners,total,exchanges,created_at,recorded_by').in('session_id', rids).returns<RelayRow[]>()
    relays = (data ?? []).map(toRelay)
  }
  // Start-Uebungen zaehlen getrennt: Distanz negativ (−30 = „Start 30 m“)
  return { sessions: (sessions ?? []).map(toSession).map(x => ({ ...x, distance: statDist(x) })), runs, relays }
}

/** Session, deren Details gerade offen sind (Sessions-Liste -> Details) */
export let openSessionId: string | null = null
export function openSession(id: string | null) { openSessionId = id }

/** Eine Session mit allen Zeiten zum Bearbeiten */
export async function sessionDetail(sid: string) {
  const { data: s, error: e1 } = await withConditions(c => sb().from('sessions').select(c).eq('id', sid).single<SessionRow & { group_id: string }>(), S_BASE + ',group_id')
  if (e1 || !s) throw e1
  const { data: rs, error: e2 } = await withShoes(c => sb().from('runs').select(c).eq('session_id', sid).order('time').returns<EditRun[]>(), 'id,time,user_id,recorded_by,edited_at')
  if (e2) throw e2
  return {
    session: toSession(s),
    runs: (rs ?? []).map(r => ({ ...r, time: Number(r.time) })) as EditRun[]
  }
}

/** Staffeln einer Session zum Bearbeiten */
export async function sessionRelays(sid: string) {
  const { data, error } = await sb().from('relays').select('id,session_id,runners,total,exchanges,created_at,recorded_by,edited_at').eq('session_id', sid).order('total').returns<RelayRow[]>()
  if (error) throw error
  return (data ?? []).map(toRelay)
}
/** Kennung fuer ein Nachtragen: gleiche Eingabe nochmal = gleiche Kennung, der Server speichert sie dann nur einmal */
let lastAdd = { key: '', bid: '' }
function addBid(key: string) {
  if (lastAdd.key !== key) lastAdd = { key, bid: crypto.randomUUID() }
  return lastAdd.bid
}
const added = () => { lastAdd = { key: '', bid: '' } }

export async function saveRelay(sid: string, runners: string[], total: number, exchanges: number[] | null) {
  const bid = addBid(JSON.stringify([sid, runners, total, exchanges]))
  const { error } = await sb().rpc('save_relay', { sid, rs: runners, tot: total, ex: exchanges, bid })
  if (!error) added()
  if (error) throw error
}
export async function updateRelay(rid: string, runners: string[], total: number, exchanges: number[] | null) {
  const { error } = await sb().rpc('update_relay', { rid, rs: runners, tot: total, ex: exchanges })
  if (error) throw error
}
export async function deleteRelay(rid: string) {
  const { error } = await sb().rpc('delete_relay', { rid })
  if (error) throw error
}

export async function updateRun(rid: string, time: number, user: string, shoe: ShoePick) {
  const { error } = await sb().rpc('update_run', { rid, new_time: time, new_user: user, new_kind: shoe.kind, new_shoe: shoe.id })
  if (error) throw error
}
export async function deleteRun(rid: string) {
  const { error } = await sb().rpc('delete_run', { rid })
  if (error) throw error
}
export async function addRun(sid: string, time: number, user: string, shoe: ShoePick) {
  const bid = addBid(JSON.stringify([sid, time, user, shoe]))
  const { error } = await sb().rpc('add_run', { sid, new_time: time, new_user: user, new_kind: shoe.kind, new_shoe: shoe.id, bid })
  if (!error) added()
  if (error) throw error
}

/** Nachgetragene Sessions haben keinen Sync-Code */
export const isManual = (s: { sync_code?: string }) => s.sync_code === '----'

/** Alte Session ohne Aufnahme anlegen, gibt die id zurueck */
export async function addPastSession(gid: string, dist: number, at: Date, place: string, trackId: string | null = null, kind: Kind = 'sprint') {
  const { data, error } = await sb().rpc('add_past_session', { gid, dist, at: at.toISOString(), place_name: place, ...(trackId ? { tid: trackId } : {}), ...(kind !== 'sprint' ? { k: kind } : {}) })
  if (error) throw error
  return data as string
}
/** Ort, Wetter und Boden einer Session setzen; den Wind laengs der Bahn rechnet der Server */
export async function setConditions(sid: string, c: { place: string | null; lat: number | null; lon: number | null; weather: Weather | null; ground: Ground | null }) {
  const { error } = await sb().rpc('set_session_weather', { sid, place_name: c.place ?? '', la: c.lat, lo: c.lon, w: c.weather, gr: c.ground })
  if (error) throw error
}

export async function deleteSession(sid: string) {
  const { error } = await sb().rpc('delete_session', { sid })
  if (error) throw error
}

// --- Auswertungen (reine Funktionen) ---

/** Sessions nach Wind (laengs der Bahn) und Boden filtern (Ticket 14) */
export type CondFilter = { wind: WindFilter; ground: '' | 'dry' | 'wet' }
export function filterSessions(sessions: SessionRow[], f: CondFilter) {
  return sessions.filter(s => windMatches(s.wind_along, f.wind) &&
    (!f.ground || (f.ground === 'dry' ? s.ground === 'dry' : s.ground === 'wet' || s.ground === 'damp')))
}

export function distanceOf(sessions: SessionRow[]) {
  const m = new Map(sessions.map(s => [s.id, s]))
  return (r: RunRow) => m.get(r.session_id)
}

/**
 * Bestzeit je Person fuer eine Distanz, schnellste zuerst.
 * Mit timeOf laesst sich eine andere Zeit werten (windbereinigt, Ticket 15); ohne Wert zaehlt der Lauf dann nicht.
 */
export function bests(runs: RunRow[], sessions: SessionRow[], distance: number, timeOf?: (r: RunRow, s: SessionRow) => number | null) {
  const of = distanceOf(sessions)
  const best = new Map<string, number>()
  for (const r of runs) {
    const s = of(r)
    if (s?.distance !== distance) continue
    const t = timeOf ? timeOf(r, s) : r.time
    if (t == null) continue
    const b = best.get(r.user_id)
    if (b === undefined || t < b) best.set(r.user_id, t)
  }
  return [...best].map(([user_id, time]) => ({ user_id, time })).sort((a, b) => a.time - b.time)
}

/** Distanzen nach Anzahl Laeufe, haeufigste zuerst */
export function distances(runs: RunRow[], sessions: SessionRow[]) {
  const of = distanceOf(sessions)
  const n = new Map<number, number>()
  for (const r of runs) { const d = of(r)?.distance; if (d) n.set(d, (n.get(d) ?? 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1]).map(([d]) => d)
}

/** Sprints pro Tag der letzten 7 Tage (heute zuletzt) */
export function perDay(runs: RunRow[], today = new Date()) {
  const days: { label: string; n: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i)
    const next = new Date(d); next.setDate(d.getDate() + 1)
    days.push({
      label: d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', ''),
      n: runs.filter(r => { const t = new Date(r.created_at); return t >= d && t < next }).length
    })
  }
  return days
}

/** Durchschnittszeit nach Wetterlage fuer eine Distanz */
export function byWeather(runs: RunRow[], sessions: SessionRow[], distance: number) {
  const of = distanceOf(sessions)
  const buckets = [
    { label: '☀ trocken, 15 °C und mehr', test: (w: Weather) => w.precip <= 0 && w.temp >= 15 },
    { label: '☁ trocken, 10 bis 15 °C', test: (w: Weather) => w.precip <= 0 && w.temp >= 10 && w.temp < 15 },
    { label: '❄ trocken, unter 10 °C', test: (w: Weather) => w.precip <= 0 && w.temp < 10 },
    { label: '🌧 nass', test: (w: Weather) => w.precip > 0 },
    { label: '💨 Wind über 20 km/h', test: (w: Weather) => w.wind > 20 }
  ]
  return buckets.map(b => {
    const times = runs.filter(r => { const s = of(r); return s?.distance === distance && s.weather && b.test(s.weather) }).map(r => r.time)
    return { label: b.label, n: times.length, avg: times.length ? times.reduce((a, x) => a + x, 0) / times.length : null }
  }).filter(b => b.n)
}
