import { $, load, num, save } from '../lib/dom'
import { current, fmtCode, saveCurrent } from '../lib/current'
import { Link, type LinkState, type Msg } from '../lib/link'
import { now } from '../lib/clock'
import { fmtM } from '../lib/forms'
import { go } from '../lib/router'
import { Camera } from '../lib/camera'
import { FrameBuffer, TapDetector, type Snap } from '../lib/finish'

type Lap = { t: number; at: number; t0: number; snaps: Snap[] | null }
const LINE = 'sprintapp.line'

export default function goal(el: HTMLElement) {
  const cur = current
  if (!cur || cur.role !== 'goal') { go('session'); return }
  el.innerHTML = `
  <div class="row"><h1>Zielgerät</h1><span class="chip" id="goalchip"></span></div>
  <p class="sub">${fmtM(cur.distance)} · Session ${fmtCode(cur.code)}. Handy quer an die Ziellinie stellen und die Linie im Bild auf die Ziellinie schieben.</p>
  <div class="cam drag" id="cam"><video id="video" autoplay muted playsinline></video><div class="tag chip fin" id="camstate">● Wartet auf Schuss</div><div class="line" id="line"></div><div class="hint" id="camhint">Kamera wird gestartet …</div></div>
  <div class="card row"><span class="muted">Zeit</span><span class="big" id="clock" style="font-size:44px">0,00</span></div>
  <button class="pri full" id="tap" style="font-size:20px;padding:22px;background:var(--finish)" disabled>Ziel!</button>
  <div id="review"></div>
  <div id="laps" class="card" hidden></div>
  <button class="full" id="stop" hidden>Lauf beenden</button>
  <button class="pri full" id="toassign" style="margin-top:8px" hidden data-go="assign"></button>
  <button class="ghost full" id="leave" style="margin-top:8px">Zielgerät verlassen</button>`

  let t0: number | null = null
  let laps: Lap[] = []
  let base = -1 // Index in cur.runs, sobald der Lauf gespeichert ist
  let raf = 0
  let lineX = load<number>(LINE, 0.5)
  const clock = $('#clock', el), tap = $<HTMLButtonElement>('#tap', el), camState = $('#camstate', el)
  const detector = new TapDetector()
  const buffer = new FrameBuffer()
  const camera = new Camera($<HTMLVideoElement>('#video', el))
  let camOk = false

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
    .catch(() => { $('#camhint', el).textContent = 'Keine Kamera: Zeiten nur per Tippen' })

  const showLink = (s: LinkState) => {
    const g = $('#goalchip', el)
    const v = s.peer && s.synced
    g.className = 'chip' + (v ? ' ok' : '')
    g.textContent = v ? `● Start verbunden · ±${Math.round(s.err ?? 0)} ms` : s.peer ? 'Uhren werden abgeglichen …' : '○ Wartet auf das Startgerät'
  }
  const showRuns = () => {
    const b = $('#toassign', el)
    b.hidden = !cur.runs.length
    b.textContent = `Zeiten zuweisen (${cur.runs.length})`
  }
  const showLaps = () => {
    const l = $('#laps', el)
    l.hidden = !laps.length
    l.innerHTML = laps.map((lap, i) => `<div class="lap"><span class="grow">${i + 1}. im Ziel</span><span class="t">${num(lap.t)} s</span>` +
      (lap.snaps?.length ? `<button data-check="${i}">Prüfen</button>` : camOk ? '<span class="muted" style="width:58px">…</span>' : '') + '</div>').join('')
  }
  $('#laps', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-check]')
    if (b) review(+b.dataset.check!)
  }

  // Zeit Bild fuer Bild pruefen und uebernehmen
  const review = (i: number) => {
    const lap = laps[i], snaps = lap.snaps!, start = lap.t0
    let k = snaps.reduce((best, s, j) => Math.abs(s.t - lap.at) < Math.abs(snaps[best].t - lap.at) ? j : best, 0)
    const box = $('#review', el)
    box.innerHTML = `<div class="card review">
        <div class="row"><b>${i + 1}. im Ziel</b><span class="t" style="color:var(--go)" id="rt"></span></div>
        <div class="cam" style="height:auto;aspect-ratio:16/9;margin:10px 0"><img class="shot" id="rimg" alt=""><div class="line" style="left:calc(${lineX * 100}% - 1.5px)"></div></div>
        <div class="muted" style="text-align:center" id="rinfo"></div>
        <div class="nav"><button id="prev" aria-label="Bild zurück">◀</button><button id="next" aria-label="Bild vor">▶</button></div>
        <div class="row" style="gap:8px;margin-top:8px"><button class="ghost full" id="rcancel">Abbrechen</button><button class="pri full" id="rok">Übernehmen</button></div>
      </div>`
    const draw = () => {
      const s = snaps[k]
      $('#rt', box).textContent = num((s.t - start) / 1000) + ' s'
      $<HTMLImageElement>('#rimg', box).src = s.url
      $<HTMLImageElement>('#rimg', box).alt = `Bild ${k + 1}`
      $('#rinfo', box).textContent = `Bild ${k + 1} von ${snaps.length} · Brust auf der Linie?`
    }
    $('#prev', box).onclick = () => { k = Math.max(0, k - 1); draw() }
    $('#next', box).onclick = () => { k = Math.min(snaps.length - 1, k + 1); draw() }
    $('#rcancel', box).onclick = () => { box.innerHTML = '' }
    $('#rok', box).onclick = () => {
      lap.t = Math.round((snaps[k].t - start) / 10) / 100
      lap.at = snaps[k].t
      if (base >= 0) { cur.runs[base + i].t = lap.t; saveCurrent(cur) }
      box.innerHTML = ''
      showLaps()
    }
    draw()
    box.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const tick = () => {
    if (t0 === null) return
    clock.textContent = num(Math.max(0, (now() - t0) / 1000))
    raf = requestAnimationFrame(tick)
  }
  const stopRun = () => {
    cancelAnimationFrame(raf)
    detector.stop()
    camera.frames(null)
    buffer.flush()
    if (t0 !== null && laps.length) {
      base = cur.runs.length
      cur.runs.push(...laps.map(l => ({ t: l.t, u: null })))
      saveCurrent(cur)
      link.send({ k: 'finish', times: laps.map(l => l.t) })
    }
    t0 = null
    tap.disabled = true
    $('#stop', el).hidden = true
    camState.textContent = laps.length ? '✓ Lauf gespeichert' : '● Wartet auf Schuss'
    showRuns()
  }
  const clearLaps = () => {
    laps.forEach(l => l.snaps?.forEach(s => URL.revokeObjectURL(s.url)))
    laps = []
    base = -1
    $('#review', el).innerHTML = ''
    showLaps()
  }

  const onMsg = (m: Msg) => {
    if (m.k === 'cmd') {
      if (m.w === 'abort') {
        cancelAnimationFrame(raf); detector.stop(); camera.frames(null); buffer.clear()
        t0 = null; clearLaps(); clock.textContent = '0,00'; tap.disabled = true; $('#stop', el).hidden = true
        camState.textContent = '✕ Start abgebrochen'
      } else {
        camState.textContent = m.w === 'marks' ? '● On your marks' : '● Set'
        if (m.w === 'set' && camOk) camera.frames(f => buffer.push(f))
      }
    }
    if (m.k === 'shot') {
      if (t0 !== null) stopRun()
      clearLaps()
      const start = link.toLocal(m.t)
      t0 = start
      if (camOk) camera.frames(f => buffer.push(f))
      detector.start(start, lineX, at => {
        const lap: Lap = { t: Math.round((at - start) / 10) / 100, at, t0: start, snaps: null }
        laps.push(lap)
        showLaps()
        if (camOk) buffer.around(at).then(s => { lap.snaps = s; showLaps() })
      })
      tap.disabled = false
      $('#stop', el).hidden = false
      camState.textContent = '● Läuft'
      cancelAnimationFrame(raf)
      tick()
    }
  }

  let link: Link
  try { link = new Link('goal', cur.id, showLink, onMsg) } catch (e) { camState.textContent = String(e instanceof Error ? e.message : e); camera.close(); return }
  showLink(link.state)
  showRuns()

  tap.onclick = () => { detector.tap(); navigator.vibrate?.(30) }
  $('#stop', el).onclick = stopRun
  $('#leave', el).onclick = () => { saveCurrent(null); go('session') }

  return () => { cancelAnimationFrame(raf); link.close(); camera.close(); buffer.clear(); clearLaps() }
}
