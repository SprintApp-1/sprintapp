import { $, num } from '../lib/dom'
import { current, fmtCode, saveCurrent } from '../lib/current'
import { Link, type LinkState, type Msg } from '../lib/link'
import { now } from '../lib/clock'
import { fmtM } from '../lib/forms'
import { go } from '../lib/router'

export default function goal(el: HTMLElement) {
  const cur = current
  if (!cur || cur.role !== 'goal') { go('session'); return }
  el.innerHTML = `
  <div class="row"><h1>Zielgerät</h1><span class="chip" id="goalchip"></span></div>
  <p class="sub">${fmtM(cur.distance)} · Session ${fmtCode(cur.code)}. Handy quer an die Ziellinie stellen. Die Zeit läuft ab dem Schuss.</p>
  <div class="cam"><div class="tag chip fin" id="camstate">● Wartet auf Schuss</div><div class="lane"></div><div class="line"></div></div>
  <div class="card row"><span class="muted">Zeit</span><span class="big" id="clock" style="font-size:44px">0,00</span></div>
  <button class="pri full" id="tap" style="font-size:20px;padding:22px;background:var(--finish)" disabled>Ziel!</button>
  <div id="laps" class="card" hidden></div>
  <button class="full" id="stop" hidden>Lauf beenden</button>
  <button class="pri full" id="toassign" style="margin-top:8px" hidden data-go="assign"></button>
  <button class="ghost full" id="leave" style="margin-top:8px">Zielgerät verlassen</button>`

  // Zielerkennung per Tippen. Kamera und automatische Erkennung kommen mit Ticket 06/09.
  let t0: number | null = null
  let laps: number[] = []
  let raf = 0
  const clock = $('#clock', el), tap = $<HTMLButtonElement>('#tap', el), cam = $('#camstate', el)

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
    l.innerHTML = laps.map((t, i) => `<div class="row" style="margin:4px 0"><span class="muted">${i + 1}. im Ziel</span><span class="t">${num(t)} s</span></div>`).join('')
  }
  const tick = () => {
    if (t0 === null) return
    clock.textContent = num(Math.max(0, (now() - t0) / 1000))
    raf = requestAnimationFrame(tick)
  }
  const stopRun = () => {
    cancelAnimationFrame(raf)
    if (t0 !== null && laps.length) {
      cur.runs.push(...laps.map(t => ({ t, u: null })))
      saveCurrent(cur)
      link.send({ k: 'finish', times: laps })
    }
    t0 = null
    tap.disabled = true
    $('#stop', el).hidden = true
    cam.textContent = laps.length ? '✓ Lauf gespeichert' : '● Wartet auf Schuss'
    showRuns()
  }

  const onMsg = (m: Msg) => {
    if (m.k === 'cmd') {
      if (m.w === 'abort') { laps = []; t0 = null; cancelAnimationFrame(raf); clock.textContent = '0,00'; tap.disabled = true; $('#stop', el).hidden = true; showLaps(); cam.textContent = '✕ Start abgebrochen' }
      else cam.textContent = m.w === 'marks' ? '● On your marks' : '● Set'
    }
    if (m.k === 'shot') {
      if (t0 !== null) stopRun()
      t0 = link.toLocal(m.t)
      laps = []
      showLaps()
      tap.disabled = false
      $('#stop', el).hidden = false
      cam.textContent = '● Läuft'
      cancelAnimationFrame(raf)
      tick()
    }
  }

  let link: Link
  try { link = new Link('goal', cur.id, showLink, onMsg) } catch (e) { cam.textContent = String(e instanceof Error ? e.message : e); return }
  showLink(link.state)
  showRuns()

  tap.onclick = () => {
    if (t0 === null) return
    laps.push(Math.round((now() - t0) / 10) / 100)
    showLaps()
    navigator.vibrate?.(30)
  }
  $('#stop', el).onclick = stopRun
  $('#leave', el).onclick = () => { saveCurrent(null); go('session') }

  return () => { cancelAnimationFrame(raf); link.close() }
}
