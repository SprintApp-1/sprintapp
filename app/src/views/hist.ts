import { esc, num } from '../lib/dom'
import { activeGroupId, myGroups } from '../lib/groups'
import { groupData, openSession } from '../lib/stats'
import { go } from '../lib/router'
import { errorText } from '../lib/user'
import { fmtM } from '../lib/forms'
import { weatherText } from '../lib/weather'

export default function hist(el: HTMLElement) {
  el.innerHTML = '<h1>Sessions</h1><p class="muted">Lädt …</p>'
  const gid = activeGroupId
  if (!gid) { el.innerHTML = '<h1>Sessions</h1><p class="sub">Tritt zuerst einer Gruppe bei.</p>'; return }

  Promise.all([myGroups(), groupData(gid)]).then(([gs, { sessions, runs }]) => {
    const names = new Map(gs.find(g => g.id === gid)?.members.map(m => [m.user_id, m.name]))
    const withRuns = sessions.map(s => ({ s, rs: runs.filter(r => r.session_id === s.id) })).filter(x => x.rs.length)
    el.innerHTML = `
  <h1>Sessions</h1>
  <p class="sub">${withRuns.length} Sessions · ${runs.length} Sprints</p>
  ${withRuns.length ? '' : '<div class="card muted">Noch keine Session mit gespeicherten Zeiten.</div>'}
  <div id="slist">${withRuns.map(({ s, rs }) => {
    const best = rs.reduce((a, r) => r.time < a.time ? r : a)
    const date = new Date(s.created_at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
    return `<div class="card" data-s="${s.id}" role="button" tabindex="0" style="cursor:pointer"><div class="row"><b>${esc(date)}</b><span class="chip">${esc(weatherText(s.weather))}</span></div>
      <div class="muted">${esc(s.place ?? 'ohne Ort')} · ${rs.length} Sprints · ${fmtM(s.distance)}</div>
      <div class="row" style="margin-top:8px"><span class="muted">Bestzeit</span><span class="t" style="color:var(--go)">${num(best.time)} ${esc(names.get(best.user_id) ?? '')}</span></div>
      <div class="muted" style="margin-top:6px;text-align:right">Zeiten ansehen und bearbeiten ›</div></div>`
  }).join('')}</div>`
    const list = el.querySelector<HTMLElement>('#slist')!
    const open = (t: EventTarget | null) => {
      const c = (t as HTMLElement).closest<HTMLElement>('[data-s]')
      if (c) { openSession(c.dataset.s!); go('sdetail') }
    }
    list.onclick = e => open(e.target)
    list.onkeydown = e => { if (e.key === 'Enter') open(e.target) }
  }).catch(e => { el.innerHTML = `<h1>Sessions</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })
}
