import { $ } from '../lib/dom'
import { forms, curForm, fmtM, selectForm, addForm, removeForm } from '../lib/forms'
import { activeGroupId } from '../lib/groups'
import { current, joinSession, startSession, startSolo } from '../lib/current'
import { currentSpot, weatherText } from '../lib/weather'
import { supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { errorText } from '../lib/user'

const PEN = '<svg viewBox="0 0 24 24"><path d="M4 20h4L18.4 9.6a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.6 8.4l3 3"/></svg>'

export default function session(el: HTMLElement) {
  const now = new Date()
  const when = now.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) +
    ' · ' + now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  el.innerHTML = `
  <h1>Neue Session</h1>
  <div class="card">
   <div class="row"><div><b id="place">Standort wird ermittelt …</b><div class="muted">${when}</div></div>
   <span class="chip"><span id="wx">…</span></span></div>
   <div class="muted" style="margin-top:8px">Wetter und Standort werden automatisch zur Session gespeichert.</div>
  </div>
  <button class="ghost full" data-go="arena" style="margin:-4px 0 0">Arenen und Strecken ›</button>
  <h2>Sprintform</h2>
  <div class="seg" id="forms"></div>
  <div class="card" id="formedit" hidden>
   <div class="chips" id="formlist"></div>
   <div class="addrow">
    <div class="field"><input type="text" inputmode="decimal" id="newform" placeholder="neue Distanz"><span class="unit">m</span></div>
    <button type="button" class="pri" id="addform">Hinzufügen</button>
   </div>
   <div class="hint" id="formhint">Über das × entfernst du eine Distanz.</div>
  </div>
  <h2>Dieses Handy ist</h2>
  ${activeGroupId ? '' : '<p class="note" style="color:var(--bad);margin-bottom:10px">Tritt zuerst einer Gruppe bei oder leg eine an.</p>'}
  <button class="pri full" id="as-start">Startgerät · Kommando und Schuss</button>
  <button class="full" id="as-goal" style="margin-top:8px;background:rgba(53,208,230,.15);color:var(--finish)">Zielgerät · filmt die Ziellinie</button>
  <button class="full" id="as-solo" style="margin-top:8px">Allein · ein Handy am Ziel macht alles</button>
  <form class="card" id="codeform" hidden style="margin-top:12px">
   <label class="muted" for="code">Sync-Code vom Startgerät</label>
   <div class="addrow" style="margin-top:6px"><div class="field"><input id="code" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" autocomplete="off" placeholder="0 0 0 0" style="text-align:center;letter-spacing:.3em"></div><button class="pri" type="submit">Verbinden</button></div>
  </form>
  <p class="note" id="smsg" role="status" style="color:var(--bad)"></p>`

  // Ort und Wetter anzeigen und spaeter an die Session haengen
  const spot = currentSpot()
  spot.then(p => { $('#place', el).textContent = p.place; $('#wx', el).textContent = weatherText(p.weather, true) })
    .catch(() => { $('#place', el).textContent = 'Ohne Standort'; $('#wx', el).textContent = 'Wetter unbekannt' })

  const smsg = (t: string) => { $('#smsg', el).textContent = t }
  const busy = (b: boolean) => { el.querySelectorAll<HTMLButtonElement>('#as-start,#as-goal,#as-solo,#codeform button').forEach(x => { x.disabled = b || !activeGroupId }) }
  busy(false)
  $('#as-start', el).onclick = async () => {
    if (!activeGroupId) return
    busy(true); smsg('')
    try {
      await startSession(activeGroupId, curForm)
      const sid = current!.id
      spot.then(p => supabase?.rpc('set_session_weather', { sid, place_name: p.place, la: p.lat, lo: p.lon, w: p.weather })).catch(() => {})
      go('start')
    } catch (e) { smsg(errorText(e)) } finally { busy(false) }
  }
  $('#as-solo', el).onclick = async () => {
    if (!activeGroupId) return
    busy(true); smsg('')
    try {
      await startSolo(activeGroupId, curForm)
      const sid = current!.id
      spot.then(p => supabase?.rpc('set_session_weather', { sid, place_name: p.place, la: p.lat, lo: p.lon, w: p.weather })).catch(() => {})
      go('goal')
    } catch (e) { smsg(errorText(e)) } finally { busy(false) }
  }
  $('#as-goal', el).onclick = () => {
    const f = $('#codeform', el)
    f.hidden = !f.hidden
    if (!f.hidden) $('#code', el).focus()
  }
  $<HTMLFormElement>('#codeform', el).onsubmit = async e => {
    e.preventDefault()
    busy(true); smsg('')
    try { await joinSession($<HTMLInputElement>('#code', el).value); go('goal') } catch (err) { smsg(errorText(err)) } finally { busy(false) }
  }

  const edit = $('#formedit', el)
  const hint = (t: string) => { $('#formhint', el).textContent = t }
  const renderForms = () => {
    $('#forms', el).innerHTML = forms.map(n => `<button data-f="${n}"${n === curForm ? ' class="on"' : ''}>${fmtM(n)}</button>`).join('') +
      `<button class="edit${edit.hidden ? '' : ' on'}" id="editforms" aria-label="Distanzen bearbeiten" title="Distanzen bearbeiten">${PEN}</button>`
  }
  const renderList = () => {
    $('#formlist', el).innerHTML = forms.map(n => `<span>${fmtM(n)}<button data-del="${n}" aria-label="${fmtM(n)} entfernen">×</button></span>`).join('')
  }

  $('#forms', el).onclick = e => {
    const t = e.target as HTMLElement
    if (t.closest('#editforms')) {
      edit.hidden = !edit.hidden
      if (!edit.hidden) { renderList(); hint('Über das × entfernst du eine Distanz.') }
      renderForms(); return
    }
    const b = t.closest<HTMLElement>('button[data-f]')
    if (b) { selectForm(+b.dataset.f!); renderForms() }
  }
  $('#formlist', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-del]')
    if (!b) return
    if (forms.length < 2) { hint('Eine Distanz muss übrig bleiben.'); return }
    const n = +b.dataset.del!
    removeForm(n); renderForms(); renderList(); hint(fmtM(n) + ' entfernt.')
  }
  const input = $<HTMLInputElement>('#newform', el)
  $('#addform', el).onclick = () => {
    const v = parseFloat(input.value.replace(',', '.').replace(/[^0-9.]/g, ''))
    if (isNaN(v) || v <= 0) { hint('Bitte eine Distanz in Metern eingeben.'); return }
    const n = Math.round(v * 10) / 10
    if (forms.includes(n)) { hint(fmtM(n) + ' gibt es schon.'); return }
    addForm(n); input.value = ''
    renderForms(); renderList(); hint(fmtM(n) + ' hinzugefügt.')
  }
  input.onkeydown = e => { if (e.key === 'Enter') $('#addform', el).click() }
  renderForms()
}
