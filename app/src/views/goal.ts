import { $, esc, load, num, save } from '../lib/dom'
import { current, fmtCode, saveCurrent } from '../lib/current'
import { Link, type LinkState, type Msg } from '../lib/link'
import { now } from '../lib/clock'
import { fmtM, sessionLabel } from '../lib/forms'
import { go, mayLeave, setLeave } from '../lib/router'
import { Camera } from '../lib/camera'
import { FirstCrossingDetector, minFinishMs } from '../lib/finish'
import { Recorder, saveVideo } from '../lib/recorder'
import { myGroups, type Member } from '../lib/groups'
import { errorText } from '../lib/user'
import { actx, beep, command, gunshot, preloadSounds, releaseAudio, unlockAudio } from '../lib/audio'
import { bindSoundCard, soundCard } from '../lib/soundui'
import { supabase } from '../lib/supabase'
import { allShoes, decodeShoe, lastShoes, NONE, shoeSelect, type Shoe, type ShoePick } from '../lib/shoes'
import { submit, type Batch } from '../lib/offline'
import { clockText, drafts, dropDraft, holdDraft, putDraft, takeWanted, type Draft, type Marker } from '../lib/drafts'
import { stripCount, worthKeeping } from '../lib/runs'
import { freshShot } from '../lib/msg'
import { stillAirTime, windText } from '../lib/wind'
import { profile } from '../lib/user'
import { relayLegs } from '../lib/modes'
import { angle, boxToFrame, horizontal, mid, moveLine, parseLine, setEnd, vertical, type Line } from '../lib/line'
import { cropAround, fineHalf, fineStart, fmtDelta, fpsOf, lineInCrop, type Crop } from '../lib/scrub'

/** Ein gemessener Lauf. Markierungen stehen auch als Entwurf auf dem Handy (Ticket 26), Bilder nur hier im Speicher. */
type Run = {
  id: string; at: number; start: number
  rec: Recorder | null
  line: Line | null                            // Linie im Videobild beim Start (fuer den Zeitstrahl)
  crop: { c: Crop; line: Line } | null         // Lupe: Ausschnitt um die Linie (Ticket 24)
  firstT: number | null
  markers: Marker[]
  /** Staffel: Stabwechsel vom Wechselgeraet in eigener Uhr, Laeufer, eingetragene Wechsel */
  xchg: number[]; runners: (string | null)[]; exIn: string[]; exTouched: boolean
  /** schon etwas gespeichert / Speichern laeuft gerade */
  saved: boolean; saving: boolean
}
const LINE = 'sprintapp.line'
const LEAD = 'sprintapp.solo.lead'
const LEADS = [5, 10, 20, 30]

export default function goal(el: HTMLElement) {
  const cur = current
  if (!cur || (cur.role !== 'goal' && cur.role !== 'solo')) { go('session'); return }
  const solo = cur.role === 'solo'
  const relay = cur.kind === 'relay'
  el.innerHTML = `
  <div class="row"><h1>${solo ? 'Allein' : 'Zielgerät'}</h1><span class="chip" id="goalchip"></span></div>
  <p class="sub">${cur.kind && cur.kind !== 'sprint' ? sessionLabel(cur) : fmtM(cur.distance)}${solo ? '' : ` · Session ${fmtCode(cur.code)}`}${cur.offline ? ' · offline' : ''}. Handy fest an die Ziellinie stellen und die Linie im Bild auf die Ziellinie legen: ganz verschieben oder an den Enden drehen.</p>
  <div id="parked"></div>
  <div id="live">
   <div class="cam drag" id="cam"><video id="video" autoplay muted playsinline></video><div class="tag chip fin" id="camstate">● Wartet auf Schuss</div>${lineSvg('lsvg')}<div class="lh" id="lh1"></div><div class="lh" id="lh2"></div><div class="hint" id="camhint">Kamera wird gestartet …</div></div>
   <div class="row" id="lineTools" style="gap:6px;margin:-4px 0 10px"><span class="muted grow" id="lineAngle"></span><button type="button" id="lv" style="padding:8px 10px">Senkrecht</button><button type="button" id="lhz" style="padding:8px 10px">Waagerecht</button></div>
   <div class="card row"><span class="muted">Zeit</span><span class="big" id="clock" style="font-size:44px">0,00</span></div>
   <button class="pri full" id="stop" hidden style="font-size:20px;padding:20px">Stopp</button>
   ${solo ? `<div class="card" id="solobox">
    <div class="muted">Vorlauf bis „On your marks“</div>
    <div class="seg" id="lead" style="margin:8px 0 10px">${LEADS.map(s => `<button data-s="${s}">${s} s</button>`).join('')}</div>
    <button class="pri full" id="go" style="font-size:20px;padding:18px">Start</button>
    <p class="muted" style="margin-top:8px">Die Kommandos kommen laut aus diesem Handy. Wo das Handy es kann, blitzt beim Schuss die Taschenlampe.</p>
   </div>${soundCard()}` : ''}
  </div>
  <div id="review"></div>
  <button class="ghost full" id="leave" style="margin-top:8px">${solo ? 'Session beenden' : 'Zielgerät verlassen'}</button>`

  // Ziellinie (Ticket 22): zwei Enden, beliebiger Winkel. Alte Speicherung war nur die x-Position.
  let line: Line = parseLine(load<unknown>(LINE, 0.5))
  const IDLE = solo ? '● Bereit' : '● Wartet auf Schuss'
  let adjOn = false
  let t0: number | null = null
  let live: Run | null = null     // laeuft gerade
  let shown: Run | null = null    // offen im Zeitstrahl
  let newest: Run | null = null   // letzter Schuss, zu ihm gehoeren die Stabwechsel
  let parked: Run[] = []          // noch nicht gespeichert, aeltester zuerst
  let alive = true
  let stopReview = () => {}           // Zeitlupe und Halten-Timer des Zeitstrahls beenden
  let onXchg: (() => void) | null = null
  let redraw: (() => void) | null = null   // Personen kommen spaeter als der Zeitstrahl
  let raf = 0
  let members: Member[] = []
  const camera = new Camera($<HTMLVideoElement>('#video', el))
  let camOk = false
  const clock = $('#clock', el), camState = $('#camstate', el)

  let shoes: Shoe[] = []
  let lastShoe = new Map<string, ShoePick>()
  myGroups().then(gs => {
    members = gs.find(g => g.id === cur.group_id)?.members ?? []
    redraw?.()
    allShoes().then(s => { shoes = s; redraw?.() }).catch(() => {})
    lastShoes(members.map(m => m.user_id)).then(m => { lastShoe = m }).catch(() => {})
  }).catch(() => {})

  // Ziellinie verschieben und drehen (nicht waehrend eines Laufs)
  const cam = $('#cam', el)
  const placeLine = () => {
    drawLine(cam, line)
    for (const [id, x, y] of [['#lh1', line.x1, line.y1], ['#lh2', line.x2, line.y2]] as const) {
      const h = $(id, el); h.style.left = x * 100 + '%'; h.style.top = y * 100 + '%'
    }
    $('#lineAngle', el).textContent = `Winkel ${angle(line)}°`
  }
  placeLine()
  const keep = () => save(LINE, line)
  $('#lv', el).onclick = () => { if (t0 === null) { line = vertical(mid(line).x); placeLine(); keep() } }
  $('#lhz', el).onclick = () => { if (t0 === null) { line = horizontal(mid(line).y); placeLine(); keep() } }
  cam.onpointerdown = e => {
    if (t0 !== null) return
    e.preventDefault()
    cam.setPointerCapture(e.pointerId)
    const r = cam.getBoundingClientRect()
    const at = (ev: PointerEvent) => ({ x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height })
    const p0 = at(e), l0 = line
    // Griff in der Naehe (30 px)? Dann dieses Ende ziehen, sonst die ganze Linie
    const near = (x: number, y: number) => Math.hypot((x - p0.x) * r.width, (y - p0.y) * r.height) < 30
    const end: 0 | 1 | 2 = (e.target as HTMLElement).id === 'lh1' || near(l0.x1, l0.y1) ? 1 : (e.target as HTMLElement).id === 'lh2' || near(l0.x2, l0.y2) ? 2 : 0
    cam.onpointermove = ev => {
      const p = at(ev)
      line = end ? setEnd(line, end, p.x, p.y) : moveLine(l0, p.x - p0.x, p.y - p0.y)
      placeLine()
    }
    cam.onpointerup = cam.onpointercancel = () => { cam.onpointermove = null; keep() }
  }
  /** Linie im Videobild (der Kasten schneidet das Video zu, object-fit: cover) */
  const frameLine = () => {
    const v = $<HTMLVideoElement>('#video', el), r = cam.getBoundingClientRect()
    return boxToFrame(line, r.width, r.height, v.videoWidth, v.videoHeight)
  }

  camera.open()
    .then(() => { camOk = true; $('#camhint', el).textContent = camera.fps ? `${Math.round(camera.fps)} Bilder/s` : '' })
    .catch(() => { $('#camhint', el).textContent = 'Keine Kamera: bitte Kamerazugriff erlauben' })

  const showLink = (s: LinkState) => {
    const g = $('#goalchip', el)
    const v = s.peer && s.synced
    g.className = 'chip' + (v ? ' ok' : '')
    g.textContent = v ? `● Start verbunden · ±${Math.round(s.err ?? 0)} ms` : s.peer ? 'Uhren werden abgeglichen …' : s.down ? '○ Keine Verbindung, neuer Versuch …' : '○ Wartet auf das Startgerät'
  }

  const tick = () => {
    if (t0 === null) return
    clock.textContent = num(Math.max(0, (now() - t0) / 1000))
    raf = requestAnimationFrame(tick)
  }

  /** Ansicht zurueck auf die Kamera. Der Lauf selbst bleibt, wo er ist. */
  const reset = (state: string) => {
    cancelAnimationFrame(raf)
    camera.frames(null)
    camera.crop = null
    stopReview(); stopReview = () => {}
    t0 = null; live = null; shown = null; onXchg = null; redraw = null
    clock.textContent = '0,00'
    $('#stop', el).hidden = true
    $('#review', el).innerHTML = ''
    $('#live', el).hidden = false
    if (solo) $('#solobox', el).hidden = false
    camState.textContent = state
    renderParked()
  }

  // ---------- Ticket 26: nicht gespeicherte Laeufe ----------
  const toDraft = (r: Run): Draft => ({
    id: r.id, user: profile?.id ?? '', cur: { ...cur, runs: [] }, at: r.at, start: r.start,
    markers: r.markers.map(m => ({ ...m })), runners: [...r.runners], exIn: [...r.exIn]
  })
  /** Zeiten und Personen als Entwurf auf dem Handy festhalten */
  const persist = (r: Run) => { if (r.saving) return; if (r.markers.length) putDraft(toDraft(r)); else void dropDraft(r.id) }
  /** Automatisch erkannten Einlauf als erste Zeit uebernehmen */
  const firstMarker = (r: Run) => {
    if (r.firstT !== null && !r.markers.length && !r.saved && !r.saving) { r.markers.push({ t: r.firstT, u: null, auto: true, shoe: NONE }); persist(r) }
  }
  const drop = (r: Run) => { r.rec?.dispose(); r.rec = null; parked = parked.filter(x => x !== r); void dropDraft(r.id) }
  /** Lauf fuer spaeter zuruecklegen. Nur begrenzt viele Laeufe behalten ihre Bilder. */
  const park = (r: Run) => {
    firstMarker(r)
    parked.push(r)
    parked.sort((a, b) => a.at - b.at)
    void Promise.resolve(r.rec?.stop()).then(() => {
      const withPics = parked.filter(x => x.rec?.frames.length)
      for (const x of withPics.slice(0, stripCount(withPics.map(y => y.rec!.frames.length)))) {
        x.rec!.dispose(); x.rec = null
        if (!x.markers.length) { parked = parked.filter(y => y !== x); camState.textContent = `Lauf von ${clockText(x.at)} ohne Zeiten verworfen` }
      }
      if (alive) renderParked()
    })
  }
  const parkOrDrop = (r: Run) => { if (r.markers.length || (!r.saved && r.rec?.frames.length)) park(r); else drop(r) }
  const openRun = async (r: Run) => {
    if (live || shown === r) return
    if (shown) parkOrDrop(shown)
    parked = parked.filter(x => x !== r)
    reset('')
    shown = r
    if (r.rec) await r.rec.stop()
    if (alive && shown === r) { review(r); renderParked() }
  }
  function renderParked() {
    const box = $('#parked', el)
    box.hidden = !!live || !parked.length
    box.innerHTML = `<div class="card"><b>${parked.length === 1 ? '1 Lauf' : `${parked.length} Läufe`} noch zuweisen</b>${parked.map(r => {
      const n = r.markers.length
      return `<div class="row" style="margin-top:8px"><span class="grow">${clockText(r.at)} <span class="muted">· ${n === 1 ? '1 Zeit' : `${n} Zeiten`}${r.rec ? '' : ' · ohne Bilder'}</span></span><button data-run="${esc(r.id)}">Zuweisen</button></div>`
    }).join('')}</div>`
  }
  $('#parked', el).onclick = e => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('button[data-run]')?.dataset.run
    const r = parked.find(x => x.id === id)
    if (r) void openRun(r)
  }
  const wanted = takeWanted()
  void drafts(profile?.id).then(ds => {
    if (!alive) return
    for (const d of ds) {
      if (d.cur.id !== cur.id || d.id === live?.id || d.id === shown?.id || parked.some(r => r.id === d.id)) continue
      parked.push({
        id: d.id, at: d.at, start: d.start, rec: null, line: null, crop: null, firstT: null, markers: d.markers,
        xchg: [], runners: d.runners, exIn: d.exIn, exTouched: true, saved: false, saving: false
      })
    }
    parked.sort((a, b) => a.at - b.at)
    renderParked()
    const w = parked.find(r => r.id === wanted)
    if (w && !shown) void openRun(w)
  })
  setLeave(() => {
    if (live) return 'Der Lauf läuft noch und geht dabei verloren. Trotzdem verlassen?'
    const open = [...parked, ...(shown ? [shown] : [])].filter(r => r.markers.length || (!r.saved && r.rec?.frames.length))
    if (!open.some(r => r.rec?.frames.length)) return null
    return 'Noch nicht alles gespeichert. Gesetzte Zeiten bleiben auf dem Handy, die Bilder zum Nachmessen nicht. Trotzdem verlassen?'
  })

  const startRun = (start: number) => {
    // Ein neuer Schuss verwirft nichts: der alte Lauf wird zurueckgelegt, ausser es war ein Fehlstart
    const old = live
    if (old) { if (worthKeeping(start - old.start, minFinishMs(cur.distance), old.firstT !== null)) park(old); else drop(old) }
    else if (shown) parkOrDrop(shown)
    reset('● Läuft')
    t0 = start
    const run: Run = {
      id: crypto.randomUUID(), at: Date.now(), start, rec: null, line: null, crop: null, firstT: null, markers: [],
      xchg: [], runners: [0, 1, 2, 3].map(i => current?.runners?.[i] ?? null), exIn: ['', '', ''], exTouched: false, saved: false, saving: false
    }
    live = newest = run
    renderParked()
    if (camOk) {
      const rec = run.rec = new Recorder(camera.mediaStream)
      const det = new FirstCrossingDetector(minFinishMs(cur.distance))
      const ln = run.line = frameLine()
      const v = $<HTMLVideoElement>('#video', el)
      if (v.videoWidth && v.videoHeight) {
        const c = cropAround(ln, v.videoWidth, v.videoHeight)
        run.crop = { c, line: lineInCrop(ln, c, v.videoWidth, v.videoHeight) }
      }
      camera.crop = run.crop?.c ?? null
      det.start(start, ln, at => {
        run.firstT = at
        if (live !== run) return
        camState.textContent = `✓ Erster im Ziel: ${num((at - start) / 1000)} s`
        navigator.vibrate?.(60)
      })
      camera.frames(f => { det.frame(f); rec.push(f) })
    }
    $('#stop', el).hidden = false
    if (solo) $('#solobox', el).hidden = true
    tick()
  }

  const stopRun = async () => {
    const run = live
    if (!run) return
    cancelAnimationFrame(raf)
    camera.frames(null)
    camera.crop = null
    $('#stop', el).hidden = true
    camState.textContent = 'Aufnahme wird vorbereitet …'
    if (run.rec) await run.rec.stop()
    // Inzwischen neuer Schuss (dann liegt der Lauf schon bei „noch zuweisen“) oder Ansicht verlassen
    if (live !== run || !alive) return
    t0 = null; live = null; shown = run
    firstMarker(run)
    review(run)
    renderParked()
  }

  // Zeitstrahl: Bilder durchgehen, Marker setzen/verschieben, Personen zuweisen
  const review = (run: Run) => {
    const { start, markers, firstT, runners } = run
    const shotLine = run.line, shotCrop = run.crop
    const frames = run.rec?.frames ?? []
    const video = run.rec?.video() ?? null
    let sel = markers.length ? 0 : -1
    let k = 0
    const box = $('#review', el)
    $('#live', el).hidden = true
    const nearest = (t: number) => frames.reduce((b, f, j) => Math.abs(f.t - t) < Math.abs(frames[b].t - t) ? j : b, 0)
    if (frames.length && markers.length) k = nearest(markers[0].t)
    const secs = (t: number) => num((t - start) / 1000)
    // Ticket 24: Feinregler, Zeitlupe, Lupe, Zeit verschieben
    const fps = fpsOf(frames.map(f => f.t))
    const half = fineHalf(fps)
    let ws = fineStart(k, frames.length, half)
    let mv: { m: Marker; t0: number; auto: boolean } | null = null
    let lupe = false
    const hasCrop = !!(shotCrop && frames.some(f => f.crop))
    let play = 0, hold = 0
    stopReview = () => { clearTimeout(play); clearTimeout(hold); play = 0; hold = 0 }

    box.innerHTML = `
    <h2>Zeitstrahl · Lauf von ${clockText(run.at)}</h2>
    ${frames.length ? `<div class="card">
      <div id="rview" class="rview">
        <div class="cam" id="rcam" style="height:auto;aspect-ratio:${frames[0].w && frames[0].h ? frames[0].w + '/' + frames[0].h : '16/9'};margin:0 0 10px"><img class="shot" id="frame" alt="" draggable="false">${lineSvg('rsvg')}</div>
        ${hasCrop ? `<div class="cam lupe" id="lcam" hidden style="height:auto;aspect-ratio:${shotCrop!.c.ow}/${shotCrop!.c.oh};width:min(100%, calc(55vh * ${(shotCrop!.c.ow / shotCrop!.c.oh).toFixed(4)}));margin:0 auto 10px"><img class="shot" id="lframe" alt="" draggable="false" style="object-fit:contain">${lineSvg('lsvg2')}</div>` : ''}
      </div>
      <div class="row"><span class="t" id="ftime" style="color:var(--go)"></span><span class="muted" id="fidx"></span></div>
      <div class="movebar" id="movebar" hidden><div class="grow"><b id="mvname"></b><div><span class="t" id="mvtime"></span> <span class="muted" id="mvdelta"></span></div></div><button id="mvcancel" class="ghost">Abbrechen</button><button id="mvok" class="pri">Fertig</button></div>
      <div class="tl"><div class="ticks" id="ticks"></div><input type="range" id="scrub" min="0" max="${frames.length - 1}" step="1" aria-label="Zeitstrahl"></div>
      <div class="tl fine"><div class="ticks" id="fticks"></div><input type="range" id="fine" min="0" max="${Math.min(2 * half, frames.length - 1)}" step="1" aria-label="Feinregler, eine Sekunde um das Bild"><div class="finelbl muted"><span>−1 s</span><span>fein</span><span>+1 s</span></div></div>
      <div class="scrubbtns"><button id="prev" class="hold" aria-label="Bild zurück, gedrückt halten für Zeitlupe">◀</button><button id="slow" aria-label="Zeitlupe abspielen">▶ ¼</button><button class="pri" id="addm">+ Zeit hier</button>${hasCrop ? '<button id="lupe" aria-pressed="false" aria-label="Lupe an der Ziellinie">🔍</button>' : ''}<button id="next" class="hold" aria-label="Bild vor, gedrückt halten für Zeitlupe">▶</button></div>
    </div>` : `<div class="card muted">${markers.length && !run.rec ? 'Die Zeiten sind noch da, die Bilder dieses Laufs nicht mehr. Personen zuweisen und speichern geht.' : 'Keine Bilder aufgenommen. Ohne Kamera gibt es keinen Zeitstrahl.'}</div>`}
    <p class="muted" id="mhint"></p>
    ${cur.wind != null ? `<div class="card swrow"><div class="grow"><b>Windbereinigt anzeigen</b><div class="muted">${esc(windText(cur.wind))} · geschätzte Zeit bei Windstille, wird nicht gespeichert</div></div>${`<button type="button" class="switch${adjOn ? ' on' : ''}" id="adjsw" role="switch" aria-checked="${adjOn}" aria-label="Windbereinigt anzeigen"><span></span></button>`}</div>` : ''}
    <div id="markers"></div>
    <button class="pri full" id="saveall">Zeiten speichern</button>
    <p class="note" id="savemsg" role="status"></p>
    ${video ? '<button class="full" id="savevideo" style="margin-top:8px">Video aufs Handy speichern</button>' : ''}
    <button class="ghost full" id="newrun" style="margin-top:8px">Neuer Lauf</button>
    <button class="ghost full" id="discard" hidden style="margin-top:4px">Lauf verwerfen</button>`

    // Linie im Zeitstrahl: der Kasten hat das Seitenverhaeltnis des Videos, also Videokoordinaten
    if (frames.length) drawLine($('#rcam', box), shotLine ?? line)
    if (hasCrop) drawLine($('#lcam', box), shotCrop!.line)
    const label = (m: Marker) => relay ? 'Gesamtzeit' : `Zeit ${markers.indexOf(m) + 1}`
    const showFrame = (recentre = true) => {
      if (!frames.length) return
      const f = frames[k], n = frames.length
      const img = $<HTMLImageElement>('#frame', box)
      if (img.getAttribute('src') !== f.url) img.src = f.url
      if (hasCrop) {
        const li = $<HTMLImageElement>('#lframe', box), u = f.crop ?? f.url
        if (li.getAttribute('src') !== u) li.src = u
      }
      $('#ftime', box).textContent = secs(f.t) + ' s'
      $('#fidx', box).textContent = `Bild ${k + 1} von ${n} · ${num(1 / fps, 3)} s pro Bild`
      $<HTMLInputElement>('#scrub', box).value = String(k)
      if (recentre || k < ws || k > ws + 2 * half) ws = fineStart(k, n, half)
      $<HTMLInputElement>('#fine', box).value = String(k - ws)
      drawTicks()
      const bar = $('#movebar', box)
      bar.hidden = !mv
      $<HTMLButtonElement>('#addm', box).disabled = !!mv
      if (mv) {
        $('#mvname', box).textContent = label(mv.m) + ' verschieben'
        $('#mvtime', box).textContent = secs(mv.m.t) + ' s'
        $('#mvdelta', box).textContent = `(${fmtDelta(mv.m.t - mv.t0)})`
      }
    }
    const drawTicks = () => {
      if (!frames.length) return
      const a = frames[0].t, span = Math.max(1, frames[frames.length - 1].t - a), w = Math.max(1, Math.min(2 * half, frames.length - 1))
      const cls = (m: Marker) => `${m.auto ? 'auto' : ''}${mv?.m === m || (!mv && markers.indexOf(m) === sel) ? ' sel' : ''}`
      $('#ticks', box).innerHTML = markers.map(m => `<i class="${cls(m)}" style="left:${(m.t - a) / span * 100}%"></i>`).join('')
      $('#fticks', box).innerHTML = markers.map(m => ({ m, j: nearest(m.t) - ws })).filter(x => x.j >= 0 && x.j <= w)
        .map(x => `<i class="${cls(x.m)}" style="left:${x.j / w * 100}%"></i>`).join('')
    }
    /** Zum Bild j gehen; im Verschiebe-Modus wandert die Zeit mit */
    const setK = (j: number, recentre = true) => {
      k = Math.max(0, Math.min(frames.length - 1, j))
      if (mv && mv.m.t !== frames[k].t) {
        mv.m.t = frames[k].t; mv.m.auto = false
        renderMarkers()
      }
      showFrame(recentre)
    }
    const stopPlay = () => {
      clearTimeout(play); play = 0
      const b = box.querySelector('#slow'); if (b) b.textContent = '▶ ¼'
    }
    const startMove = (m: Marker) => {
      stopPlay()
      mv = { m, t0: m.t, auto: m.auto }
      sel = markers.indexOf(m)
      k = nearest(m.t)
      renderMarkers()
      showFrame()
    }
    const endMove = (keep: boolean) => {
      if (!mv) return
      if (!keep) { mv.m.t = mv.t0; mv.m.auto = mv.auto }
      const m = mv.m
      mv = null
      renderMarkers()
      sel = markers.indexOf(m)
      showFrame()
    }
    // ---------- Staffel (Ticket 21): eine Gesamtzeit, vier Laeufer, drei Wechsel ----------
    const fromTaps = () => { if (!run.exTouched) run.exIn = [0, 1, 2].map(i => run.xchg[i] != null ? num((run.xchg[i] - start) / 1000) : '') }
    fromTaps()
    const parseS = (v: string) => { const x = parseFloat(v.replace(',', '.')); return isNaN(x) ? null : x }
    const relayState = () => {
      const total = markers[0] ? Math.round((markers[0].t - start) / 10) / 100 : null
      const ex = run.exIn.map(parseS)
      const exOk = ex.every((x): x is number => x != null)
      const legs = total != null && exOk ? relayLegs(total, ex as number[]) : null
      return { total, ex: exOk ? ex as number[] : null, legs, someEx: ex.some(x => x != null) }
    }
    function renderRelay() {
      const st = relayState()
      $('#mhint', box).textContent = mv ? 'Spule zum richtigen Bild, die Gesamtzeit wandert mit. ◀ ▶ = ein Bild.' : markers.length ? 'Gesamtzeit = wenn der letzte Läufer die Linie kreuzt. Mit „Verschieben“ genau einstellen.'
        : 'Geh zu dem Bild, in dem der letzte Läufer die Linie kreuzt, und tippe auf „+ Zeit hier“.'
      const sel1 = (i: number) => `<select class="shoe" data-r="${i}" aria-label="Läufer ${i + 1}"><option value="">Läufer ${i + 1} wählen</option>${members.map(p => `<option value="${esc(p.user_id)}"${runners[i] === p.user_id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`
      $('#markers', box).innerHTML = `<div class="card">
        <div class="row"><b>Gesamtzeit</b><span class="t" style="color:var(--go)">${st.total != null ? num(st.total) + ' s' : '–'}</span></div>
        ${markers[0] && frames.length ? `<div class="tools"><button data-act="move"${mv ? ' disabled' : ''}>Verschieben</button></div>` : ''}
      </div>
      <div class="card relay">
        <b>Läufer und Wechsel</b>
        ${[0, 1, 2, 3].map(i => `<div class="leg">${sel1(i)}${i < 3 ? `<div class="field"><input inputmode="decimal" data-x="${i}" value="${esc(run.exIn[i])}" placeholder="Wechsel ${i + 1}" aria-label="Wechsel ${i + 1} in Sekunden"><span class="unit">s</span></div>` : '<div class="field muted" style="justify-content:flex-end;padding-right:10px">Ziel</div>'}<span class="t">${st.legs ? num(st.legs[i]) : '–'}</span></div>`).join('')}
        <p class="muted" style="margin:6px 0 0">${run.xchg.length ? `${run.xchg.length} von 3 Wechseln vom Wechselgerät.` : solo ? 'Wechsel optional: Zeit seit dem Schuss eintragen.' : 'Noch keine Wechsel vom Wechselgerät. Du kannst sie auch eintragen.'} Rechts die Teilzeit jedes Läufers.</p>
      </div>`
      const b = $<HTMLButtonElement>('#saveall', box)
      const full = runners.every(r => r) && new Set(runners).size === 4
      b.disabled = st.total == null || !full || (st.someEx && !st.legs)
      b.textContent = 'Staffel speichern'
    }
    const relayClick = (e: Event) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-act]')
      if (!b || !markers[0]) return
      if (b.dataset.act === 'move') { startMove(markers[0]); return }
      renderRelay()
    }
    const relayInput = (e: Event) => {
      const t = e.target as HTMLElement
      if (t instanceof HTMLSelectElement && t.dataset.r) {
        const i = +t.dataset.r
        runners[i] = t.value || null
        // Eine Person nur einmal: woanders gewaehlt -> dort leeren
        if (runners[i]) runners.forEach((r, j) => { if (j !== i && r === runners[i]) runners[j] = null })
        saveCurrent({ ...cur, runners: [...runners] }); persist(run)
        renderRelay()
      } else if (t instanceof HTMLInputElement && t.dataset.x) {
        run.exIn[+t.dataset.x] = t.value; run.exTouched = true; persist(run)
        const st = relayState(), b = $<HTMLButtonElement>('#saveall', box)
        el.querySelectorAll<HTMLElement>('.relay .leg .t').forEach((x, i) => { x.textContent = st.legs ? num(st.legs[i]) : '–' })
        b.disabled = st.total == null || !runners.every(r => r) || (st.someEx && !st.legs)
      }
    }
    onXchg = () => { if (!run.exTouched) { fromTaps(); renderRelay() } }

    /** Knoepfe unten: mit offenen Zeiten zuruecklegen oder verwerfen, sonst einfach weiter */
    const actions = () => {
      $('#newrun', box).textContent = markers.length ? 'Neuer Lauf, Zeiten später zuweisen' : 'Neuer Lauf'
      const d = $('#discard', box)
      d.hidden = !markers.length
      if (d.dataset.sure) { delete d.dataset.sure; d.textContent = 'Lauf verwerfen'; d.style.color = '' }
    }
    const renderMarkers = () => {
      markers.sort((a, b) => a.t - b.t)
      persist(run)
      actions()
      if (mv) sel = markers.indexOf(mv.m)
      drawTicks()
      if (relay) { renderRelay(); return }
      $('#mhint', box).textContent = mv
        ? 'Spule zum richtigen Bild, die Zeit wandert mit. ◀ ▶ = ein Bild, gedrückt halten = Zeitlupe, auf dem Bild wischen = Bild für Bild.'
        : markers.length
        ? 'Tippe bei jeder Zeit die Person an. Mit „Verschieben“ stellst du sie Bild für Bild genau ein.'
        : 'Geh mit ◀ ▶, dem Regler oder dem Feinregler zu dem Bild, in dem jemand die Linie kreuzt, und tippe auf „+ Zeit hier“.'
      $('#markers', box).innerHTML = markers.map((m, i) => `<div class="card marker${i === sel ? ' sel' : ''}">
        <div class="row"><b>${i + 1}. im Ziel${m.auto ? ' <span class="muted">· automatisch</span>' : ''}</b><div style="text-align:right"><span class="t" style="color:var(--go)">${secs(m.t)} s</span>${adjOn && cur.wind != null ? `<div class="adj">≈ ${num(stillAirTime((m.t - start) / 1000, cur.wind, cur.distance))} ohne Wind</div>` : ''}</div></div>
        <div class="assign">${members.map(p => `<button data-m="${i}" data-u="${esc(p.user_id)}" class="${m.u === p.user_id ? 'on' : ''}">${esc(p.name)}</button>`).join('')}</div>
        ${m.u ? `<div style="margin-top:8px">${shoeSelect(`data-shoe="${i}"`, m.u, m.shoe, shoes)}</div>` : ''}
        <div class="tools">${frames.length ? `<button data-m="${i}" data-act="move"${mv ? ' disabled' : ''}>Verschieben</button>` : ''}<button data-m="${i}" data-act="del" class="ghost"${mv ? ' disabled' : ''}>Entfernen</button></div>
      </div>`).join('')
      const n = markers.filter(m => m.u).length
      const b = $<HTMLButtonElement>('#saveall', box)
      b.disabled = !n
      b.textContent = n ? `${n} ${n === 1 ? 'Zeit' : 'Zeiten'} speichern` : 'Zeiten speichern'
    }

    if (frames.length) {
      $<HTMLInputElement>('#scrub', box).oninput = e => { stopPlay(); setK(+(e.target as HTMLInputElement).value) }
      const fine = $<HTMLInputElement>('#fine', box)
      fine.oninput = () => { stopPlay(); setK(ws + +fine.value, false) }
      fine.onchange = () => showFrame(true)
      // ◀ ▶: tippen = ein Bild, halten = Zeitlupe (ca. 8 Bilder/s)
      for (const [id, d] of [['#prev', -1], ['#next', 1]] as const) {
        const b = $<HTMLButtonElement>(id, box)
        const end = () => { clearTimeout(hold); hold = 0 }
        b.onpointerdown = e => {
          e.preventDefault(); stopPlay(); end()
          b.setPointerCapture(e.pointerId)
          setK(k + d)
          const rep = () => { setK(k + d); hold = window.setTimeout(rep, 125) }
          hold = window.setTimeout(rep, 350)
        }
        b.onpointerup = b.onpointercancel = b.onlostpointercapture = end
        b.oncontextmenu = e => e.preventDefault()
        b.onclick = e => { if (e.detail === 0) setK(k + d) }  // Tastatur
      }
      // Zeitlupe: Viertel-Tempo nach den echten Bildabstaenden
      $('#slow', box).onclick = () => {
        if (play) { stopPlay(); return }
        if (k >= frames.length - 1) setK(0)
        $('#slow', box).textContent = '⏸'
        const step = () => {
          if (k >= frames.length - 1) { stopPlay(); return }
          const dt = Math.min(500, Math.max(16, frames[k + 1].t - frames[k].t)) * 4
          play = window.setTimeout(() => { setK(k + 1); step() }, dt)
        }
        step()
      }
      // Auf dem Bild wischen: alle 12 px ein Bild (nach rechts = spaeter). Doppeltipp = Lupe.
      const view = $('#rview', box)
      let lastTap = 0
      view.onpointerdown = e => {
        stopPlay()
        const x0 = e.clientX, k0 = k
        let moved = false
        view.setPointerCapture(e.pointerId)
        view.onpointermove = ev => {
          const dx = ev.clientX - x0
          if (Math.abs(dx) > 8) moved = true
          if (moved) setK(k0 + Math.round(dx / 12))
        }
        view.onpointerup = view.onpointercancel = () => {
          view.onpointermove = null
          if (moved) return
          const t = Date.now()
          if (t - lastTap < 320) { toggleLupe(); lastTap = 0 } else lastTap = t
        }
      }
      const toggleLupe = () => {
        if (!hasCrop) return
        lupe = !lupe
        $('#rcam', box).hidden = lupe
        $('#lcam', box).hidden = !lupe
        $('#lupe', box).setAttribute('aria-pressed', String(lupe))
        $('#lupe', box).classList.toggle('on', lupe)
      }
      if (hasCrop) $('#lupe', box).onclick = toggleLupe
      $('#mvok', box).onclick = () => endMove(true)
      $('#mvcancel', box).onclick = () => endMove(false)
      $('#addm', box).onclick = () => {
        if (mv) return
        const m: Marker = { t: frames[k].t, u: null, auto: false, shoe: NONE }
        if (relay) { markers.splice(0, markers.length, m); renderMarkers(); return }
        markers.push(m)
        markers.sort((a, b) => a.t - b.t)
        sel = markers.indexOf(m)
        renderMarkers()
      }
    }
    if (relay) {
      $('#markers', box).onclick = relayClick
      $('#markers', box).onchange = relayInput
      $('#markers', box).oninput = relayInput
    } else $('#markers', box).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-m]')
      if (!b) return
      const m = markers[+b.dataset.m!]
      if (b.dataset.u) {
        m.u = m.u === b.dataset.u ? null : b.dataset.u
        // Schuhe: die zuletzt benutzten dieser Person vorschlagen
        m.shoe = m.u ? (lastShoe.get(m.u) ?? NONE) : NONE
      }
      else if (b.dataset.act === 'move') { startMove(m); return }
      else if (b.dataset.act === 'del') { markers.splice(markers.indexOf(m), 1); sel = -1; renderMarkers(); return }
      markers.sort((a, c) => a.t - c.t)
      sel = markers.indexOf(m)
      renderMarkers()
    }
    if (!relay) $('#markers', box).onchange = e => {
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
      endMove(true)
      const msg = $('#savemsg', box), btn = $<HTMLButtonElement>('#saveall', box)
      const st = relay ? relayState() : null
      const done = relay ? [...markers] : markers.filter(m => m.u)
      if (!done.length || (st && st.total == null)) return
      const items = relay ? [] : done.map(m => ({ user_id: m.u!, time: Math.round((m.t - start) / 10) / 100, shoe_kind: m.shoe.kind, shoe_id: m.shoe.id }))
      const base: Omit<Batch, 'bid' | 'saved' | 'items'> = cur.offline ?? {
        oid: cur.id, sid: cur.id, user: profile?.id ?? '', group_id: cur.group_id, distance: cur.distance, at: new Date(run.at).toISOString(),
        track_id: null, place: '', lat: null, lon: null, weather: null, ground: null, kind: cur.kind ?? 'sprint'
      }
      btn.disabled = true
      msg.textContent = 'Speichert …'
      // Ticket 27: erst sicher aufs Handy, dann hochladen. Bis dahin sind die Zeiten hier schon weg, damit nichts doppelt geht.
      const before = toDraft(run)
      holdDraft(run.id)
      run.saving = true
      for (const m of done) markers.splice(markers.indexOf(m), 1)
      const after = markers.length ? toDraft(run) : null
      sel = -1
      if (!relay) renderMarkers()
      btn.disabled = true
      try {
        const how = await submit({ ...base, items, ...(st ? { relay: { runners: [...runners] as string[], total: st.total!, exchanges: st.legs ? st.ex : null } } : {}) }, { id: run.id, before, after })
        run.saved = true; run.saving = false
        if (shown !== run && !markers.length) { drop(run); if (alive) renderParked() }
        for (const m of done) if (m.shoe.kind && m.u) lastShoe.set(m.u, m.shoe)
        const what = st ? `Staffel gespeichert: ${num(st.total!)} s` : `${items.length} ${items.length === 1 ? 'Zeit' : 'Zeiten'} gespeichert`
        msg.textContent = what + (how === 'waiting' ? ' (auf dem Handy). Wird hochgeladen, sobald du Netz hast' : '') + (markers.length ? `, ${markers.length} ohne Person übrig` : '')
        if (relay) { btn.textContent = 'Gespeichert ✓'; actions() }
        else renderMarkers()
      } catch (err) {
        // Abgelehnt oder Ablage gesperrt: Zeiten zurueck in den Lauf
        run.saving = false
        markers.push(...done)
        msg.textContent = errorText(err)
        if (shown !== run && !parked.includes(run)) { parked.push(run); if (alive) renderParked() }
        renderMarkers()
      }
    }
    if (video) {
      $('#savevideo', box).onclick = async () => {
        const r = await saveVideo(video)
        $('#savevideo', box).textContent = r === 'cancelled' ? 'Video aufs Handy speichern' : 'Video gespeichert ✓'
      }
    }
    $('#newrun', box).onclick = () => { if (markers.length) park(run); else drop(run); reset(IDLE) }
    $('#discard', box).onclick = () => {
      const b = $('#discard', box), n = markers.length
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = `${n === 1 ? '1 Zeit' : `${n} Zeiten`} wirklich verwerfen?`; b.style.color = 'var(--bad)'; return }
      drop(run)
      reset(IDLE)
    }

    redraw = () => { if (!run.saving) renderMarkers() }
    camState.textContent = firstT !== null ? '✓ Lauf aufgenommen' : 'Kein Einlauf erkannt'
    showFrame()
    renderMarkers()
    box.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const onMsg = (m: Msg) => {
    if (m.k === 'cmd') {
      // Abgebrochen wird nur ein Kommando vor dem Schuss. Ein Lauf, der hier noch laeuft, ist der davor und bleibt.
      if (m.w === 'abort') { if (t0 === null && $('#review', el).innerHTML === '') camState.textContent = '✕ Start abgebrochen' }
      else if (t0 === null && $('#review', el).innerHTML === '') camState.textContent = m.w === 'marks' ? '● On your marks' : '● Set'
    }
    if (m.k === 'shot') { const t = link!.toLocal(m.t); if (freshShot(t, now())) startRun(t) }
    if (m.k === 'xchg' && relay && newest) { newest.xchg = m.t.map(t => link!.toLocal(t)); if (shown === newest) onXchg?.() }
  }

  let link: Link | null = null
  let seq: number[] = []
  let unbindSound = () => {}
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
    void preloadSounds()
    unbindSound = bindSoundCard(el)
    const goBtn = $<HTMLButtonElement>('#go', el)
    const idle = () => { seq.forEach(clearTimeout); seq = []; goBtn.textContent = 'Start'; goBtn.classList.add('pri') }
    goBtn.onclick = () => {
      if (seq.length) { idle(); window.speechSynthesis?.cancel(); camState.textContent = '✕ Start abgebrochen'; return }
      if (t0 !== null || $('#review', el).innerHTML !== '') return
      unlockAudio()
      const ctx = actx()
      goBtn.textContent = 'Abbrechen'; goBtn.classList.remove('pri')
      const L = lead * 1000, S = 5000, P = 1500 + Math.random() * 1000
      for (let s = lead; s > 0; s--) {
        seq.push(window.setTimeout(() => { camState.textContent = `● Start in ${s} s`; if (s <= 3) beep(880, 0.15) }, L - s * 1000))
      }
      seq.push(
        window.setTimeout(() => { camState.textContent = '● On your marks'; command('marks') }, L),
        window.setTimeout(() => { camState.textContent = '● Set'; command('set') }, L + S),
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
  // Waehrend eines Laufs keine Griffe
  const showTools = () => { const on = t0 === null; $('#lineTools', el).hidden = !on; el.querySelectorAll<HTMLElement>('.lh').forEach(h => { h.hidden = !on }) }
  new MutationObserver(showTools).observe(camState, { childList: true, characterData: true, subtree: true })
  $('#leave', el).onclick = async () => {
    if (!mayLeave()) return
    seq.forEach(clearTimeout)
    // Nicht warten: bei schlechtem Netz haengt die Antwort, alte Sessions schliesst der Server sonst selbst
    if (solo && supabase && !cur.offline) supabase.rpc('close_session', { sid: cur.id }).then(() => {}, () => {})
    saveCurrent(null)
    go('session')
  }

  return () => {
    alive = false
    if (live) firstMarker(live)
    for (const r of [live, shown, ...parked]) r?.rec?.dispose()
    seq.forEach(clearTimeout); stopReview(); cancelAnimationFrame(raf); link?.close(); camera.close(); unbindSound(); releaseAudio()
  }
}

/** Linie als SVG ueber dem Bild (viewBox 0..100, verzerrt mit dem Kasten, Strich bleibt gleich dick) */
function lineSvg(id: string) {
  return `<svg class="lsvg" id="${id}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line vector-effect="non-scaling-stroke"/></svg>`
}
function drawLine(box: HTMLElement, l: Line) {
  const ln = box.querySelector('svg.lsvg line')
  if (!ln) return
  ln.setAttribute('x1', String(l.x1 * 100)); ln.setAttribute('y1', String(l.y1 * 100))
  ln.setAttribute('x2', String(l.x2 * 100)); ln.setAttribute('y2', String(l.y2 * 100))
}
