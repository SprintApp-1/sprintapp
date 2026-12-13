import { $, esc, load, num, save } from '../lib/dom'
import { current, fmtCode, saveCurrent } from '../lib/current'
import { Link, type LinkState, type Msg } from '../lib/link'
import { now } from '../lib/clock'
import { fmtM } from '../lib/forms'
import { go } from '../lib/router'
import { Camera } from '../lib/camera'
import { FirstCrossingDetector, minFinishMs } from '../lib/finish'
import { Recorder, saveVideo } from '../lib/recorder'
import { myGroups, type Member } from '../lib/groups'
import { saveRuns } from '../lib/stats'
import { errorText } from '../lib/user'
import { actx, beep, gunshot, say, unlockSpeech } from '../lib/audio'
import { supabase } from '../lib/supabase'
import { allShoes, decodeShoe, lastShoes, NONE, shoeSelect, type Shoe, type ShoePick } from '../lib/shoes'
import { enqueue, flush } from '../lib/offline'
import { stillAirTime, windText } from '../lib/wind'
import { profile } from '../lib/user'

type Marker = { t: number; u: string | null; auto: boolean; shoe: ShoePick }
const LINE = 'sprintapp.line'
const LEAD = 'sprintapp.solo.lead'
const LEADS = [5, 10, 20, 30]

export default function goal(el: HTMLElement) {
  const cur = current
  if (!cur || (cur.role !== 'goal' && cur.role !== 'solo')) { go('session'); return }
  const solo = cur.role === 'solo'
  el.innerHTML = `
  <div class="row"><h1>${solo ? 'Allein' : 'Zielgerät'}</h1><span class="chip" id="goalchip"></span></div>
  <p class="sub">${fmtM(cur.distance)}${solo ? '' : ` · Session ${fmtCode(cur.code)}`}${cur.offline ? ' · offline' : ''}. Handy fest und quer an die Ziellinie stellen und die Linie im Bild auf die Ziellinie schieben.</p>
  <div id="live">
   <div class="cam drag" id="cam"><video id="video" autoplay muted playsinline></video><div class="tag chip fin" id="camstate">● Wartet auf Schuss</div><div class="line" id="line"></div><div class="hint" id="camhint">Kamera wird gestartet …</div></div>
   <div class="card row"><span class="muted">Zeit</span><span class="big" id="clock" style="font-size:44px">0,00</span></div>
   <button class="pri full" id="stop" hidden style="font-size:20px;padding:20px">Stopp</button>
   ${solo ? `<div class="card" id="solobox">
    <div class="muted">Vorlauf bis „On your marks“</div>
    <div class="seg" id="lead" style="margin:8px 0 10px">${LEADS.map(s => `<button data-s="${s}">${s} s</button>`).join('')}</div>
    <button class="pri full" id="go" style="font-size:20px;padding:18px">Start</button>
    <p class="muted" style="margin-top:8px">Die Kommandos kommen laut aus diesem Handy. Bei weiter Strecke hilft ein Bluetooth-Lautsprecher am Start. Wo das Handy es kann, blitzt beim Schuss die Taschenlampe.</p>
   </div>` : ''}
  </div>
  <div id="review"></div>
  <button class="ghost full" id="leave" style="margin-top:8px">${solo ? 'Session beenden' : 'Zielgerät verlassen'}</button>`

  let lineX = load<number>(LINE, 0.5)
  let adjOn = false
  let t0: number | null = null
  let firstT: number | null = null
  let raf = 0
  let rec: Recorder | null = null
  let members: Member[] = []
  const camera = new Camera($<HTMLVideoElement>('#video', el))
  let camOk = false
  const clock = $('#clock', el), camState = $('#camstate', el)

  let shoes: Shoe[] = []
  let lastShoe = new Map<string, ShoePick>()
  myGroups().then(gs => {
    members = gs.find(g => g.id === cur.group_id)?.members ?? []
    allShoes().then(s => { shoes = s }).catch(() => {})
    lastShoes(members.map(m => m.user_id)).then(m => { lastShoe = m }).catch(() => {})
  }).catch(() => {})

  // Ziellinie verschieben (nicht waehrend eines Laufs)
  const line = $('#line', el), cam = $('#cam', el)
  const placeLine = () => { line.style.left = `calc(${lineX * 100}% - 1.5px)` }
  placeLine()
  cam.onpointerdown = e => {
    if (t0 !== null) return
    cam.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = cam.getBoundingClientRect()
      lineX = Math.min(0.98, Math.max(0.02, (ev.clientX - r.left) / r.width))
      placeLine()
    }
    move(e)
    cam.onpointermove = move
    cam.onpointerup = () => { cam.onpointermove = null; save(LINE, lineX) }
  }

  camera.open()
    .then(() => { camOk = true; $('#camhint', el).textContent = camera.fps ? `${Math.round(camera.fps)} Bilder/s` : '' })
    .catch(() => { $('#camhint', el).textContent = 'Keine Kamera: bitte Kamerazugriff erlauben' })

  const showLink = (s: LinkState) => {
    const g = $('#goalchip', el)
    const v = s.peer && s.synced
    g.className = 'chip' + (v ? ' ok' : '')
    g.textContent = v ? `● Start verbunden · ±${Math.round(s.err ?? 0)} ms` : s.peer ? 'Uhren werden abgeglichen …' : '○ Wartet auf das Startgerät'
  }

  const tick = () => {
    if (t0 === null) return
    clock.textContent = num(Math.max(0, (now() - t0) / 1000))
    raf = requestAnimationFrame(tick)
  }

  const reset = (state: string) => {
    cancelAnimationFrame(raf)
    camera.frames(null)
    rec?.dispose(); rec = null
    t0 = null; firstT = null
    clock.textContent = '0,00'
    $('#stop', el).hidden = true
    $('#review', el).innerHTML = ''
    $('#live', el).hidden = false
    if (solo) $('#solobox', el).hidden = false
    camState.textContent = state
  }

  const startRun = (start: number) => {
    reset('● Läuft')
    t0 = start
    if (camOk) {
      rec = new Recorder(camera.mediaStream)
      const det = new FirstCrossingDetector(minFinishMs(cur.distance))
      det.start(start, lineX, at => {
        firstT = at
        camState.textContent = `✓ Erster im Ziel: ${num((at - start) / 1000)} s`
        navigator.vibrate?.(60)
      })
      const r = rec
      camera.frames(f => { det.frame(f); r.push(f) })
    }
    $('#stop', el).hidden = false
    if (solo) $('#solobox', el).hidden = true
    tick()
  }

  const stopRun = async () => {
    if (t0 === null) return
    cancelAnimationFrame(raf)
    camera.frames(null)
    $('#stop', el).hidden = true
    camState.textContent = 'Aufnahme wird vorbereitet …'
    const start = t0
    if (rec) await rec.stop()
    t0 = null
    review(start)
  }

  // Zeitstrahl: Bilder durchgehen, Marker setzen/verschieben, Personen zuweisen
  const review = (start: number) => {
    const frames = rec?.frames ?? []
    const video = rec?.video() ?? null
    const markers: Marker[] = firstT !== null ? [{ t: firstT, u: null, auto: true, shoe: NONE }] : []
    let sel = markers.length ? 0 : -1
    let k = 0
    const box = $('#review', el)
    $('#live', el).hidden = true
    const nearest = (t: number) => frames.reduce((b, f, j) => Math.abs(f.t - t) < Math.abs(frames[b].t - t) ? j : b, 0)
    if (frames.length && firstT !== null) k = nearest(firstT)
    const secs = (t: number) => num((t - start) / 1000)

    box.innerHTML = `
    <h2>Zeitstrahl</h2>
    ${frames.length ? `<div class="card">
      <div class="cam" style="height:auto;aspect-ratio:16/9;margin:0 0 10px"><img class="shot" id="frame" alt=""><div class="line" style="left:calc(${lineX * 100}% - 1.5px)"></div></div>
      <div class="row"><span class="t" id="ftime" style="color:var(--go)"></span><span class="muted" id="fidx"></span></div>
      <div class="tl"><div class="ticks" id="ticks"></div><input type="range" id="scrub" min="0" max="${frames.length - 1}" step="1" aria-label="Zeitstrahl"></div>
      <div style="display:flex;gap:8px;margin-top:6px"><button id="prev" style="flex:1;font-size:20px" aria-label="Bild zurück">◀</button><button class="pri" id="addm" style="flex:2">+ Zeit hier</button><button id="next" style="flex:1;font-size:20px" aria-label="Bild vor">▶</button></div>
    </div>` : '<div class="card muted">Keine Bilder aufgenommen. Ohne Kamera gibt es keinen Zeitstrahl.</div>'}
    <p class="muted" id="mhint"></p>
    ${cur.wind != null ? `<div class="card swrow"><div class="grow"><b>Windbereinigt anzeigen</b><div class="muted">${esc(windText(cur.wind))} · geschätzte Zeit bei Windstille, wird nicht gespeichert</div></div>${`<button type="button" class="switch${adjOn ? ' on' : ''}" id="adjsw" role="switch" aria-checked="${adjOn}" aria-label="Windbereinigt anzeigen"><span></span></button>`}</div>` : ''}
    <div id="markers"></div>
    <button class="pri full" id="saveall">Zeiten speichern</button>
    <p class="note" id="savemsg" role="status"></p>
    ${video ? '<button class="full" id="savevideo" style="margin-top:8px">Video aufs Handy speichern</button>' : ''}
    <button class="ghost full" id="discard" style="margin-top:8px">Neuer Lauf</button>`

    const showFrame = () => {
      if (!frames.length) return
      const f = frames[k]
      $<HTMLImageElement>('#frame', box).src = f.url
      $('#ftime', box).textContent = secs(f.t) + ' s'
      $('#fidx', box).textContent = `Bild ${k + 1} von ${frames.length}`
      $<HTMLInputElement>('#scrub', box).value = String(k)
    }
    const renderMarkers = () => {
      markers.sort((a, b) => a.t - b.t)
      if (frames.length) {
        const a = frames[0].t, span = Math.max(1, frames[frames.length - 1].t - a)
        $('#ticks', box).innerHTML = markers.map((m, i) => `<i class="${m.auto ? 'auto' : ''}${i === sel ? ' sel' : ''}" style="left:${(m.t - a) / span * 100}%"></i>`).join('')
      }
      $('#mhint', box).textContent = markers.length
        ? 'Tippe bei jeder Zeit die Person an. „Hierhin“ setzt die Zeit auf das angezeigte Bild.'
        : 'Geh mit ◀ ▶ oder dem Regler zu dem Bild, in dem jemand die Linie kreuzt, und tippe auf „+ Zeit hier“.'
      $('#markers', box).innerHTML = markers.map((m, i) => `<div class="card marker${i === sel ? ' sel' : ''}">
        <div class="row"><b>${i + 1}. im Ziel${m.auto ? ' <span class="muted">· automatisch</span>' : ''}</b><div style="text-align:right"><span class="t" style="color:var(--go)">${secs(m.t)} s</span>${adjOn && cur.wind != null ? `<div class="adj">≈ ${num(stillAirTime((m.t - start) / 1000, cur.wind, cur.distance))} ohne Wind</div>` : ''}</div></div>
        <div class="assign">${members.map(p => `<button data-m="${i}" data-u="${esc(p.user_id)}" class="${m.u === p.user_id ? 'on' : ''}">${esc(p.name)}</button>`).join('')}</div>
        ${m.u ? `<div style="margin-top:8px">${shoeSelect(`data-shoe="${i}"`, m.u, m.shoe, shoes)}</div>` : ''}
        <div class="tools">${frames.length ? `<button data-m="${i}" data-act="here">Hierhin</button><button data-m="${i}" data-act="show">Anzeigen</button>` : ''}<button data-m="${i}" data-act="del" class="ghost">Entfernen</button></div>
      </div>`).join('')
      const n = markers.filter(m => m.u).length
      const b = $<HTMLButtonElement>('#saveall', box)
      b.disabled = !n
      b.textContent = n ? `${n} ${n === 1 ? 'Zeit' : 'Zeiten'} speichern` : 'Zeiten speichern'
    }

    if (frames.length) {
      $<HTMLInputElement>('#scrub', box).oninput = e => { k = +(e.target as HTMLInputElement).value; showFrame() }
      $('#prev', box).onclick = () => { k = Math.max(0, k - 1); showFrame() }
      $('#next', box).onclick = () => { k = Math.min(frames.length - 1, k + 1); showFrame() }
      $('#addm', box).onclick = () => {
        const m: Marker = { t: frames[k].t, u: null, auto: false, shoe: NONE }
        markers.push(m)
        markers.sort((a, b) => a.t - b.t)
        sel = markers.indexOf(m)
        renderMarkers()
      }
    }
    $('#markers', box).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-m]')
      if (!b) return
      const m = markers[+b.dataset.m!]
      if (b.dataset.u) {
        m.u = m.u === b.dataset.u ? null : b.dataset.u
        // Schuhe: die zuletzt benutzten dieser Person vorschlagen
        m.shoe = m.u ? (lastShoe.get(m.u) ?? NONE) : NONE
      }
      else if (b.dataset.act === 'here') { m.t = frames[k].t; m.auto = false }
      else if (b.dataset.act === 'show') { k = nearest(m.t); showFrame() }
      else if (b.dataset.act === 'del') { markers.splice(markers.indexOf(m), 1); sel = -1; renderMarkers(); return }
      markers.sort((a, c) => a.t - c.t)
      sel = markers.indexOf(m)
      renderMarkers()
    }
    $('#markers', box).onchange = e => {
      const s = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-shoe]')
      if (s) markers[+s.dataset.shoe!].shoe = decodeShoe(s.value, shoes)
    }
    const adjBtn = box.querySelector<HTMLElement>('#adjsw')
    if (adjBtn) adjBtn.onclick = () => {
      adjOn = !adjOn
      adjBtn.classList.toggle('on', adjOn); adjBtn.setAttribute('aria-checked', String(adjOn))
      renderMarkers()
    }
    $('#saveall', box).onclick = async () => {
      const msg = $('#savemsg', box), btn = $<HTMLButtonElement>('#saveall', box)
      const done = markers.filter(m => m.u)
      btn.disabled = true
      msg.textContent = 'Speichert …'
      try {
        const items = done.map(m => ({ user_id: m.u!, time: Math.round((m.t - start) / 10) / 100, shoe_kind: m.shoe.kind, shoe_id: m.shoe.id }))
        let n = items.length
        if (cur.offline) {
          // Ticket 16: auf dem Handy ablegen, spaeter hochladen
          await enqueue(cur.offline, items)
          if (navigator.onLine) void flush(profile?.id)
        } else n = await saveRuns(cur.id, items)
        for (const m of done) { markers.splice(markers.indexOf(m), 1); if (m.shoe.kind) lastShoe.set(m.u!, m.shoe) }
        sel = -1
        renderMarkers()
        msg.textContent = `${n} ${n === 1 ? 'Zeit' : 'Zeiten'} gespeichert` + (cur.offline ? ', werden hochgeladen, sobald du online bist' : '') + (markers.length ? `, ${markers.length} ohne Person übrig` : '')
      } catch (err) {
        msg.textContent = errorText(err)
        btn.disabled = false
      }
    }
    if (video) {
      $('#savevideo', box).onclick = async () => {
        const r = await saveVideo(video)
        $('#savevideo', box).textContent = r === 'cancelled' ? 'Video aufs Handy speichern' : 'Video gespeichert ✓'
      }
    }
    $('#discard', box).onclick = () => {
      const open = markers.length
      const b = $('#discard', box)
      if (open && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = `${open} Zeiten nicht gespeichert. Trotzdem neuer Lauf?`; b.style.color = 'var(--bad)'; return }
      reset('● Wartet auf Schuss')
    }

    camState.textContent = firstT !== null ? '✓ Lauf aufgenommen' : 'Kein Einlauf erkannt'
    showFrame()
    renderMarkers()
    box.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const onMsg = (m: Msg) => {
    if (m.k === 'cmd') {
      if (m.w === 'abort') { if (t0 !== null) reset('✕ Start abgebrochen'); else if ($('#review', el).innerHTML === '') camState.textContent = '✕ Start abgebrochen' }
      else if (t0 === null && $('#review', el).innerHTML === '') camState.textContent = m.w === 'marks' ? '● On your marks' : '● Set'
    }
    // Ein neuer Start verwirft einen nicht gespeicherten Zeitstrahl
    if (m.k === 'shot') startRun(link!.toLocal(m.t))
  }

  let link: Link | null = null
  let seq: number[] = []
  if (solo) {
    $('#goalchip', el).textContent = 'Ein Handy'
    camState.textContent = '● Bereit'
    let lead = load<number>(LEAD, 10)
    const leadBtns = () => el.querySelectorAll<HTMLButtonElement>('#lead button').forEach(b => b.classList.toggle('on', +b.dataset.s! === lead))
    leadBtns()
    $('#lead', el).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-s]')
      if (b) { lead = +b.dataset.s!; save(LEAD, lead); leadBtns() }
    }
    const goBtn = $<HTMLButtonElement>('#go', el)
    const idle = () => { seq.forEach(clearTimeout); seq = []; goBtn.textContent = 'Start'; goBtn.classList.add('pri') }
    goBtn.onclick = () => {
      if (seq.length) { idle(); window.speechSynthesis?.cancel(); camState.textContent = '✕ Start abgebrochen'; return }
      if (t0 !== null || $('#review', el).innerHTML !== '') return
      unlockSpeech()
      const ctx = actx()
      goBtn.textContent = 'Abbrechen'; goBtn.classList.remove('pri')
      const L = lead * 1000, S = 5000, P = 1500 + Math.random() * 1000
      for (let s = lead; s > 0; s--) {
        seq.push(window.setTimeout(() => { camState.textContent = `● Start in ${s} s`; if (s <= 3) beep(880, 0.12) }, L - s * 1000))
      }
      seq.push(
        window.setTimeout(() => { camState.textContent = '● On your marks'; say('On your marks', 440) }, L),
        window.setTimeout(() => { camState.textContent = '● Set'; say('Set', 660) }, L + S),
        window.setTimeout(() => {
          gunshot()
          flash()
          // Startzeit = wann der Knall aus dem Lautsprecher kommt, auf derselben Uhr wie die Kamera
          const lat = (ctx.outputLatency || ctx.baseLatency || 0) * 1000
          seq = []
          idle()
          startRun(now() + lat)
        }, L + S + P)
      )
    }
  } else {
    try { link = new Link('goal', cur.id, showLink, onMsg) } catch (e) { camState.textContent = String(e instanceof Error ? e.message : e); camera.close(); return }
    showLink(link.state)
  }

  // Taschenlampe kurz an (Android Chrome); iPhone kann das im Browser nicht
  const flash = () => {
    const track = camera.mediaStream?.getVideoTracks()[0]
    if (!track) return
    const torch = (on: boolean) => track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {})
    void torch(true)
    window.setTimeout(() => void torch(false), 400)
  }

  $('#stop', el).onclick = () => void stopRun()
  $('#leave', el).onclick = async () => {
    seq.forEach(clearTimeout)
    if (solo && supabase && !cur.offline) await supabase.rpc('close_session', { sid: cur.id })
    saveCurrent(null)
    go('session')
  }

  return () => { seq.forEach(clearTimeout); cancelAnimationFrame(raf); link?.close(); camera.close(); rec?.dispose() }
}
