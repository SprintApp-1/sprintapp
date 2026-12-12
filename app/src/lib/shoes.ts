import { supabase } from './supabase'
import { esc } from './dom'

// Schuhwerk (Ticket 19): Art ist Pflicht einer Angabe, Modell optional
export type ShoeKind = 'running' | 'sport' | 'spikes'
export type Shoe = { id: string; owner: string; kind: ShoeKind; model: string | null; retired: boolean }
/** Was zu einer Zeit gespeichert wird; beides leer = keine Angabe */
export type ShoePick = { kind: ShoeKind | null; id: string | null }

export const KINDS: [ShoeKind, string][] = [['running', 'Laufschuhe'], ['sport', 'Sportschuhe'], ['spikes', 'Spikes']]
export const kindName = (k: string | null | undefined) => KINDS.find(x => x[0] === k)?.[1] ?? ''
export const NONE: ShoePick = { kind: null, id: null }

function sb() {
  if (!supabase) throw new Error('Keine Verbindung zum Server eingerichtet.')
  return supabase
}

/** Alle Schuhe, die ich sehen darf (meine und die aus meinen Gruppen) */
export async function allShoes(): Promise<Shoe[]> {
  const { data, error } = await sb().from('shoes').select('id,owner,kind,model,retired').order('created_at')
  if (error) throw error
  return (data ?? []) as Shoe[]
}
export async function addShoe(kind: ShoeKind, model: string) {
  const { error } = await sb().from('shoes').insert({ kind, model: model.trim() || null })
  if (error) throw error
}
export async function updateShoe(id: string, patch: Partial<Pick<Shoe, 'kind' | 'model' | 'retired'>>) {
  const { error } = await sb().from('shoes').update(patch).eq('id', id)
  if (error) throw error
}

/** Zuletzt benutzte Schuhe je Person, als Vorschlag beim naechsten Lauf */
export async function lastShoes(users: string[]): Promise<Map<string, ShoePick>> {
  const m = new Map<string, ShoePick>()
  if (!users.length) return m
  const { data, error } = await sb().from('runs').select('user_id,shoe_kind,shoe_id')
    .in('user_id', users).not('shoe_kind', 'is', null).order('created_at', { ascending: false }).limit(300)
  if (error) return m
  for (const r of data ?? []) if (!m.has(r.user_id)) m.set(r.user_id, { kind: r.shoe_kind, id: r.shoe_id })
  return m
}

export const shoeLabel = (p: ShoePick, shoes: Shoe[]) => {
  if (!p.kind) return ''
  const s = p.id ? shoes.find(x => x.id === p.id) : null
  return s?.model ? `${kindName(p.kind)} · ${s.model}` : kindName(p.kind)
}

const enc = (p: ShoePick) => p.id ? 'id:' + p.id : p.kind ? 'k:' + p.kind : ''
export function decodeShoe(v: string, shoes: Shoe[]): ShoePick {
  if (v.startsWith('id:')) { const s = shoes.find(x => x.id === v.slice(3)); return s ? { kind: s.kind, id: s.id } : NONE }
  if (v.startsWith('k:')) return { kind: v.slice(2) as ShoeKind, id: null }
  return NONE
}

/** Auswahlfeld fuer die Schuhe einer Person: ihre Modelle, die drei Arten, keine Angabe */
export function shoeSelect(attrs: string, user: string | null, pick: ShoePick, shoes: Shoe[]) {
  const own = user ? shoes.filter(s => s.owner === user && (!s.retired || s.id === pick.id) && s.model) : []
  const cur = enc(pick)
  const opt = (v: string, label: string) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`
  return `<select class="shoe" ${attrs} aria-label="Schuhe">${opt('', 'Schuhe: keine Angabe')}` +
    (own.length ? `<optgroup label="Eigene Modelle">${own.map(s => opt('id:' + s.id, `${kindName(s.kind)} · ${s.model}`)).join('')}</optgroup>` : '') +
    `<optgroup label="Nur die Art">${KINDS.map(([k, n]) => opt('k:' + k, n)).join('')}</optgroup></select>`
}

/** Kleines Schuh-Symbol mit Art (Modell im Tooltip) */
export const shoeBadge = (p: ShoePick, shoes: Shoe[]) =>
  p.kind ? `<span class="shoebadge" title="${esc(shoeLabel(p, shoes))}">${SHOE_SVG}${esc(kindName(p.kind))}</span>` : ''

export const SHOE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15c0-2 .5-6 1.5-8l3 1.5c1 .5 2 .5 3 0L12 8c1.5 2 4 3 6.5 3.5 1.5.3 2.5 1.5 2.5 3V17H3z"/><path d="M3 17h18"/></svg>'
