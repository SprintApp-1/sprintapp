import { esc } from '../lib/dom'
import { demoSessions } from '../lib/demo'

export default function hist(el: HTMLElement) {
  const sprints = demoSessions.reduce((a, s) => a + s.n, 0)
  el.innerHTML = `
  <h1>Sessions</h1>
  <p class="sub">${demoSessions.length} Sessions · ${sprints} Sprints</p>
  ${demoSessions.map(s => `<div class="card"><div class="row"><b>${esc(s.date)}</b><span class="chip">${esc(s.wx)}</span></div><div class="muted">${esc(s.place)} · ${s.n} Sprints · ${s.dist} m</div><div class="row" style="margin-top:8px"><span class="muted">Bestzeit</span><span class="t" style="color:var(--go)">${esc(s.best)}</span></div></div>`).join('')}`
}
