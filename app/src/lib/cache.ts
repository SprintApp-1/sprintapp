import { load, save } from './dom'

// Zwischenspeicher fuer den Offline-Modus (Ticket 16): letzte Antworten vom Server auf dem Handy
const PREFIX = 'sprintapp.cache.'

/** Sieht der Fehler nach fehlendem Netz aus (und nicht nach einer Antwort vom Server)? */
export function isNetError(e: unknown) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)
  return /fetch|network|load failed|abort|timed? ?out|offline/i.test(m)
}

/** Vom Server laden und merken; ohne Netz die letzte Antwort nehmen */
export async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  // Ohne Netz gar nicht erst fragen: der Client versucht es sonst mehrmals und das dauert
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const c = load<T | null>(PREFIX + key, null)
    if (c !== null) return c
  }
  try {
    const v = await fn()
    save(PREFIX + key, v)
    return v
  } catch (e) {
    const c = load<T | null>(PREFIX + key, null)
    if (c !== null && isNetError(e)) return c
    throw e
  }
}

export const readCache = <T>(key: string) => load<T | null>(PREFIX + key, null)
export const writeCache = (key: string, v: unknown) => save(PREFIX + key, v)

/** Beim Abmelden alles Zwischengespeicherte loeschen */
export function clearCache() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k?.startsWith(PREFIX)) localStorage.removeItem(k)
    }
  } catch { /* egal */ }
}
