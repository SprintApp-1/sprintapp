import { $ } from '../lib/dom'
import { forms, curForm, fmtM, selectForm, addForm, removeForm } from '../lib/forms'

const PEN = '<svg viewBox="0 0 24 24"><path d="M4 20h4L18.4 9.6a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.6 8.4l3 3"/></svg>'

export default function session(el: HTMLElement) {
  const now = new Date()
  const when = now.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) +
    ' · ' + now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  el.innerHTML = `
  <h1>Neue Session</h1>
  <div class="card">
   <div class="row"><div><b>Sportplatz Nord</b><div class="muted">${when}</div></div>
   <span class="chip"><span>☀ 11 °C · Wind 14 km/h · trocken</span></span></div>
   <div class="muted" style="margin-top:8px">Wetter und Standort werden automatisch zur Session gespeichert.</div>
  </div>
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
  <button class="pri full" data-go="start">Startgerät · Kommando und Schuss</button>
  <button class="full" style="margin-top:8px;background:rgba(53,208,230,.15);color:var(--finish)" data-go="goal">Zielgerät · filmt die Ziellinie</button>
  <div class="card" style="margin-top:14px"><div class="row"><span>Sync-Code für das zweite Handy</span><b class="t" style="color:var(--go)">4 8 2 7</b></div></div>`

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
