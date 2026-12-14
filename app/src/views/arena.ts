import { $, esc, num } from '../lib/dom'
import { fmtM } from '../lib/forms'
import { activeGroupId, myGroups, type Group } from '../lib/groups'
import { compass, deviation, mapLength, runBearing, type LatLon, type TrackPoints } from '../lib/geo'
import { boundsOf, curvePath, dot, drawTrack, L, satelliteMap } from '../lib/map'
import {
  addTrack, allArenas, arenaView, deleteTrack, groupTracks, lastArenaId, resetArenaView, samePoint, setArenaView, setLastArena,
  trackColor, updateTrack, type Arena, type ArenaView, type Track, type TrackInput
} from '../lib/tracks'
import { errorText, profile } from '../lib/user'

// Ticket 13: Arena mit Satellitenkarte, Strecken der Gruppe anzeigen, anlegen, aendern, loeschen

type Pin = { key: string; label: string; color: string }
type Draft = {
  mode: 'one' | 'std'
  id: string | null          // bestehende Strecke beim Aendern
  name: string; nameTouched: boolean
  dist: number; other: boolean; curve: boolean
  loop: boolean              // ganze Runde: Start = Ziel (Ticket 21)
  same: string               // id der Strecke, deren Ziel uebernommen wird ('' = eigenes Ziel)
  pts: Record<string, LatLon | null>
  sel: string | null          // welcher Punkt als Naechstes gesetzt wird
}

const STD: Pin[] = [
  { key: 'finish', label: 'Gemeinsames Ziel antippen', color: '#ffffff' },
  { key: 's100', label: 'Start 100 m antippen', color: '#35d0e6' },
  { key: 's60', label: 'Start 60 m antippen', color: '#ffb400' },
  { key: 's200', label: 'Start 200 m antippen', color: '#c17cff' },
  { key: 'c200', label: 'Kurvenausgang 200 m antippen (Beginn der Zielgeraden)', color: '#c17cff' }
]
const autoName = (dist: number, curve: boolean) => fmtM(dist) + (curve ? ' Kurve' : '')
const SWITCH = (on: boolean, id: string, label: string) =>
  `<button type="button" class="switch${on ? ' on' : ''}" id="${id}" role="switch" aria-checked="${on}" aria-label="${esc(label)}"><span></span></button>`

export default function arena(el: HTMLElement) {
  let arenas: Arena[] = []
  let ar: Arena | null = null
  let tracks: Track[] = []
  let group: Group | undefined
  let draft: Draft | null = null
  let msg = ''
  let view: ArenaView | null = null   // Ausschnitt der Gruppe (Ticket 20)
  let viewMsg = ''
  let map: L.Map | null = null
  const layer = L.layerGroup()

  el.innerHTML = `<div id="head"><p class="muted" style="margin-top:20px">Lädt …</p></div>
   <div class="mapbox" id="mapbox" hidden><div id="map"></div><div class="maphint" id="maphint" hidden></div></div>
   <div id="below"></div>`
  const head = $('#head', el), below = $('#below', el), box = $('#mapbox', el), hintEl = $('#maphint', el)

  const isGroupAdmin = () => group?.members.find(m => m.user_id === profile?.id)?.role === 'admin'
  const canEdit = (t: Track) => t.created_by === profile?.id || isGroupAdmin()

  // ---------- Entwurf ----------
  const pinsOf = (d: Draft): Pin[] => d.mode === 'std' ? STD : d.loop ? [{ key: 'start', label: 'Start und Ziel antippen', color: trackColor({ distance: d.dist }) }] : [
    ...(d.same ? [] : [{ key: 'finish', label: 'Ziel antippen', color: '#ffffff' }]),
    { key: 'start', label: 'Start antippen', color: trackColor({ distance: d.dist }) },
    ...(d.curve ? [{ key: 'curve', label: 'Kurvenausgang antippen (Beginn der Zielgeraden)', color: trackColor({ distance: d.dist }) }] : [])
  ]
  const finishOf = (d: Draft): LatLon | null => d.loop ? d.pts.start : d.same ? tracks.find(t => t.id === d.same)?.finish ?? null : d.pts.finish
  const nextPin = (d: Draft) => pinsOf(d).find(p => !d.pts[p.key])?.key ?? null
  /** Fertige Strecken aus dem Entwurf (Standard: drei auf einmal) */
  const results = (d: Draft): (TrackInput | null)[] => {
    const f = finishOf(d)
    if (d.mode === 'std') {
      const p = d.pts
      return [
        f && p.s60 ? { name: '60 m', distance: 60, start: p.s60, curve: null, finish: f } : null,
        f && p.s100 ? { name: '100 m', distance: 100, start: p.s100, curve: null, finish: f } : null,
        f && p.s200 && p.c200 ? { name: '200 m Kurve', distance: 200, start: p.s200, curve: p.c200, finish: f } : null
      ]
    }
    if (!f || !d.pts.start || (d.curve && !d.pts.curve) || !(d.dist > 0)) return [null]
    if (d.loop) return [{ name: d.name.trim(), distance: d.dist, start: d.pts.start, curve: null, finish: d.pts.start, loop: true }]
    return [{ name: d.name.trim(), distance: d.dist, start: d.pts.start, curve: d.curve ? d.pts.curve : null, finish: f }]
  }

  const newDraft = (): Draft => ({ mode: 'one', id: null, name: '100 m', nameTouched: false, dist: 100, other: false, curve: false, loop: false, same: '', pts: {}, sel: null })
  const stdDraft = (): Draft => ({ mode: 'std', id: null, name: '', nameTouched: true, dist: 0, other: false, curve: false, loop: false, same: '', pts: {}, sel: null })
  const editDraft = (t: Track): Draft => {
    const shared = tracks.find(o => o.id !== t.id && samePoint(o.finish, t.finish))
    return {
      mode: 'one', id: t.id, name: t.name, nameTouched: true, dist: t.distance, other: ![60, 100, 200].includes(t.distance),
      curve: !!t.curve, loop: !!t.loop, same: t.loop ? '' : shared?.id ?? '', pts: { finish: t.finish, start: t.start, curve: t.curve }, sel: null
    }
  }

  // ---------- Karte ----------
  const drawMap = (fit = false) => {
    if (!map) return
    layer.clearLayers()
    const d = draft
    tracks.forEach((t, i) => {
      if (d?.id === t.id) return
      const g = L.layerGroup().addTo(layer)
      drawTrack(g, t, trackColor(t, i), d ? 3 : 5)
      if (d) g.eachLayer(l => { if (l instanceof L.Path) l.setStyle({ opacity: .45 }); if (l instanceof L.Marker) l.setOpacity(.45) })
    })
    if (d) {
      // Vorschau der neuen Linien
      for (const r of results(d)) if (r) drawTrack(layer, r, trackColor(r), 5)
      if (d.mode === 'one' && !results(d)[0]) {
        const f = finishOf(d), s = d.pts.start, c = d.curve ? d.pts.curve : null
        const col = trackColor({ distance: d.dist })
        if (s && c) L.polyline(curvePath(s, c, f ?? undefined), { color: col, weight: 4, dashArray: '2 9', interactive: false }).addTo(layer)
        else if (s && f && !d.curve) L.polyline([s, f], { color: col, weight: 4, interactive: false }).addTo(layer)
      }
      // Punkte zum Verschieben
      const f = finishOf(d)
      if (d.same && f) L.marker(f, { icon: dot('#ffffff', 'Z', true), interactive: false }).addTo(layer)
      for (const p of pinsOf(d)) {
        const pos = d.pts[p.key]
        if (!pos) continue
        const label = p.key === 'finish' ? 'Z' : p.key.startsWith('c') ? 'K' : 'S'
        const m = L.marker(pos, { icon: dot(p.color, label, true), draggable: true, title: p.label.replace(' antippen', '') }).addTo(layer)
        m.on('dragend', () => { const ll = m.getLatLng(); d.pts[p.key] = [ll.lat, ll.lng]; drawMap(); renderResult() })
      }
    }
    const sel = d ? d.sel ?? nextPin(d) : null
    const pin = d && sel ? pinsOf(d).find(p => p.key === sel) : null
    hintEl.hidden = !d
    hintEl.textContent = pin ? 'Tippe auf der Karte: ' + pin.label.replace(' antippen', '') : 'Alle Punkte gesetzt. Zum Korrigieren Punkte verschieben.'
    box.classList.toggle('picking', !!pin)
    if (fit) {
      const home = view ?? ar
      const b = boundsOf(d ? [...tracks, ...results(d).filter((r): r is TrackInput => !!r)] : tracks)
      // Neue Strecke: im gespeicherten Ausschnitt der Gruppe anfangen (Ticket 20)
      if (d && !d.id && view && !results(d).some(r => r)) map.setView([view.lat, view.lon], view.zoom)
      else if (b) map.fitBounds(b, { padding: [30, 30], maxZoom: 19 })
      else if (home) map.setView([home.lat, home.lon], home.zoom)
    }
  }

  const onMapClick = (e: L.LeafletMouseEvent) => {
    const d = draft
    if (!d) return
    const key = d.sel ?? nextPin(d)
    if (!key) return
    d.pts[key] = [e.latlng.lat, e.latlng.lng]
    d.sel = null
    drawMap(); renderBelow()
  }

  // ---------- Ansicht ----------
  const renderHead = () => {
    if (!ar) return
    const d = draft
    head.innerHTML = `
    ${arenas.length > 1 && !d ? `<div class="seg" id="arenas">${arenas.map(a => `<button data-a="${a.id}"${a.id === ar!.id ? ' class="on"' : ''}>${esc(a.name)}</button>`).join('')}</div>` : ''}
    <h1>${d ? (d.mode === 'std' ? 'Drei Strecken' : d.id ? 'Strecke ändern' : 'Strecke anlegen') : esc(ar.name)}</h1>
    <p class="sub">${d ? esc(ar.name) : `${ar.place ? esc(ar.place) + ' · ' : ''}Strecken deiner Gruppe „${esc(group?.name ?? '')}“`}</p>`
    head.querySelectorAll<HTMLElement>('[data-a]').forEach(b => { b.onclick = () => void openArena(b.dataset.a!) })
  }

  const trackLine = (t: Track, i: number) => {
    const shared = tracks.find(o => o.id !== t.id && samePoint(o.finish, t.finish) && tracks.indexOf(o) < i)
    const parts = t.loop ? ['Ganze Runde, Start = Ziel', 'ohne Wind längs der Bahn']
      : [t.curve ? 'Kurve, dann Zielgerade' : 'Gerade', `Laufrichtung ${compass(t.bearing)} (${Math.round(t.bearing)}°)`]
    if (shared && !t.loop) parts.push('gleiches Ziel wie ' + shared.name)
    parts.push('von ' + t.creator)
    return `<div class="card trk"><span class="tdot" style="background:${trackColor(t, i)}"></span>
      <button class="grow" data-show="${t.id}"><b>${esc(t.name)}</b>${t.name.startsWith(fmtM(t.distance)) ? '' : ` <span class="muted">${fmtM(t.distance)}</span>`}<div class="muted">${esc(parts.join(' · '))}</div></button>
      ${canEdit(t) ? `<button class="ghost" data-edit="${t.id}">Ändern</button>` : ''}</div>`
  }

  const renderList = () => {
    below.innerHTML = `
    ${tracks.length ? tracks.map(trackLine).join('') : `
    <div class="card">
     <b>Noch keine Strecken in dieser Arena</b>
     <p class="muted" style="margin:6px 0 10px">Vorschlag: 60 m, 100 m und 200 m Kurve mit demselben Ziel. Du setzt das Ziel einmal und dann nur noch die Starts.</p>
     <button class="pri full" id="std">Standardstrecken anlegen</button>
    </div>`}
    <button class="${tracks.length ? 'pri ' : ''}full" id="new" style="margin-top:4px">+ Strecke anlegen</button>
    <p class="note">Alle in der Gruppe sehen diese Strecken und dürfen neue anlegen. Ändern dürfen, wer sie angelegt hat, und Gruppen-Admins.</p>
    ${isGroupAdmin() ? `<div class="card">
     <b>Kartenausschnitt</b>
     <p class="muted" style="margin:4px 0 10px">${view ? 'Deine Gruppe hat einen eigenen Ausschnitt gespeichert.' : 'Verschiebe und zoome die Karte so, dass die Bahn gut im Bild ist, und speichere den Ausschnitt für alle in der Gruppe.'}</p>
     <div class="row" style="gap:8px"><button class="full" id="vsave">Ausschnitt speichern</button>${view ? '<button class="ghost full" id="vreset">Zurücksetzen</button>' : ''}</div>
     <p class="note" role="status" id="vmsg">${esc(viewMsg)}</p>
    </div>` : ''}
    <p class="note" role="status" style="color:var(--bad)">${esc(msg)}</p>`
    const on = (id: string, f: () => void) => { const b = below.querySelector<HTMLElement>('#' + id); if (b) b.onclick = f }
    on('std', () => startDraft(stdDraft()))
    on('vsave', () => void (async () => {
      if (!map || !ar || !activeGroupId) return
      const c = map.getCenter()
      const v = { lat: Math.round(c.lat * 1e6) / 1e6, lon: Math.round(c.lng * 1e6) / 1e6, zoom: Math.round(map.getZoom()) }
      try { await setArenaView(activeGroupId, ar.id, v); view = v; viewMsg = 'Ausschnitt gespeichert ✓' } catch (e) { viewMsg = errorText(e) }
      renderList()
    })())
    on('vreset', () => void (async () => {
      if (!ar || !activeGroupId) return
      try { await resetArenaView(activeGroupId, ar.id); view = null; viewMsg = 'Zurückgesetzt' } catch (e) { viewMsg = errorText(e) }
      renderList()
      if (map && !tracks.length) map.setView([ar.lat, ar.lon], ar.zoom)
    })())
    on('new', () => startDraft(newDraft()))
    below.querySelectorAll<HTMLElement>('[data-edit]').forEach(b => { b.onclick = () => { const t = tracks.find(x => x.id === b.dataset.edit); if (t) startDraft(editDraft(t)) } })
    below.querySelectorAll<HTMLElement>('[data-show]').forEach(b => { b.onclick = () => {
      const t = tracks.find(x => x.id === b.dataset.show)
      const bb = t && boundsOf([t])
      if (bb && map) { map.fitBounds(bb, { padding: [40, 40], maxZoom: 19 }); box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }
    } })
  }

  const renderSteps = (d: Draft) => {
    const sel = d.sel ?? nextPin(d)
    const same = d.same ? tracks.find(t => t.id === d.same) : null
    const steps = [
      ...(same ? [`<div class="stp done"><span>✓</span>Ziel übernommen von ${esc(same.name)}</div>`] : []),
      ...pinsOf(d).map((p, i) => {
        const set = !!d.pts[p.key]
        return `<button class="stp${set ? ' done' : ''}${p.key === sel ? ' cur' : ''}" data-pin="${p.key}"><span>${set ? '✓' : i + 1 + (same ? 1 : 0)}</span>${esc(set ? p.label.replace(' antippen', '') : p.label)}${set ? ' <em>neu setzen</em>' : ''}</button>`
      })
    ]
    return `<div class="steps">${steps.join('')}</div>`
  }

  const renderBelow = () => {
    const d = draft
    if (!d) { renderList(); return }
    const others = tracks.filter(t => t.id !== d.id)
    below.innerHTML = `
    ${d.mode === 'one' ? `
    <div class="seg" id="dists">${[60, 100, 200].map(n => `<button data-d="${n}"${!d.other && d.dist === n ? ' class="on"' : ''}>${fmtM(n)}</button>`).join('')}<button data-d="other"${d.other ? ' class="on"' : ''}>Andere</button></div>
    ${d.other ? `<div class="addrow" style="margin:-4px 0 12px"><div class="field"><input id="dist" inputmode="decimal" value="${d.dist > 0 ? String(d.dist).replace('.', ',') : ''}" placeholder="Distanz"><span class="unit">m</span></div></div>` : ''}
    <label class="muted" for="tname">Name</label>
    <input id="tname" class="plain" maxlength="40" value="${esc(d.name)}" style="margin:4px 0 10px">
    ${d.loop ? '' : `<div class="card row"><div class="grow"><b>Mit Kurve</b><div class="muted">Wind zählt dann nur auf der Zielgeraden</div></div>${SWITCH(d.curve, 'curve', 'Mit Kurve')}</div>`}
    ${d.dist >= 300 && !d.curve ? `<div class="card row"><div class="grow"><b>Ganze Runde</b><div class="muted">Start = Ziel, z. B. 400 m. Ohne Wind längs der Bahn.</div></div>${SWITCH(d.loop, 'loop', 'Ganze Runde')}</div>` : ''}
    ${others.length && !d.loop ? `<div class="card"><label class="muted" for="same">Ziel</label>
      <select id="same" class="shoe" style="margin-top:6px"><option value="">Eigenes Ziel setzen</option>${others.map(t => `<option value="${t.id}"${d.same === t.id ? ' selected' : ''}>Gleiches Ziel wie ${esc(t.name)}</option>`).join('')}</select></div>` : ''}` : `
    <p class="sub">Setze das gemeinsame Ziel und dann die drei Starts. Beim 200 m zusätzlich den Kurvenausgang, damit die Richtung der Zielgeraden stimmt.</p>`}
    ${renderSteps(d)}
    <div id="result"></div>
    <div class="row" style="gap:8px;margin-top:10px"><button class="full" id="cancel">Abbrechen</button><button class="pri full" id="save">${d.mode === 'std' ? 'Strecken speichern' : 'Strecke speichern'}</button></div>
    ${d.id ? '<button class="ghost full" id="del" style="margin-top:6px">Strecke löschen</button>' : ''}
    <p class="note" role="status" id="emsg" style="color:var(--bad)">${esc(msg)}</p>`

    const on = (id: string, f: () => void) => { const b = below.querySelector<HTMLElement>('#' + id); if (b) b.onclick = f }
    const rename = () => { if (!d.nameTouched) d.name = d.dist > 0 ? autoName(d.dist, d.curve) : '' }
    below.querySelectorAll<HTMLElement>('[data-d]').forEach(b => { b.onclick = () => {
      if (b.dataset.d === 'other') { d.other = true; d.dist = 0 }
      else { d.other = false; d.dist = +b.dataset.d!; d.curve = d.dist === 200 }
      if (!d.curve) d.pts.curve = null
      if (d.dist < 300) d.loop = false
      rename(); renderBelow(); drawMap()
      if (d.other) below.querySelector<HTMLInputElement>('#dist')?.focus()
    } })
    const di = below.querySelector<HTMLInputElement>('#dist')
    if (di) di.oninput = () => {
      const v = parseFloat(di.value.replace(',', '.').replace(/[^0-9.]/g, ''))
      d.dist = isNaN(v) ? 0 : Math.round(v * 10) / 10
      // Ab 300 m kann es eine Runde sein: Schalter ein- oder ausblenden, ohne das Feld zu verlieren
      const showLoop = d.dist >= 300 && !d.curve
      if (showLoop !== !!below.querySelector('#loop')) { if (!showLoop) d.loop = false; rename(); renderBelow(); drawMap(); const x = below.querySelector<HTMLInputElement>('#dist'); x?.focus(); x?.setSelectionRange(x.value.length, x.value.length); return }
      rename(); const n = below.querySelector<HTMLInputElement>('#tname'); if (n) n.value = d.name
      renderResult(); drawMap()
    }
    const ni = below.querySelector<HTMLInputElement>('#tname')
    if (ni) ni.oninput = () => { d.name = ni.value; d.nameTouched = true; renderResult() }
    on('loop', () => { d.loop = !d.loop; if (d.loop) { d.same = ''; d.pts.finish = null; d.curve = false; d.pts.curve = null } d.sel = null; renderBelow(); drawMap() })
    on('curve', () => { d.curve = !d.curve; if (!d.curve) d.pts.curve = null; rename(); renderBelow(); drawMap() })
    const ss = below.querySelector<HTMLSelectElement>('#same')
    if (ss) ss.onchange = () => { d.same = ss.value; if (d.same) d.pts.finish = null; d.sel = null; renderBelow(); drawMap(true) }
    below.querySelectorAll<HTMLElement>('[data-pin]').forEach(b => { b.onclick = () => {
      d.sel = b.dataset.pin!
      renderBelow(); drawMap()
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    } })
    on('cancel', () => { draft = null; msg = ''; render(true) })
    on('save', () => void save())
    on('del', () => {
      const b = $('#del', below)
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = `Wirklich „${d.name}“ löschen?`; b.style.color = 'var(--bad)'; return }
      void act(() => deleteTrack(d.id!))
    })
    renderResult()
  }

  /** Abstand auf der Karte gegen die Distanz pruefen (Warnung ab 10 %) und Laufrichtung zeigen */
  const renderResult = () => {
    const d = draft
    const out = below.querySelector<HTMLElement>('#result')
    if (!d || !out) return
    const rs = results(d)
    const lines = rs.map(r => {
      if (!r) return ''
      if (r.loop) return `<div class="chk ok"><b>${esc(r.name || fmtM(r.distance))}:</b> Ganze Runde, Start = Ziel. Ab 300 m gibt es keinen Wind längs der Bahn.</div>`
      const len = mapLength(r as TrackPoints), dev = deviation(r, r.distance), b = runBearing(r)
      const dir = `Laufrichtung ${r.curve ? 'der Zielgeraden ' : ''}${compass(b)} (${Math.round(b)}°)`
      return dev > 0.1
        ? `<div class="chk warn"><b>${esc(r.name || fmtM(r.distance))}:</b> Abstand auf der Karte ${Math.round(len)} m, passt nicht gut zu ${fmtM(r.distance)} (${num(dev * 100, 0)} % daneben). Prüfe die Punkte. ${dir}.</div>`
        : `<div class="chk ok"><b>${esc(r.name || fmtM(r.distance))}:</b> Abstand auf der Karte ${Math.round(len)} m ✓ passt zu ${fmtM(r.distance)}. ${dir}.</div>`
    }).join('')
    out.innerHTML = lines
    const btn = below.querySelector<HTMLButtonElement>('#save')
    if (btn) btn.disabled = !rs.every(r => r && r.name && r.distance > 0)
  }

  const startDraft = (d: Draft) => { draft = d; msg = ''; render(true); box.scrollIntoView({ block: 'nearest' }) }

  const act = async (f: () => Promise<void>) => {
    try { await f(); draft = null; msg = '' } catch (e) { msg = errorText(e) }
    await reload()
  }
  const save = async () => {
    const d = draft
    if (!d || !ar || !activeGroupId) return
    const rs = results(d).filter((r): r is TrackInput => !!r)
    const gid = activeGroupId, aid = ar.id
    $<HTMLButtonElement>('#save', below).disabled = true
    if (d.mode === 'one' && d.id) return act(() => updateTrack(d.id!, rs[0]))
    // Ziel gemeinsam: Strecken mit gleichem Ziel bekommen exakt dieselben Koordinaten
    try {
      for (const r of rs) await addTrack(gid, aid, r)
      draft = null; msg = ''
    } catch (e) { msg = errorText(e) }
    await reload()
  }

  const reload = async () => {
    if (!ar || !activeGroupId) return
    try { tracks = await groupTracks(activeGroupId, ar.id) } catch (e) { msg = errorText(e) }
    render(!draft)
  }

  const render = (fit = false) => {
    renderHead(); renderBelow(); drawMap(fit)
  }

  const openArena = async (id: string) => {
    ar = arenas.find(a => a.id === id) ?? arenas[0] ?? null
    if (!ar) return
    setLastArena(ar.id)
    draft = null
    viewMsg = ''
    view = activeGroupId ? await arenaView(activeGroupId, ar.id) : null
    if (!map) {
      box.hidden = false
      map = satelliteMap($('#map', el), view ? { ...ar, ...view } : ar)
      layer.addTo(map)
      map.on('click', onMapClick)
    }
    await reload()
  }

  void (async () => {
    try {
      const groups = await myGroups()
      group = groups.find(g => g.id === activeGroupId)
      if (!group) {
        head.innerHTML = '<h1>Arenen</h1><p class="sub">Tritt zuerst einer Gruppe bei oder leg eine an. Strecken gehören immer zu einer Gruppe.</p><button class="pri full" data-go="group">Zur Gruppe</button>'
        return
      }
      arenas = await allArenas()
      if (!arenas.length) { head.innerHTML = '<h1>Arenen</h1><p class="sub">Es gibt noch keine Arena. Die Migration 0008 legt die NLG Tartanbahn an.</p>'; return }
      await openArena(lastArenaId ?? arenas[0].id)
    } catch (e) {
      head.innerHTML = `<h1>Arenen</h1><p class="note" style="color:var(--bad)">${esc(errorText(e))}</p>`
    }
  })()

  return () => { map?.remove(); map = null }
}
