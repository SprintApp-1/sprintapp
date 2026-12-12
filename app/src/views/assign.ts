import { $, esc, num } from '../lib/dom'
import { demoRuns, demoUsers } from '../lib/demo'
import { current, saveCurrent, type Run } from '../lib/current'
import { fmtM } from '../lib/forms'
import { myGroups } from '../lib/groups'

export default function assign(el: HTMLElement) {
  const cur = current
  const runs: Run[] = cur?.runs.length ? cur.runs : demoRuns
  let names = demoUsers.map(u => u.name)

  el.innerHTML = `
  <h1>Zeiten zuweisen</h1>
  <p class="sub">${cur ? fmtM(cur.distance) : 'Beispiel'} · ${runs.length} Zeiten gemessen</p>
  <div id="runs"></div>
  <button class="pri full" id="save">Session speichern</button>
  <p class="note" id="savenote"></p>`

  const render = () => {
    $('#runs', el).innerHTML = runs.map((r, i) => `<div class="card"><div class="row"><b>Zeit ${i + 1}</b><span class="t" style="color:var(--go)">${num(r.t)} s</span></div><div class="assign">` +
      names.map(n => `<button data-i="${i}" data-u="${esc(n)}" class="${r.u === n ? 'on' : ''}">${esc(n)}</button>`).join('') + '</div></div>').join('')
  }
  $('#runs', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-u]')
    if (!b) return
    const run = runs[+b.dataset.i!]
    run.u = run.u === b.dataset.u ? null : b.dataset.u!
    if (cur) saveCurrent(cur)
    render()
  }
  $('#save', el).onclick = () => {
    const n = runs.filter(r => r.u).length
    $('#savenote', el).textContent = `${n} von ${runs.length} Zeiten zugewiesen · Speichern kommt mit Ticket 07`
  }
  render()

  // Echte Mitglieder der Gruppe dieser Session
  if (cur) {
    myGroups().then(gs => {
      const g = gs.find(x => x.id === cur.group_id)
      if (g) { names = g.members.map(m => m.name); render() }
    }).catch(() => {})
  }
}
