import { esc, num } from '../lib/dom'
import { activeGroupId, myGroups } from '../lib/groups'
import { $ } from '../lib/dom'
import { addPastSession, groupData, isManual, openSession, setConditions } from '../lib/stats'
import { go } from '../lib/router'
import { errorText, profile } from '../lib/user'
import { curForm, fmtM, forms } from '../lib/forms'
import { weatherAtTime } from '../lib/weather'
import { allArenas, groupTracks, type Arena, type Track } from '../lib/tracks'
import { bySession, dropBatches, onQueue, pending, retryBatch, type Batch } from '../lib/offline'
import { sessionLabel } from '../lib/forms'
import { condShort, groundChips, pickGround } from '../lib/condui'
import type { Ground } from '../lib/wind'
import { KIND_NAMES, START_DISTS, type Kind } from '../lib/modes'

export default function hist(el: HTMLElement) {
  el.innerHTML = '<h1>Sessions</h1><p class="muted">Lädt …</p>'
  const gid = activeGroupId
  if (!gid) { el.innerHTML = '<h1>Sessions</h1><p class="sub">Tritt zuerst einer Gruppe bei.</p>'; return }

  let stop = () => {}
  let alive = true
  Promise.all([myGroups(), groupData(gid), pending(profile?.id), groupTracks(gid).catch(() => [] as Track[]), allArenas().catch(() => [] as Arena[])])
  .then(([gs, { sessions, runs, relays }, queued, tracks, arenas]) => {
    const names = new Map(gs.find(g => g.id === gid)?.members.map(m => [m.user_id, m.name]))
    const waiting = bySession((queued as Batch[]).filter(b => b.group_id === gid))
    const arenaName = new Map(arenas.map(a => [a.id, a.name]))
    const members = gs.find(g => g.id === gid)?.members ?? []
    /** Wartende Zeiten einer Session. Hat der Server ein Paket abgelehnt, kann man die Personen aendern (Ticket 27). */
    const waitCard = (bs: Batch[]) => {
      const b = bs[0], n = bs.reduce((a, x) => a + (x.relay ? 1 : x.items.length), 0)
      const date = new Date(b.at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
      const pick = (x: Batch, i: number, u: string) => `<select class="shoe" data-b="${esc(x.bid)}" data-i="${i}" aria-label="Person" style="width:auto;flex:1">${members.some(m => m.user_id === u) ? '' : '<option value="" selected>Person wählen</option>'}${members.map(m => `<option value="${esc(m.user_id)}"${m.user_id === u ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`
      const fix = (x: Batch) => `<div class="fix" style="margin-top:10px"><div class="muted" style="color:var(--bad)">Server lehnt ab: ${esc(errorText(x.error!))}</div>
        ${x.relay ? `<div class="row" style="margin:6px 0"><b>Staffel</b><span class="t">${num(x.relay.total)}</span></div>${x.relay.runners.map((u, i) => `<div class="row" style="margin:6px 0"><span class="muted">${i + 1}.</span>${pick(x, i, u)}</div>`).join('')}`
          : x.items.map((it, i) => `<div class="row" style="margin:6px 0"><span class="t" style="width:64px">${num(it.time)}</span>${pick(x, i, it.user_id)}</div>`).join('')}
        <div style="display:flex;gap:8px;margin-top:8px"><button class="pri" data-b="${esc(x.bid)}" data-act="retry" style="flex:2">Nochmal versuchen</button><button data-b="${esc(x.bid)}" data-act="drop" style="flex:1">Löschen</button></div>
        <p class="note" role="status"></p></div>`
      return `<div class="card pending"><div class="row"><b>${esc(date)}</b><span class="chip">noch nicht hochgeladen</span></div>
        <div class="muted">${b.place ? esc(b.place) + ' · ' : ''}${n} ${b.relay ? (n === 1 ? 'Staffel' : 'Staffeln') : (n === 1 ? 'Sprint' : 'Sprints')} · ${esc(sessionLabel(b))}</div>
        ${bs.filter(x => x.error).map(fix).join('')}</div>`
    }
    const withRuns = sessions.map(s => ({ s, rs: runs.filter(r => r.session_id === s.id), rl: relays.filter(r => r.session_id === s.id) }))
      .filter(x => x.rs.length || x.rl.length || (isManual(x.s) && x.s.created_by === profile?.id))
    const pad = (n: number) => String(n).padStart(2, '0')
    const d0 = new Date()
    const today = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`
    el.innerHTML = `
  <h1>Sessions</h1>
  <p class="sub">${withRuns.length} Sessions · ${runs.length} Sprints</p>
  <div id="wait">${waiting.map(waitCard).join('')}</div>
  <button class="full" id="pastbtn" style="margin-bottom:10px">+ Alte Session nachtragen</button>
  <form class="card" id="pastform" hidden>
   <label class="muted" for="pdate">Datum und Uhrzeit</label>
   <div class="seg" id="pkind" style="margin:0 0 10px">${KIND_NAMES.map(([k, n]) => `<button type="button" data-k="${k}" class="${k === 'sprint' ? 'on' : ''}">${n}</button>`).join('')}</div>
   <div style="display:flex;gap:8px;margin:6px 0 10px"><input type="date" id="pdate" max="${today}" value="${today}" style="flex:2;letter-spacing:0;text-transform:none"><input type="time" id="ptime" value="17:00" style="flex:1;letter-spacing:0"></div>
   ${tracks.length ? `<div id="ptrackbox"><label class="muted" for="ptrack">Strecke</label>
   <select class="shoe" id="ptrack" style="margin:6px 0 10px"><option value="">Ohne Strecke (Distanz wählen)</option>${tracks.map(t => `<option value="${esc(t.id)}">${esc((arenaName.get(t.arena_id) ?? '') + ' · ' + t.name)}</option>`).join('')}</select></div>` : ''}
   <div id="pdistbox"><div class="muted" id="pdistlbl">Distanz</div>
   <div class="seg" id="pdist" style="margin:6px 0 10px">${forms.map(n => `<button type="button" data-d="${n}" class="${n === curForm ? 'on' : ''}">${fmtM(n)}</button>`).join('')}</div>
   <label class="muted" for="pplace">Ort (optional)</label>
   <input id="pplace" maxlength="80" placeholder="z. B. Sportplatz" style="margin:6px 0 10px;letter-spacing:0;text-transform:none"></div>
   <div class="muted">Boden (optional)</div>
   <div id="pground" style="margin-top:6px">${groundChips('pg', null, null)}</div>
   <p class="muted" style="margin:0 0 10px">Mit Strecke holt die App das Wetter für Datum und Uhrzeit aus dem Wetterarchiv. Ändern kannst du es danach in den Details.</p>
   <button class="pri full" type="submit">Weiter zu den Zeiten</button>
   <p class="note" id="pmsg" role="status" style="color:var(--bad)"></p>
  </form>
  ${withRuns.length ? '' : '<div class="card muted">Noch keine Session mit gespeicherten Zeiten.</div>'}
  <div id="slist">${withRuns.map(({ s, rs, rl }) => {
    if (s.kind === 'relay') {
      const date = new Date(s.created_at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
      const best = rl.length ? rl.reduce((a, r) => r.total < a.total ? r : a) : null
      return `<div class="card" data-s="${s.id}" role="button" tabindex="0" style="cursor:pointer"><div class="row"><b>${esc(date)}${isManual(s) ? ' <span class="muted">· nachgetragen</span>' : ''}</b><span class="chip">Staffel</span></div>
      <div class="muted">${esc(s.place ?? 'ohne Ort')} · Staffel 4 × 100 m · ${rl.length} ${rl.length === 1 ? 'Lauf' : 'Läufe'}</div>
      ${best ? `<div class="row" style="margin-top:8px"><span class="muted">${esc(best.runners.map(u => names.get(u) ?? '?').join(' · '))}</span><span class="t" style="color:var(--go)">${num(best.total)}</span></div>` : '<div class="muted" style="margin-top:8px;color:var(--go)">Noch keine Staffel eingetragen</div>'}
      <div class="muted" style="margin-top:6px;text-align:right">Ansehen und bearbeiten ›</div></div>`
    }
    const best = rs.length ? rs.reduce((a, r) => r.time < a.time ? r : a) : null
    const date = new Date(s.created_at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
    const known = s.weather || s.ground || s.wind_along != null
    const where = s.tracks ? `${s.tracks.arenas?.name ?? s.place ?? ''} · ${s.tracks.name}${s.kind === 'start' ? ' · Start üben' : ''}` : `${s.place ?? 'ohne Ort'} · ${fmtM(s.distance)}`
    return `<div class="card" data-s="${s.id}" role="button" tabindex="0" style="cursor:pointer"><div class="row"><b>${esc(date)}${isManual(s) ? ' <span class="muted">· nachgetragen</span>' : ''}</b><span class="chip">${esc(isManual(s) && !known ? new Date(s.created_at).getFullYear() : condShort(s))}</span></div>
      <div class="muted">${esc(where)} · ${rs.length} ${rs.length === 1 ? "Sprint" : "Sprints"}</div>
      ${best ? `<div class="row" style="margin-top:8px"><span class="muted">Bestzeit</span><span class="t" style="color:var(--go)">${num(best.time)} ${esc(names.get(best.user_id) ?? '')}</span></div>` : '<div class="muted" style="margin-top:8px;color:var(--go)">Noch keine Zeiten eingetragen</div>'}
      <div class="muted" style="margin-top:6px;text-align:right">Zeiten ansehen und bearbeiten ›</div></div>`
  }).join('')}</div>`
    $('#wait', el).onclick = async e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-act]')
      const x = (queued as Batch[]).find(q => q.bid === b?.dataset.b)
      if (!b || !x) return
      if (b.dataset.act === 'drop') {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Wirklich?'; b.style.color = 'var(--bad)'; return }
        await dropBatches([x.bid]); return
      }
      const note = b.closest('.fix')!.querySelector<HTMLElement>('.note')!
      const us = [...el.querySelectorAll<HTMLSelectElement>(`#wait select[data-b="${x.bid}"]`)].map(s => s.value)
      if (us.some(u => !u)) { note.textContent = 'Bitte überall eine Person wählen.'; return }
      if (x.relay && new Set(us).size !== 4) { note.textContent = 'Bitte vier verschiedene Läufer wählen.'; return }
      // Schuhmodelle gehoeren zur Person, darum bei einem Wechsel weglassen
      const items = x.items.map((it, i) => us[i] === it.user_id ? it : { user_id: us[i], time: it.time })
      note.textContent = 'Wird hochgeladen …'
      await retryBatch({ ...x, items, ...(x.relay ? { relay: { ...x.relay, runners: us } } : {}) })
    }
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
    let track: Track | null = null
    let ground: Ground | null = null
    let kind: Kind = 'sprint'
    const distChips = () => {
      const list = kind === 'start' ? START_DISTS : forms
      if (!list.includes(dist)) dist = kind === 'start' ? 30 : forms.includes(curForm) ? curForm : forms[0]
      $('#pdist', el).innerHTML = list.map(n => `<button type="button" data-d="${n}" class="${n === dist ? 'on' : ''}">${fmtM(n)}</button>`).join('')
      $('#pdistlbl', el).textContent = kind === 'start' ? 'Distanz (Start üben)' : 'Distanz'
    }
    $('#pkind', el).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-k]')
      if (!b) return
      kind = b.dataset.k as Kind
      el.querySelectorAll<HTMLElement>('#pkind button').forEach(x => x.classList.toggle('on', x === b))
      // Strecke nur fuer normale Sprints, Staffel immer 4 x 100 m
      const tb = el.querySelector<HTMLElement>('#ptrackbox')
      if (tb) tb.hidden = kind !== 'sprint'
      if (kind !== 'sprint') { track = null; if (tsel) tsel.value = '' }
      $('#pdist', el).hidden = kind === 'relay'
      $('#pdistlbl', el).hidden = kind === 'relay'
      $('#pdistbox', el).hidden = !!track
      distChips()
    }
    const tsel = el.querySelector<HTMLSelectElement>('#ptrack')
    if (tsel) tsel.onchange = () => { track = tracks.find(t => t.id === tsel.value) ?? null; $('#pdistbox', el).hidden = !!track }
    $('#pground', el).onclick = e => {
      const g = pickGround(e, ground)
      if (g !== undefined) { ground = g; $('#pground', el).innerHTML = groundChips('pg', ground, null) }
    }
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
        const place = track ? arenaName.get(track.arena_id) ?? '' : $<HTMLInputElement>('#pplace', el).value
        const sid = await addPastSession(gid, kind === 'relay' ? 400 : track?.distance ?? dist, at, place, track?.id ?? null, kind)
        // Wetter aus dem Archiv fuer Ort, Datum und Uhrzeit (Ticket 14), Boden von Hand
        if (track || ground) {
          msg.textContent = track ? 'Wetter wird aus dem Archiv geholt …' : ''
          const lat = track?.finish[0] ?? null, lon = track?.finish[1] ?? null
          const weather = lat != null && lon != null ? await weatherAtTime(lat, lon, at).catch(() => null) : null
          await setConditions(sid, { place, lat, lon, weather, ground }).catch(() => {})
        }
        openSession(sid); go('sdetail')
      } catch (err) { msg.textContent = errorText(err); btn.disabled = false }
    }
    // Nach dem Hochladen die Liste neu laden
    const state = (q: Batch[]) => q.map(x => x.bid + (x.error ?? '')).join()
    const before = state(queued as Batch[])
    const check = () => { void pending(profile?.id).then(q => { if (alive && state(q) !== before) go('hist') }) }
    // Gleich einmal pruefen: waehrend die Liste lud, kann schon etwas hochgeladen worden sein
    if (alive) { stop = onQueue(check); check() }
  }).catch(e => { el.innerHTML = `<h1>Sessions</h1><p style="color:var(--bad)">${esc(errorText(e))}</p>` })
  return () => { alive = false; stop() }
}
