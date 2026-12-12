import { $, $$ } from './dom'

export type View = (el: HTMLElement) => void | (() => void)
type Route = { view: View; tab: string | null }

const routes: Record<string, Route> = {}
let cleanup: void | (() => void)

export function route(name: string, view: View, tab: string | null) {
  routes[name] = { view, tab }
}

export function go(name: string) {
  if (location.hash !== '#/' + name) location.hash = '#/' + name
  else render()
}

export function current() {
  return location.hash.replace(/^#\/?/, '') || 'login'
}

function render() {
  const name = current()
  const r = routes[name] || routes.login
  if (cleanup) cleanup()
  const el = $('#view')
  el.innerHTML = ''
  el.scrollTop = 0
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
