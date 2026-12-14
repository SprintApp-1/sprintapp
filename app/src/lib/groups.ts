import { load, save } from './dom'
import { supabase } from './supabase'
import { cached } from './cache'

export type Member = { user_id: string; role: 'admin' | 'member'; joined_at: string; name: string; avatar?: string | null }
export type Group = { id: string; name: string; join_code: string; members: Member[] }

const ACTIVE = 'sprintapp.group'
export let activeGroupId: string | null = load<string | null>(ACTIVE, null)

export function setActiveGroup(id: string | null) {
  activeGroupId = id
  save(ACTIVE, id)
}

function sb() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

type Row = { id: string; name: string; join_code: string; group_members: { user_id: string; role: 'admin' | 'member'; joined_at: string; profiles: { name: string; avatar?: string | null } | null }[] }

/** Alle eigenen Gruppen mit Mitgliedern. Waehlt eine aktive Gruppe, falls noch keine gilt. */
export async function myGroups(): Promise<Group[]> {
  const groups = await cached('groups', loadGroups)
  if (!groups.some(g => g.id === activeGroupId)) setActiveGroup(groups[0]?.id ?? null)
  return groups
}

async function loadGroups(): Promise<Group[]> {
  // Profilbilder gibt es ab Migration 0010
  const q = (p: string) => sb().from('groups').select(`id,name,join_code,group_members(user_id,role,joined_at,profiles(${p}))`).order('created_at')
  let { data, error } = await q('name,avatar')
  if (error) ({ data, error } = await q('name'))
  if (error) throw error
  const groups = (data as unknown as Row[]).map(g => ({
    id: g.id,
    name: g.name,
    join_code: g.join_code,
    members: g.group_members
      .map(m => ({ user_id: m.user_id, role: m.role, joined_at: m.joined_at, name: m.profiles?.name ?? '?', avatar: m.profiles?.avatar ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  }))
  return groups
}

export async function createGroup(name: string) {
  const { data, error } = await sb().rpc('create_group', { group_name: name })
  if (error) throw error
  setActiveGroup((data as { id: string }).id)
}

export async function joinGroup(code: string) {
  const { data, error } = await sb().rpc('join_group', { code })
  if (error) throw error
  setActiveGroup((data as { id: string }).id)
}

export async function leaveGroup(id: string) {
  const { error } = await sb().rpc('leave_group', { gid: id })
  if (error) throw error
  if (activeGroupId === id) setActiveGroup(null)
}

export async function renameGroup(id: string, name: string) {
  const { error } = await sb().rpc('rename_group', { gid: id, group_name: name })
  if (error) throw error
}

/** Feste Farbe pro Person, aus der Nutzer-ID abgeleitet */
const COLORS = ['#ffb400', '#35d0e6', '#ff8fa3', '#4fd18b', '#b69cff', '#ff9d57', '#7fb2ff', '#e6d35a']
export function colorFor(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

/** Rundes Profilbild, ohne Bild der farbige Kreis mit Anfangsbuchstaben (Ticket 23) */
export function avatar(m: { user_id: string; name: string; avatar?: string | null }, size = 36) {
  const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`
  return safeAvatar(m.avatar)
    ? `<img class="av" src="${m.avatar}" alt="" style="${st}">`
    : `<div class="av" style="${st};background:${colorFor(m.user_id)}">${(m.name[0] ?? '?').toUpperCase().replace(/[<>&"]/g, '')}</div>`
}
/** Nur echte kleine JPEG-Data-URLs anzeigen */
export const safeAvatar = (a: string | null | undefined): a is string => !!a && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(a)
