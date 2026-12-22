import { $, esc, load, save } from '../lib/dom'
import { forms, curForm, fmtM, selectForm, addForm, removeForm } from '../lib/forms'
import { activeGroupId } from '../lib/groups'
import { current, joinSession, saveCurrent, startOfflineSolo, startSession, startSolo } from '../lib/current'
import { currentSpot, position, weatherAt, type Weather } from '../lib/weather'
import { clockText, drafts, dropDraft, wantDraft, type Draft } from '../lib/drafts'
import { sessionLabel } from '../lib/forms'
import { supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { errorText, profile } from '../lib/user'
import { allArenas, groupTracks, lastArenaId, setLastArena, type Arena, type Track } from '../lib/tracks'
import { suggestGround, windAlong, type Ground } from '../lib/wind'
import { groundChips, pickGround, windBox, wxGrid } from '../lib/condui'
import { KIND_NAMES, RELAY_DIST, START_DISTS, type Kind } from '../lib/modes'

const PEN = '<svg viewBox="0 0 24 24"><path d="M4 20h4L18.4 9.6a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.6 8.4l3 3"/></svg>'
const TRACK = 'sprintapp.track'   // zuletzt gewaehlte Strecke ('' = ohne Strecke)
const MODE = 'sprintapp.mode'     // Ticket 21: Sprint, Start ueben, Staffel
const SDIST = 'sprintapp.startdist'

/** Ort und Wetter, die an die neue Session gehen */
type Spot = { place: string; lat: number | null; lon: number | null; weather: Weather | null }

export default function session(el: HTMLElement) {
  const now = new Date()
  const when = now.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) +
    ' · ' + now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  el.innerHTML = `
  <div id="drafts"></div>
  <h1>Neue Session</h1>
  <div class="seg" id="mode">${KIND_NAMES.map(([k, n]) => `<button type="button" data-k="${k}">${n}</button>`).join('')}</div>
  <div id="modebox"></div>
  <div class="card">
   <div class="row"><div class="grow"><b id="aname">Arena wird geladen …</b><div class="muted" id="aplace">${when}</div></div>
   <select class="shoe" id="asel" hidden style="width:auto;max-width:48%" aria-label="Arena wählen"></select></div>
  </div>
  <button class="ghost full" data-go="arena" style="margin:-4px 0 0">Arenen und Strecken ›</button>
  <div id="sprintbox">
  <h2>Strecke</h2>
  <div class="seg" id="tracks" style="flex-wrap:wrap"></div>
  <p class="muted" id="thint" hidden style="margin:-4px 0 12px"></p>
  <div id="free">
   <div class="seg" id="forms"></div>
   <div class="card" id="formedit" hidden>
    <div class="chips" id="formlist"></div>
    <div class="addrow">
     <div class="field"><input type="text" inputmode="decimal" id="newform" placeholder="neue Distanz"><span class="unit">m</span></div>
     <button type="button" class="pri" id="addform">Hinzufügen</button>
    </div>
    <div class="hint" id="formhint">Über das × entfernst du eine Distanz.</div>
   </div>
  </div>
  </div>
  <div class="card" id="wx">
   <div class="row"><span class="muted" id="wxtitle">Wetter</span><span class="muted" style="font-size:12px" id="wxsrc">automatisch</span></div>
   <div id="wxbody"><p class="muted" style="margin-top:8px">Wetter wird geladen …</p></div>
  </div>
  <div class="h2row"><h2>Boden</h2><span class="muted" id="gsug">optional</span></div>
  <div id="gbox"></div>
  <h2>Dieses Handy ist</h2>
  ${activeGroupId ? '' : '<p class="note" style="color:var(--bad);margin-bottom:10px">Tritt zuerst einer Gruppe bei oder leg eine an.</p>'}
  <p class="note" id="offnote" hidden style="color:var(--go);margin:0 0 10px">Offline: nur „Allein“ geht. Die Zeiten werden hochgeladen, sobald du wieder Netz hast.</p>
  <button class="pri full" id="as-start">Startgerät · Kommando und Schuss</button>
  <button class="full" id="as-goal" style="margin-top:8px;background:rgba(53,208,230,.15);color:var(--finish)">Zielgerät · filmt die Ziellinie</button>
  <button class="full" id="as-solo" style="margin-top:8px">Allein · ein Handy am Ziel macht alles</button>
  <form class="card" id="codeform" hidden style="margin-top:12px">
   <label class="muted" for="code">Sync-Code vom Startgerät</label>
   <div class="addrow" style="margin-top:6px"><div class="field"><input id="code" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" autocomplete="off" placeholder="0 0 0 0" style="text-align:center;letter-spacing:.3em"></div><button class="pri" type="submit">Verbinden</button></div>
  </form>
  <p class="note" id="smsg" role="status" style="color:var(--bad)"></p>`

  let arenas: Arena[] = []
  let arena: Arena | null = null
  let tracks: Track[] = []
  let track: Track | null = null
  let ground: Ground | null = null
  let mode = load<Kind>(MODE, 'sprint')
  if (!['sprint', 'start', 'relay'].includes(mode)) mode = 'sprint'
  let startDist = load<number>(SDIST, 30)
  if (!START_DISTS.includes(startDist)) startDist = 30
  /** Strecke gilt nur im normalen Sprint */
  const effTrack = () => mode === 'sprint' ? track : null
  let spot: Promise<Spot> = Promise.resolve({ place: '', lat: null, lon: null, weather: null })
  let shown: Spot | null = null
  let alive = true
  const wxCache = new Map<string, Promise<Weather | null>>()
  const online = () => navigator.onLine

  // ---------- Ticket 26: angefangene Laeufe ----------
  let open: Draft[] = []
  const showDrafts = async () => {
    open = await drafts(profile?.id)
    if (!alive) return
    $('#drafts', el).innerHTML = open.map(d => {
      const day = new Date(d.at).toDateString() === now.toDateString() ? '' : new Date(d.at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) + ', '
      return `<div class="card pending"><b>Ungespeicherter Lauf von ${esc(day + clockText(d.at))}</b>
      <div class="muted">${esc(sessionLabel(d.cur))} · ${d.markers.length === 1 ? '1 Zeit' : `${d.markers.length} Zeiten`}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="pri" data-d="${esc(d.id)}" data-act="open" style="flex:2">Weiter</button><button data-d="${esc(d.id)}" data-act="del" style="flex:1">Verwerfen</button></div></div>`
    }).join('')
  }
  $('#drafts', el).onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-act]')
    const d = open.find(x => x.id === b?.dataset.d)
    if (!b || !d) return
    if (b.dataset.act === 'open') { saveCurrent(d.cur); wantDraft(d.id); go('goal'); return }
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Wirklich?'; b.style.color = 'var(--bad)'; return }
    await dropDraft(d.id)
    void showDrafts()
  }
  void showDrafts()

  // ---------- Arena und Strecke ----------
  const renderArena = () => {
    $('#aname', el).textContent = arena ? arena.name : 'Ohne Arena'
    $('#aplace', el).textContent = (arena?.place ? arena.place + ' · ' : '') + when
    const sel = $<HTMLSelectElement>('#asel', el)
    sel.hidden = arenas.length < 2
    sel.innerHTML = arenas.map(a => `<option value="${esc(a.id)}"${a.id === arena?.id ? ' selected' : ''}>${esc(a.name)}</option>`).join('')
  }
  const renderTracks = () => {
    const box = $('#tracks', el)
    box.innerHTML = tracks.map(t => `<button type="button" data-t="${esc(t.id)}" class="${t.id === track?.id ? 'on' : ''}">${esc(t.name)}</button>`).join('') +
      `<button type="button" data-t="" class="${track ? '' : 'on'}">Ohne Strecke</button>`
    $('#free', el).hidden = !!track
    const h = $('#thint', el)
    h.hidden = !!tracks.length || !arena
    h.textContent = 'In dieser Arena hat deine Gruppe noch keine Strecke. Leg sie unter „Arenen und Strecken“ an, dann kommt der Wind längs der Bahn dazu.'
  }
  const chooseTrack = (t: Track | null) => {
    track = t
    save(TRACK, t?.id ?? '')
    if (t) selectForm(forms.includes(t.distance) ? t.distance : curForm)
    renderTracks()
    loadWeather()
  }
  const loadTracks = async () => {
    if (!arena || !activeGroupId) { tracks = []; chooseTrack(null); return }
    tracks = await groupTracks(activeGroupId, arena.id).catch(() => [] as Track[])
    if (!alive) return
    const last = load<string | null>(TRACK, null)
    const pick = last === '' ? null : tracks.find(t => t.id === last) ?? tracks.find(t => t.distance === curForm) ?? tracks[0] ?? null
    chooseTrack(pick)
  }
  $<HTMLSelectElement>('#asel', el).onchange = e => {
    arena = arenas.find(a => a.id === (e.target as HTMLSelectElement).value) ?? null
    if (arena) setLastArena(arena.id)
    renderArena(); void loadTracks()
  }
  $('#tracks', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-t]')
    if (b) chooseTrack(tracks.find(t => t.id === b.dataset.t) ?? null)
  }

  // ---------- Modus (Ticket 21) ----------
  const renderMode = () => {
    el.querySelectorAll<HTMLElement>('#mode button').forEach(b => b.classList.toggle('on', b.dataset.k === mode))
    $('#sprintbox', el).hidden = mode !== 'sprint'
    $('#modebox', el).innerHTML = mode === 'start' ? `
      <h2>Start üben</h2>
      <div class="seg" id="sdist">${START_DISTS.map(n => `<button type="button" data-d="${n}" class="${n === startDist ? 'on' : ''}">${n} m</button>`).join('')}</div>
      <p class="muted" style="margin:-4px 0 12px">Einzelstarts mit eigenen Bestzeiten „Start ${startDist} m“, getrennt von normalen Läufen.</p>`
      : mode === 'relay' ? `
      <div class="card"><b>Staffel 4 × 100 m</b>
       <p class="muted" style="margin:6px 0 0">Das Zielgerät misst die Gesamtzeit. Das Startgerät wird nach dem Schuss zum Wechselgerät: Wer im Innenraum steht, tippt bei jedem Stabwechsel. Die vier Läufer wählst du am Zielgerät.</p></div>` : ''
    const sd = el.querySelector<HTMLElement>('#sdist')
    if (sd) sd.onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-d]')
      if (b) { startDist = +b.dataset.d!; save(SDIST, startDist); renderMode() }
    }
    busy(false)
  }
  $('#mode', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-k]')
    if (!b || b.dataset.k === mode) return
    mode = b.dataset.k as Kind; save(MODE, mode)
    renderMode(); loadWeather()
  }

  // ---------- Wetter ----------
  const at = (t: Track) => `${t.finish[0].toFixed(3)},${t.finish[1].toFixed(3)}`
  function loadWeather() {
    const t = effTrack()
    if (t) {
      // Wetter fuer die Koordinaten der Strecke (Ziel), Ort = Arena
      const k = at(t)
      if (!wxCache.has(k)) wxCache.set(k, online() ? weatherAt(t.finish[0], t.finish[1]).catch(() => null) : Promise.resolve(null))
      spot = wxCache.get(k)!.then(weather => ({ place: arena?.name ?? t.name, lat: t.finish[0], lon: t.finish[1], weather }))
    } else {
      spot = currentSpot().then(s => ({ ...s }) as Spot).catch(() => ({ place: '', lat: null, lon: null, weather: null }))
    }
    $('#wxtitle', el).textContent = t ? 'Wetter jetzt an der Bahn' : 'Wetter am Standort'
    $('#wxbody', el).innerHTML = '<p class="muted" style="margin-top:8px">Wetter wird geladen …</p>'
    const mine = spot
    void mine.then(s => {
      if (!alive || mine !== spot) return
      shown = s
      const wa = t && s.weather && t.distance < 300 && !t.loop ? windAlong(s.weather.wind, s.weather.windDir, t.bearing) : null
      $('#wxsrc', el).textContent = s.weather ? 'automatisch' : online() ? '' : 'offline'
      $('#wxbody', el).innerHTML = s.weather
        ? wxGrid(s.weather) + windBox(wa) + (t ? '' : `<div class="muted" style="margin-top:8px">${esc(s.place || 'Ohne Standort')}</div>`)
        : `<p class="muted" style="margin-top:8px">${online() ? 'Wetter unbekannt.' : 'Offline gibt es kein Wetter. Die App holt es beim Hochladen aus dem Wetterarchiv nach.'}</p>`
      renderGround()
    })
  }

  // ---------- Boden ----------
  const renderGround = () => {
    const w = shown?.weather
    const sug = w ? suggestGround(w.rain3h ?? w.precip, w.temp) : null
    $('#gsug', el).textContent = sug ? `optional · Vorschlag: ${({ dry: 'trocken', damp: 'feucht', wet: 'nass', frost: 'Frost' })[sug]}` : 'optional'
    $('#gbox', el).innerHTML = groundChips('ground', ground, sug)
  }
  $('#gbox', el).onclick = e => {
    const g = pickGround(e, ground)
    if (g !== undefined) { ground = g; renderGround() }
  }

  // ---------- Handy-Rolle ----------
  const smsg = (t: string) => { $('#smsg', el).textContent = t }
  const busy = (b: boolean) => {
    const off = !online()
    el.querySelectorAll<HTMLButtonElement>('#as-start,#as-goal,#as-solo,#codeform button').forEach(x => {
      const needsNet = x.id !== 'as-solo' || mode === 'relay'
      x.disabled = b || !activeGroupId || (off && needsNet)
    })
    $('#offnote', el).hidden = !off
    $('#offnote', el).textContent = mode === 'relay' ? 'Offline: Staffel braucht Internet.' : 'Offline: nur „Allein“ geht. Die Zeiten werden hochgeladen, sobald du wieder Netz hast.'
    $('#as-start', el).textContent = off ? 'Startgerät · braucht Internet' : 'Startgerät · Kommando und Schuss'
    $('#as-goal', el).textContent = off ? 'Zielgerät · braucht Internet' : 'Zielgerät · filmt die Ziellinie'
    if (off) $('#codeform', el).hidden = true
  }
  const distance = () => mode === 'relay' ? RELAY_DIST : mode === 'start' ? startDist : track?.distance ?? curForm
  const attach = (sid: string) => {
    const g = ground
    spot.then(p => supabase?.rpc('set_session_weather', { sid, place_name: p.place, la: p.lat, lo: p.lon, w: p.weather, gr: g })).catch(() => {})
  }
  const begin = async (solo: boolean) => {
    if (!activeGroupId) return
    busy(true); smsg('')
    try {
      const track = effTrack()
      if (solo && !online()) {
        // Ohne Netz: Session nur auf diesem Handy, Standort per GPS wenn ohne Strecke
        let lat = track?.finish[0] ?? null, lon = track?.finish[1] ?? null
        if (lat == null) {
          const p = await Promise.race([position().catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 4000))])
          if (p) { lat = p.coords.latitude; lon = p.coords.longitude }
        }
        startOfflineSolo({
          oid: crypto.randomUUID(), user: profile!.id, group_id: activeGroupId, distance: distance(), at: new Date().toISOString(),
          track_id: track?.id ?? null, place: arena && track ? arena.name : '', lat, lon, weather: null, ground,
          kind: mode === 'start' ? 'start' : 'sprint'
        })
        go('goal'); return
      }
      if (solo) await startSolo(activeGroupId, distance(), track?.id ?? null, mode)
      else await startSession(activeGroupId, distance(), track?.id ?? null, mode)
      attach(current!.id)
      const w = shown?.weather
      // Ab 300 m und bei Runden kein Wind laengs der Bahn
      if (track && w && track.distance < 300 && !track.loop) saveCurrent({ ...current!, wind: windAlong(w.wind, w.windDir, track.bearing) })
      go(solo ? 'goal' : 'start')
    } catch (e) { smsg(errorText(e)) } finally { if (alive) busy(false) }
  }
  $('#as-start', el).onclick = () => void begin(false)
  $('#as-solo', el).onclick = () => void begin(true)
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

  // ---------- Distanz ohne Strecke (wie bisher) ----------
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
  renderGround()
  renderMode()

  // Arenen laden, die zuletzt gewaehlte vorauswaehlen
  allArenas().then(a => {
    if (!alive) return
    arenas = a
    arena = a.find(x => x.id === lastArenaId) ?? a[0] ?? null
    renderArena()
    return loadTracks()
  }).catch(() => { if (alive) { arenas = []; arena = null; renderArena(); chooseTrack(null) } })

  const net = () => { busy(false); loadWeather() }
  window.addEventListener('online', net)
  window.addEventListener('offline', net)
  return () => { alive = false; window.removeEventListener('online', net); window.removeEventListener('offline', net) }
}
