export const $ = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) =>
  root.querySelector(s) as T
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) =>
  [...root.querySelectorAll(s)] as T[]

/** Text sicher in HTML einsetzen */
export const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Dezimalzahl deutsch formatieren */
export const num = (n: number, d = 2) => n.toFixed(d).replace('.', ',')

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Speicher voll oder gesperrt */ }
}
