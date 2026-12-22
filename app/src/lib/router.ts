import { $, $$ } from './dom'

export type View = (el: HTMLElement) => void | (() => void)
type Route = { view: View; tab: string | null }

const routes: Record<string, Route> = {}
let cleanup: void | (() => void)
let guard: (name: string) => string = n => n

/** Prueft vor jedem Screen, ob er erlaubt ist, und liefert sonst einen anderen */
export function setGuard(g: (name: string) => string) { guard = g }

export function route(name: string, view: View, tab: string | null) {
  routes[name] = { view, tab }
}

/** Ticket 26: Frage, bevor ein Screen mit einem laufenden oder offenen Lauf verlassen wird; null = einfach gehen */
let leave: (() => string | null) | null = null
export function setLeave(f: (() => string | null) | null) { leave = f }
export function mayLeave() {
  const q = leave?.()
  if (q && !confirm(q)) return false
  leave = null
  return true
}
window.addEventListener('beforeunload', e => { if (leave?.()) e.preventDefault() })
let shown = ''

export function go(name: string) {
  if (name !== shown && !mayLeave()) return
  if (location.hash !== '#/' + name) location.hash = '#/' + name
  else render()
}

export function current() {
  return location.hash.replace(/^#\/?/, '') || 'login'
}

function render() {
  // Zurueck-Geste: der Screen ist schon gewechselt, bei „Abbrechen“ die Adresse zuruecksetzen
  if (current() !== shown && !mayLeave()) { history.pushState(null, '', '#/' + shown); return }
  const wanted = routes[current()] ? current() : 'login'
  const name = guard(wanted)
  if (name !== wanted) { location.replace('#/' + name); return }
  const r = routes[name]
  shown = name
  leave = null
  if (cleanup) cleanup()
  const main = $('#view')
  main.innerHTML = ''
  main.scrollTop = 0
  // Jeder Screen bekommt einen frischen Behaelter: kommt eine alte Antwort vom Server zu spaet,
  // schreibt sie in den abgehaengten Behaelter und nicht ueber den neuen Screen
  const el = document.createElement('div')
  main.appendChild(el)
  cleanup = r.view(el)
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.go === r.tab))
  $('#tabs').hidden = r.tab === null
}

export function startRouter() {
  window.addEventListener('hashchange', render)
  document.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')
    if (b) go(b.dataset.go!)
  })
  render()
}
