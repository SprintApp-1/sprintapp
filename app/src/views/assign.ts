import { $, esc, num } from '../lib/dom'
import { current, saveCurrent } from '../lib/current'
import { fmtM } from '../lib/forms'
import { myGroups, type Member } from '../lib/groups'
import { submit } from '../lib/offline'
import { errorText, profile } from '../lib/user'

export default function assign(el: HTMLElement) {
  const cur = current
  if (!cur || !cur.runs.length) {
    el.innerHTML = `<h1>Zeiten zuweisen</h1><p class="sub">Noch keine Zeiten gemessen. Die Zeiten entstehen am Zielgerät.</p><button class="pri full" data-go="session">Zur Session</button>`
    return
  }
  const runs = cur.runs
  let members: Member[] = []

  el.innerHTML = `
  <h1>Zeiten zuweisen</h1>
  <p class="sub">${fmtM(cur.distance)} · ${runs.length} Zeiten gemessen. Tippe bei jeder Zeit auf die Person, die gelaufen ist.</p>
  <div id="runs"><p class="muted">Lädt …</p></div>
  <button class="pri full" id="save">Zeiten speichern</button>
  <p class="note" id="savenote" role="status"></p>`

  const render = () => {
    $('#runs', el).innerHTML = runs.map((r, i) => `<div class="card"><div class="row"><b>Zeit ${i + 1}</b><span class="t" style="color:var(--go)">${num(r.t)} s</span></div><div class="assign">` +
      members.map(m => `<button data-i="${i}" data-u="${esc(m.user_id)}" class="${r.u === m.user_id ? 'on' : ''}">${esc(m.name)}</button>`).join('') +
      `<button data-i="${i}" data-del="1" class="ghost" title="Zeit verwerfen">✕</button></div></div>`).join('')
    $<HTMLButtonElement>('#save', el).disabled = !runs.some(r => r.u)
  }
  $('#runs', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-i]')
    if (!b) return
    const i = +b.dataset.i!
    if (b.dataset.del) runs.splice(i, 1)
    else runs[i].u = runs[i].u === b.dataset.u ? null : b.dataset.u!
    saveCurrent(cur)
    render()
  }
  $('#save', el).onclick = async () => {
    const note = $('#savenote', el), btn = $<HTMLButtonElement>('#save', el)
    const done = runs.filter(r => r.u)
    btn.disabled = true
    note.textContent = 'Speichert …'
    try {
      const n = done.length
      await submit({
        oid: cur.id, sid: cur.id, user: profile?.id ?? '', group_id: cur.group_id, distance: cur.distance, at: new Date().toISOString(),
        track_id: null, place: '', lat: null, lon: null, weather: null, ground: null, kind: cur.kind ?? 'sprint',
        items: done.map(r => ({ user_id: r.u!, time: r.t }))
      })
      const open = runs.filter(r => !r.u)
      runs.splice(0, runs.length, ...open)
      saveCurrent(cur)
      note.textContent = `${n} ${n === 1 ? 'Zeit' : 'Zeiten'} gespeichert` + (runs.length ? `, ${runs.length} noch offen` : '')
      if (runs.length) render()
      else { $('#runs', el).innerHTML = '<p class="muted">Alle Zeiten gespeichert.</p>'; btn.hidden = true }
    } catch (e) {
      note.textContent = errorText(e)
      btn.disabled = false
    }
  }

  myGroups().then(gs => {
    members = gs.find(x => x.id === cur.group_id)?.members ?? []
    render()
  }).catch(e => { $('#runs', el).innerHTML = `<p style="color:var(--bad)">${esc(errorText(e))}</p>` })
}
