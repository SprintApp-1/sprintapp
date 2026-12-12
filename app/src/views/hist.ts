import { esc, num } from '../lib/dom'
import { activeGroupId, myGroups } from '../lib/groups'
import { $ } from '../lib/dom'
import { addPastSession, groupData, isManual, openSession } from '../lib/stats'
import { go } from '../lib/router'
import { errorText, profile } from '../lib/user'
import { curForm, fmtM, forms } from '../lib/forms'
import { weatherText } from '../lib/weather'

export default function hist(el: HTMLElement) {
  el.innerHTML = '<h1>Sessions</h1><p class="muted">Lädt …</p>'
  const gid = activeGroupId
  if (!gid) { el.innerHTML = '<h1>Sessions</h1><p class="sub">Tritt zuerst einer Gruppe bei.</p>'; return }

  Promise.all([myGroups(), groupData(gid)]).then(([gs, { sessions, runs }]) => {
    const names = new Map(gs.find(g => g.id === gid)?.members.map(m => [m.user_id, m.name]))
    const withRuns = sessions.map(s => ({ s, rs: runs.filter(r => r.session_id === s.id) })).filter(x => x.rs.length || (isManual(x.s) && x.s.created_by === profile?.id))
    const pad = (n: number) => String(n).padStart(2, '0')
    const d0 = new Date()
    const today = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`
    el.innerHTML = `
  <h1>Sessions</h1>
  <p class="sub">${withRuns.length} Sessions · ${runs.length} Sprints</p>
  <button class="full" id="pastbtn" style="margin-bottom:10px">+ Alte Session nachtragen</button>
  <form class="card" id="pastform" hidden>
   <label class="muted" for="pdate">Datum und Uhrzeit</label>
   <div style="display:flex;gap:8px;margin:6px 0 10px"><input type="date" id="pdate" max="${today}" value="${today}" style="flex:2;letter-spacing:0;text-transform:none"><input type="time" id="ptime" value="17:00" style="flex:1;letter-spacing:0"></div>
   <div class="muted">Distanz</div>
   <div class="seg" id="pdist" style="margin:6px 0 10px">${forms.map(n => `<button type="button" data-d="${n}" class="${n === curForm ? 'on' : ''}">${fmtM(n)}</button>`).join('')}</div>
   <label class="muted" for="pplace">Ort (optional)</label>
   <input id="pplace" maxlength="80" placeholder="z. B. Sportplatz" style="margin:6px 0 10px;letter-spacing:0;text-transform:none">
   <button class="pri full" type="submit">Weiter zu den Zeiten</button>
   <p class="note" id="pmsg" role="status" style="color:var(--bad)"></p>
  </form>
  ${withRuns.length ? '' : '<div class="card muted">Noch keine Session mit gespeicherten Zeiten.</div>'}
  <div id="slist">${withRuns.map(({ s, rs }) => {
    const best = rs.length ? rs.reduce((a, r) => r.time < a.time ? r : a) : null
    const date = new Date(s.created_at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
    return `<div class="card" data-s="${s.id}" role="button" tabindex="0" style="cursor:pointer"><div class="row"><b>${esc(date)}${isManual(s) ? ' <span class="muted">· nachgetragen</span>' : ''}</b><span class="chip">${esc(isManual(s) ? new Date(s.created_at).getFullYear() : weatherText(s.weather))}</span></div>
      <div class="muted">${esc(s.place ?? 'ohne Ort')} · ${rs.length} Sprints · ${fmtM(s.distance)}</div>
      ${best ? `<div class="row" style="margin-top:8px"><span class="muted">Bestzeit</span><span class="t" style="color:var(--go)">${num(best.time)} ${esc(names.get(best.user_id) ?? '')}</span></div>` : '<div class="muted" style="margin-top:8px;color:var(--go)">Noch keine Zeiten eingetragen</div>'}
      <div class="muted" style="margin-top:6px;text-align:right">Zeiten ansehen und bearbeiten ›</div></div>`
  }).join('')}</div>`
    const list = el.querySelector<HTMLElement>('#slist')!
    const open = (t: EventTarget | null) => {
      const c = (t as HTMLElement).closest<HTMLElement>('[data-s]')
      if (c) { openSession(c.dataset.s!); go('sdetail') }
    }
    list.onclick = e => open(e.target)
    list.onkeydown = e => { if (e.key === 'Enter') open(e.target) }

    // Alte Session nachtragen
    const form = $<HTMLFormElement>('#pastform', el)
    let dist = forms.includes(curForm) ? curForm : forms[0]
    $('#pastbtn', el).onclick = () => { form.hidden = !form.hidden }
    $('#pdist', el).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-d]')
      if (!b) return
      dist = +b.dataset.d!
      el.querySelectorAll<HTMLElement>('#pdist button').forEach(x => x.classList.toggle('on', x === b))
    }
    form.onsubmit = async e => {
      e.preventDefault()
      const d = $<HTMLInputElement>('#pdate', el).value, t = $<HTMLInputElement>('#ptime', el).value || '12:00'
      const at = new Date(`${d}T${t}`)
      const msg = $('#pmsg', el), btn = form.querySelector<HTMLButtonElement>('button[type=submit]')!
      if (!d || isNaN(at.getTime())) { msg.textContent = 'Bitte ein Datum wählen.'; return }
      if (at.getTime() > Date.now()) { msg.textContent = 'Das Datum liegt in der Zukunft.'; return }
      btn.disabled = true; msg.textContent = ''
      try {
        const sid = await addPastSession(gid, dist, at, $<HTMLInputElement>('#pplace', el).value)
        openSession(sid); go('sdetail')
      } catch (err) { msg.textContent = errorText(err); btn.disabled = false }
    }
  }).catch(e => { el.innerHTML = `<h1>Sessions</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })
}
