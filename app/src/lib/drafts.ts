import { all, keepStorage, write } from './db'
import type { Current } from './current'
import type { ShoePick } from './shoes'

// Ticket 26: gemessene, noch nicht gespeicherte Laeufe. Zeiten und Personen liegen in IndexedDB und
// ueberstehen Neuladen; Bilder und Video nicht (zu gross).

export type Marker = { t: number; u: string | null; auto: boolean; shoe: ShoePick }
export type Draft = {
  id: string; user: string; cur: Current
  /** at = Uhrzeit des Schusses (fuer die Anzeige), start = Schuss in der Uhr der Marker */
  at: number; start: number
  markers: Marker[]
  /** Staffel: Laeufer und eingetragene Wechsel */
  runners: (string | null)[]; exIn: string[]
}

export async function drafts(user: string | undefined): Promise<Draft[]> {
  if (!user) return []
  try { return (await all<Draft>('drafts')).filter(d => d.user === user).sort((a, b) => a.at - b.at) } catch { return [] }
}

// Kurz sammeln: beim Verschieben einer Zeit aendert sich der Entwurf bei jedem Bild
const timers = new Map<string, number>()
export function putDraft(d: Draft) {
  keepStorage()
  clearTimeout(timers.get(d.id))
  timers.set(d.id, window.setTimeout(() => {
    timers.delete(d.id)
    void write(s => { s('drafts').put(structuredClone(d)) }).catch(() => {})
  }, 120))
}
/** Noch nicht geschriebene Aenderung verwerfen (der Entwurf wird gleich anders geschrieben) */
export function holdDraft(id: string) { clearTimeout(timers.get(id)); timers.delete(id) }
export async function dropDraft(id: string) {
  holdDraft(id)
  await write(s => { s('drafts').delete(id) }).catch(() => {})
}

/** Entwurf, den das Zielgeraet beim Oeffnen gleich zeigen soll („Weiter“) */
let wanted: string | null = null
export function wantDraft(id: string) { wanted = id }
export function takeWanted() { const w = wanted; wanted = null; return w }

export const clockText = (at: number) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
