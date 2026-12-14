import { $, $$, esc, num } from '../lib/dom'
import { activeGroupId, myGroups, type Group } from '../lib/groups'
import { bests, byWeather, distances, filterSessions, groupData, perDay, type CondFilter, type RelayRow, type RunRow, type SessionRow } from '../lib/stats'
import { relayLegs } from '../lib/modes'
import { stillAirTime, type WindFilter } from '../lib/wind'
import { errorText } from '../lib/user'
import { fmtM } from '../lib/forms'
import { allShoes, KINDS, shoeBadge, type Shoe } from '../lib/shoes'

export default function stats(el: HTMLElement) {
  el.innerHTML = '<h1>Statistik</h1><p class="muted">Lädt …</p>'
  const gid = activeGroupId
  if (!gid) { el.innerHTML = '<h1>Statistik</h1><p class="sub">Tritt zuerst einer Gruppe bei.</p>'; return }

  let shoes: Shoe[] = []
  Promise.all([myGroups(), groupData(gid), allShoes().catch(() => [] as Shoe[])]).then(([gs, d, sh]) => { shoes = sh; render(gs.find(g => g.id === gid), d.runs, d.sessions, d.relays) })
    .catch(e => { el.innerHTML = `<h1>Statistik</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })

  function render(g: Group | undefined, runs: RunRow[], sessions: SessionRow[], relays: RelayRow[]) {
    const names = new Map(g?.members.map(m => [m.user_id, m.name]))
    const ds = distances(runs, sessions)
    const days = perDay(runs), maxDay = Math.max(1, ...days.map(x => x.n))
    const hasWind = sessions.some(s => s.wind_along != null)
    const hasCond = hasWind || sessions.some(s => s.ground)
    const cf: CondFilter = { wind: '', ground: '' }
    let adj = false
    let cur = ds[0]
    const shown = () => filterSessions(sessions, cf)
    el.innerHTML = `
  <h1>Statistik</h1>
  <p class="sub">${esc(g?.name ?? '')} · ${sessions.length} Sessions · ${runs.length} Sprints</p>
  ${ds.length ? `<div class="seg" id="sf">${ds.map((x, i) => `<button${i ? '' : ' class="on"'} data-f="${x}">${fmtM(x)}</button>`).join('')}</div>
  ${hasCond ? `<div class="filt" id="f-wind" aria-label="Wind"><button data-v="" class="on">Jeder Wind</button><button data-v="tail">Rückenwind</button><button data-v="head">Gegenwind</button><button data-v="calm">ohne Wind (±0,5)</button></div>
  <div class="filt" id="f-ground" aria-label="Boden"><button data-v="" class="on">Jeder Boden</button><button data-v="dry">trocken</button><button data-v="wet">nass</button></div>` : ''}
  <div class="card bars" id="bars"></div>
  ${hasWind ? `<div class="card swrow"><div class="grow"><b>Bestzeiten windbereinigt</b><div class="muted">Eigene Ansicht, geschätzt. Echte Bestzeiten bleiben die gemessenen.</div></div><button type="button" class="switch" id="adjsw" role="switch" aria-checked="false" aria-label="Bestzeiten windbereinigt"><span></span></button></div>` : ''}` : '<div class="card muted">Noch keine gespeicherten Zeiten. Nach der ersten Session siehst du hier Bestzeiten.</div>'}
  <h2>Sprints pro Tag</h2>
  <div class="card" style="padding-bottom:30px"><div class="days">
   ${days.map(x => `<div style="height:${Math.max(2, x.n / maxDay * 100)}%" title="${x.n} Sprints"><span>${esc(x.label)}</span></div>`).join('')}
  </div></div>
  <div id="cond"></div>
  ${relays.length ? `<h2>Staffel 4 × 100 m</h2>${relays.slice().sort((a, b) => a.total - b.total).slice(0, 5).map((r, i) => {
    const legs = relayLegs(r.total, r.exchanges)
    const day = new Date(sessions.find(s => s.id === r.session_id)?.created_at ?? r.created_at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })
    return `<div class="card"><div class="row"><b>${i + 1}.</b><span class="muted grow" style="margin-left:8px">${esc(day)}</span><span class="t" style="${i ? '' : 'color:var(--go)'}">${num(r.total)}</span></div>
      <div class="legs">${r.runners.map((u, j) => `<span>${esc(names.get(u) ?? '?')}${legs ? `<b>${num(legs[j])}</b>` : ''}</span>`).join('')}</div></div>`
  }).join('')}<p class="muted">Staffelzeiten zählen nicht in die Einzel-Bestzeiten.</p>` : ''}
  ${runs.length ? `<details class="all" id="all"><summary>Alle Zeiten · ${runs.length}</summary>
   <div class="filt" id="f-sort" aria-label="Sortierung"><button data-v="date" class="on">Neueste zuerst</button><button data-v="fast">Schnellste zuerst</button><button data-v="slow">Langsamste zuerst</button></div>
   <div class="filt" id="f-dist" aria-label="Lauflänge"><button data-v="0" class="on">Alle</button>${ds.slice().sort((a, b) => a - b).map(x => `<button data-v="${x}">${fmtM(x)}</button>`).join('')}</div>
   ${runs.some(r => r.shoe_kind) ? `<div class="filt" id="f-shoe" aria-label="Schuhe"><button data-v="" class="on">Alle Schuhe</button>${KINDS.map(([k, n]) => `<button data-v="${k}">${n}</button>`).join('')}</div>` : ''}
   <div class="filt" id="f-who" aria-label="Personen">${(g?.members ?? []).map(m => `<button data-v="${esc(m.user_id)}" class="on">${esc(m.name)}</button>`).join('')}</div>
   <div class="card tbl" id="alltbl"></div>
  </details>` : ''}`

    // Tabelle aller Zeiten: sortieren, nach Laenge und Personen filtern
    let sort = 'date', dist = 0, shoe = ''
    const who = new Set(g?.members.map(m => m.user_id) ?? [])
    const table = () => {
      const sess = new Map(shown().map(s => [s.id, s]))
      const box = el.querySelector<HTMLElement>('#alltbl')
      if (!box) return
      const rows = runs
        .map(r => ({ r, s: sess.get(r.session_id) }))
        .filter(x => x.s && (!dist || x.s.distance === dist) && who.has(x.r.user_id) && (!shoe || x.r.shoe_kind === shoe))
        .sort((a, b) => sort === 'fast' ? a.r.time - b.r.time : sort === 'slow' ? b.r.time - a.r.time
          : new Date(b.r.created_at).getTime() - new Date(a.r.created_at).getTime() || a.r.time - b.r.time)
      box.innerHTML = rows.length ? `<table><tr><th>Datum</th><th>Person</th><th class="n">Länge</th><th class="n">Zeit</th></tr>` +
        rows.map(({ r, s }) => `<tr><td>${esc(new Date(r.created_at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }))}</td><td>${esc(names.get(r.user_id) ?? '?')}${r.shoe_kind ? '<br>' + shoeBadge({ kind: r.shoe_kind, id: r.shoe_id ?? null }, shoes) : ''}</td><td class="n">${fmtM(s!.distance)}</td><td class="n"><b>${num(r.time)}</b></td></tr>`).join('') +
        '</table>' : '<p class="muted">Keine Zeiten mit diesem Filter.</p>'
    }
    const one = (id: string, set: (v: string) => void) => {
      const box = el.querySelector<HTMLElement>(id)
      if (!box) return
      box.onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-v]')
        if (!b) return
        box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b))
        set(b.dataset.v!); table()
      }
    }
    one('#f-sort', v => { sort = v })
    one('#f-dist', v => { dist = +v })
    one('#f-shoe', v => { shoe = v })
    const wb = el.querySelector<HTMLElement>('#f-who')
    if (wb) wb.onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-v]')
      if (!b) return
      const u = b.dataset.v!
      if (who.has(u)) who.delete(u); else who.add(u)
      b.classList.toggle('on', who.has(u)); table()
    }
    table()

    const show = (dist: number) => {
      cur = dist
      const ss = shown()
      const b = bests(runs, ss, dist, adj ? (r, s) => s.wind_along == null ? null : stillAirTime(r.time, s.wind_along, s.distance) : undefined)
      const title = `<h2 style="margin-top:0">${adj ? 'Windbereinigt' : 'Bestzeiten'} ${fmtM(dist)}</h2>`
      if (!b.length) {
        $('#bars', el).innerHTML = title + `<p class="muted">${adj ? 'Keine Läufe mit Wind längs der Bahn' : 'Keine Läufe'}${cf.wind || cf.ground ? ' mit diesem Filter' : ''}.</p>`
        $('#cond', el).innerHTML = ''
        return
      }
      const max = b[b.length - 1].time * 1.02, min = b[0].time * 0.8
      $('#bars', el).innerHTML = title + b.map((x, i) =>
        `<div class="b"><span>${esc(names.get(x.user_id) ?? '?')}</span><div class="track"><div class="fill" style="width:${b.length > 1 ? 100 - (x.time - min) / (max - min) * 70 : 100}%;${i ? 'background:var(--finish)' : ''}"></div></div><span class="t" style="font-size:18px">${num(x.time)}</span></div>`).join('')
      const w = byWeather(runs, ss, dist)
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
    // Filter Wind und Boden (Ticket 14), windbereinigt (Ticket 15)
    const cond = (id: string, set: (v: string) => void) => {
      const box = el.querySelector<HTMLElement>(id)
      if (!box) return
      box.onclick = e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-v]')
        if (!b) return
        box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b))
        set(b.dataset.v!); show(cur); table()
      }
    }
    cond('#f-wind', v => { cf.wind = v as WindFilter })
    cond('#f-ground', v => { cf.ground = v as CondFilter['ground'] })
    const sw = el.querySelector<HTMLElement>('#adjsw')
    if (sw) sw.onclick = () => { adj = !adj; sw.classList.toggle('on', adj); sw.setAttribute('aria-checked', String(adj)); show(cur) }
  }
}
