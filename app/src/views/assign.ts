import { $, esc, num } from '../lib/dom'
import { demoRuns, demoUsers } from '../lib/demo'
import { curForm, fmtM } from '../lib/forms'

export default function assign(el: HTMLElement) {
  el.innerHTML = `
  <h1>Zeiten zuweisen</h1>
  <p class="sub">Session Sportplatz Nord · ${fmtM(curForm)} · ${demoRuns.length} Läufe gemessen</p>
  <div id="runs"></div>
  <button class="pri full" id="save">Session speichern</button>
  <p class="note" id="savenote"></p>`

  const render = () => {
    $('#runs', el).innerHTML = demoRuns.map((r, i) => `<div class="card"><div class="row"><b>Lauf ${i + 1}</b><span class="t" style="color:var(--go)">${num(r.t)} s</span></div><div class="assign">` +
      demoUsers.map(u => `<button data-i="${i}" data-u="${esc(u.name)}" class="${r.u === u.name ? 'on' : ''}">${esc(u.name)}</button>`).join('') + '</div></div>').join('')
  }
  $('#runs', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-u]')
    if (!b) return
    const run = demoRuns[+b.dataset.i!]
    run.u = run.u === b.dataset.u ? null : b.dataset.u!
    render()
  }
  $('#save', el).onclick = () => {
    const n = demoRuns.filter(r => r.u).length
    $('#savenote', el).textContent = `${n} von ${demoRuns.length} Zeiten zugewiesen · Speichern kommt mit Ticket 07`
  }
  render()
}
