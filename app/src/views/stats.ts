import { $, $$, esc, num } from '../lib/dom'
import { activeGroupId, myGroups, type Group } from '../lib/groups'
import { bests, byWeather, distances, groupData, perDay, type RunRow, type SessionRow } from '../lib/stats'
import { errorText } from '../lib/user'
import { fmtM } from '../lib/forms'

export default function stats(el: HTMLElement) {
  el.innerHTML = '<h1>Statistik</h1><p class="muted">Lädt …</p>'
  const gid = activeGroupId
  if (!gid) { el.innerHTML = '<h1>Statistik</h1><p class="sub">Tritt zuerst einer Gruppe bei.</p>'; return }

  Promise.all([myGroups(), groupData(gid)]).then(([gs, d]) => render(gs.find(g => g.id === gid), d.runs, d.sessions))
    .catch(e => { el.innerHTML = `<h1>Statistik</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })

  function render(g: Group | undefined, runs: RunRow[], sessions: SessionRow[]) {
    const names = new Map(g?.members.map(m => [m.user_id, m.name]))
    const ds = distances(runs, sessions)
    const days = perDay(runs), maxDay = Math.max(1, ...days.map(x => x.n))
    el.innerHTML = `
  <h1>Statistik</h1>
  <p class="sub">${esc(g?.name ?? '')} · ${sessions.length} Sessions · ${runs.length} Sprints</p>
  ${ds.length ? `<div class="seg" id="sf">${ds.map((x, i) => `<button${i ? '' : ' class="on"'} data-f="${x}">${fmtM(x)}</button>`).join('')}</div>
  <div class="card bars" id="bars"></div>` : '<div class="card muted">Noch keine gespeicherten Zeiten. Nach der ersten Session siehst du hier Bestzeiten.</div>'}
  <h2>Sprints pro Tag</h2>
  <div class="card" style="padding-bottom:30px"><div class="days">
   ${days.map(x => `<div style="height:${Math.max(2, x.n / maxDay * 100)}%" title="${x.n} Sprints"><span>${esc(x.label)}</span></div>`).join('')}
  </div></div>
  <div id="cond"></div>`

    const show = (dist: number) => {
      const b = bests(runs, sessions, dist)
      const max = b[b.length - 1].time * 1.02, min = b[0].time * 0.8
      $('#bars', el).innerHTML = `<h2 style="margin-top:0">Bestzeiten ${fmtM(dist)}</h2>` + b.map((x, i) =>
        `<div class="b"><span>${esc(names.get(x.user_id) ?? '?')}</span><div class="track"><div class="fill" style="width:${b.length > 1 ? 100 - (x.time - min) / (max - min) * 70 : 100}%;${i ? 'background:var(--finish)' : ''}"></div></div><span class="t" style="font-size:18px">${num(x.time)}</span></div>`).join('')
      const w = byWeather(runs, sessions, dist)
      $('#cond', el).innerHTML = w.length ? `<h2>Bedingungen · ${fmtM(dist)}</h2><div class="card"><table><tr><th>Wetter</th><th class="n">Ø Zeit</th><th class="n">Läufe</th></tr>` +
        w.map(x => `<tr><td>${x.label}</td><td class="n">${num(x.avg!)}</td><td class="n">${x.n}</td></tr>`).join('') + '</table></div>' : ''
    }
    if (ds.length) {
      $('#sf', el).onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button')
        if (!b) return
        $$('#sf button', el).forEach(x => x.classList.toggle('on', x === b))
        show(+b.dataset.f!)
      }
      show(ds[0])
    }
  }
}
