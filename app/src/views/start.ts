import { $, $$, load, save, num } from '../lib/dom'
import { actx, command, gunshot, preloadSounds, releaseAudio, unlockAudio } from '../lib/audio'
import { bindSoundCard, soundCard } from '../lib/soundui'
import { fmtM } from '../lib/forms'
import { current, fmtCode, saveCurrent } from '../lib/current'
import { Link, type LinkState } from '../lib/link'
import { now } from '../lib/clock'
import { go } from '../lib/router'
import { supabase } from '../lib/supabase'
import { sessionLabel } from '../lib/forms'

const PREFS = 'sprintapp.start'
const F_MAX = 10

type Prefs = { marks?: number; set?: number; min?: number; max?: number; scale?: number }

export default function start(el: HTMLElement) {
  const cur = current
  if (!cur || cur.role !== 'start') { go('session'); return }
  el.innerHTML = `
  <div class="row"><h1>Startgerät</h1><span class="chip" id="linkchip"></span></div>
  <p class="sub">${cur.kind && cur.kind !== 'sprint' ? sessionLabel(cur) : fmtM(cur.distance)} · Sync-Code <b style="color:var(--go);letter-spacing:.1em">${fmtCode(cur.code)}</b></p>
  <div class="stage" id="stage"></div>
  <div id="xbox" hidden>
   <button class="pri full" id="xtap" style="font-size:26px;padding:34px 18px;background:var(--finish)">Wechsel 1</button>
   <div class="row" style="gap:8px;margin-top:8px"><button class="ghost full" id="xundo">Letzten Wechsel löschen</button></div>
   <p class="muted" id="xinfo" style="margin-top:6px"></p>
  </div>
  <button class="pri full" id="fire" style="font-size:18px;padding:18px">Kommando starten</button>
  <p class="note" id="linknote">Bitte verbinde ein Zielgerät</p>
  <div class="card" style="margin-top:10px">
   ${stepper('t-marks', 'On your marks', '1,0', 'Wartezeit ab „Kommando starten“ bis zum Ton')}
   ${stepper('t-set', 'Set', '6,0', 'Wartezeit von On your marks bis Set')}
   <div class="sl">
    <div class="row"><label>Start</label><span class="val" id="o-rand"></span></div>
    <div class="dual">
     <div class="track"></div><div class="fill" id="dualfill"></div>
     <input type="range" id="t-min" min="0" max="3" step="0.05" value="0.8" aria-label="kürzeste Pause">
     <input type="range" id="t-max" min="0" max="3" step="0.05" value="1.6" aria-label="längste Pause">
     <div class="ends"><span>0 s</span><span class="tweak" id="maxend" tabindex="0" title="Skalenende ändern">3 s</span></div>
    </div>
    <div class="hint" style="margin-top:22px">Zufällige Pause zwischen Set und Schuss</div>
   </div>
  </div>
  ${soundCard()}
  <button class="ghost full" id="end" style="margin-top:8px">Session beenden</button>`
  void preloadSounds()
  const unbindSound = bindSoundCard(el)

  const inp = (id: string) => $<HTMLInputElement>('#' + id, el)
  const sv = (id: string) => +inp(id).value
  const secs = (v: number) => num(v) + ' s'
  const word = (t: string, c: string, s?: string) => {
    $('#stage', el).innerHTML = `<div><div class="word" style="color:${c}">${t}</div>${s ? `<div class="muted" style="margin-top:6px">${s}</div>` : ''}</div>`
  }
  word('Bereit', 'var(--muted)', 'Läufer in den Startblock')

  // Kommando erst, wenn das Zielgeraet verbunden und die Uhren abgeglichen sind
  let running = false
  const showLink = (s: LinkState) => {
    const v = s.peer && s.synced
    const c = $('#linkchip', el)
    c.className = 'chip' + (v ? ' ok' : '')
    c.innerHTML = v ? `● Ziel verbunden · ±${Math.round(s.err ?? 0)} ms`
      : s.peer ? 'Uhren werden abgeglichen …'
      : `Sync-Code <b style="color:var(--go);letter-spacing:.1em">${fmtCode(cur.code)}</b>`
    $<HTMLButtonElement>('#fire', el).disabled = !v && !running
    $('#linknote', el).hidden = v
    $('#linknote', el).textContent = s.down ? 'Keine Verbindung zum Server, neuer Versuch läuft …' : s.peer ? 'Zielgerät verbunden, Uhren werden abgeglichen' : 'Gib am Zielgerät den Sync-Code ein'
  }
  let link: Link
  try { link = new Link('start', cur.id, showLink) } catch (e) { $('#linknote', el).textContent = String(e instanceof Error ? e.message : e); return }
  showLink(link.state)

  // Eingabefelder mit Minus und Plus, Schrittweite eine Sekunde
  const fieldVal = (id: string) => {
    const v = parseFloat(inp(id).value.replace(',', '.'))
    return isNaN(v) ? 0 : Math.min(F_MAX, Math.max(0, v))
  }
  const savePrefs = () =>
    save(PREFS, { marks: fieldVal('t-marks'), set: fieldVal('t-set'), min: sv('t-min'), max: sv('t-max'), scale: +inp('t-max').max })
  const setField = (id: string, v: number, quiet?: boolean) => {
    inp(id).value = num(Math.round(Math.min(F_MAX, Math.max(0, v)) * 10) / 10, 1)
    if (!quiet) savePrefs()
  }

  $$('.pm', el).forEach(b => { b.onclick = () => setField(b.dataset.for!, fieldVal(b.dataset.for!) + +b.dataset.d!) })
  $$<HTMLInputElement>('.step input', el).forEach(i => {
    i.onblur = () => setField(i.id, fieldVal(i.id))
    i.onkeydown = e => { if (e.key === 'Enter') i.blur() }
  })

  // Doppelregler: eine Leiste, die Spanne dazwischen ist markiert
  const syncTiming = (src?: string) => {
    let min = sv('t-min'), max = sv('t-max')
    if (src === 'min' && min > max) { max = min; inp('t-max').value = String(max) }
    if (src === 'max' && max < min) { min = max; inp('t-min').value = String(min) }
    $('#o-rand', el).textContent = num(min) + ' – ' + secs(max)
    const T = 22, M = +inp('t-max').max, a = min / M, b = max / M, f = $('#dualfill', el)
    f.style.left = `calc(${a * 100}% + ${(0.5 - a) * T}px)`
    f.style.width = `calc(${(b - a) * 100}% + ${(a - b) * T}px)`
    inp('t-min').style.zIndex = min > M / 2 ? '5' : '3'
    if (src) savePrefs()
  }

  // Skalenende der Leiste, klein am Rand und anklickbar
  const fmtS = (M: number) => (M % 1 ? num(M, 1) : String(M)) + ' s'
  const applyScale = (M: number) => {
    M = Math.min(20, Math.max(0.5, Math.round(M * 10) / 10))
    inp('t-min').max = String(M); inp('t-max').max = String(M)
    if (sv('t-min') > M) inp('t-min').value = String(M)
    if (sv('t-max') > M) inp('t-max').value = String(M)
    $('#maxend', el).textContent = fmtS(M)
  }
  const editScale = () => {
    const sp = $('#maxend', el)
    if (sp.querySelector('input')) return
    const cur = +inp('t-max').max
    sp.innerHTML = '<input type="text" inputmode="decimal" aria-label="Skalenende in Sekunden">'
    const i = sp.querySelector('input')!
    i.value = String(cur).replace('.', ','); i.focus(); i.select()
    let done = false
    const finish = (keep: boolean) => {
      if (done) return
      done = true
      const v = keep ? parseFloat(i.value.replace(',', '.').replace(/[^0-9.]/g, '')) : NaN
      applyScale(isNaN(v) || v <= 0 ? cur : v)
      syncTiming('scale')
    }
    i.onblur = () => finish(true)
    i.onkeydown = e => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation()
        if (e.key === 'Enter') i.blur(); else finish(false)
      }
    }
  }
  $('#maxend', el).onclick = editScale
  $('#maxend', el).onkeydown = e => {
    if (e.target === $('#maxend', el) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); editScale() }
  }
  inp('t-min').oninput = () => syncTiming('min')
  inp('t-max').oninput = () => syncTiming('max')

  // Gespeicherte Einstellungen laden
  const o = load<Prefs>(PREFS, {})
  const ok = (v: unknown): v is number => typeof v === 'number' && isFinite(v)
  if (ok(o.scale)) applyScale(o.scale)
  const M = +inp('t-max').max
  if (ok(o.marks)) setField('t-marks', o.marks, true)
  if (ok(o.set)) setField('t-set', o.set, true)
  if (ok(o.min) && ok(o.max)) {
    const a = Math.min(Math.max(0, o.min), M), b = Math.min(Math.max(0, o.max), M)
    inp('t-min').value = String(Math.min(a, b)); inp('t-max').value = String(Math.max(a, b))
  }
  syncTiming()

  // Ablauf: On your marks, Set, zufaellige Pause, Schuss
  let seq: number[] = []
  const fire = $<HTMLButtonElement>('#fire', el)
  const done = () => { running = false; fire.textContent = 'Kommando starten'; fire.classList.add('pri'); showLink(link.state) }
  fire.onclick = () => {
    seq.forEach(clearTimeout)
    if (running) {
      window.speechSynthesis?.cancel()
      link.send({ k: 'cmd', w: 'abort' })
      word('Abgebrochen', 'var(--bad)', 'Läufer zurück an den Start')
      done()
      return
    }
    running = true
    unlockAudio()
    xbox.hidden = true
    fire.textContent = 'Abbrechen'; fire.classList.remove('pri')
    const ctx = actx()
    const tM = fieldVal('t-marks') * 1000, tS = fieldVal('t-set') * 1000
    let min = sv('t-min'), max = sv('t-max')
    if (min > max) [min, max] = [max, min]
    const pause = (min + Math.random() * (max - min)) * 1000
    word('Bereit', 'var(--muted)', 'Ansage läuft')
    seq = [
      window.setTimeout(() => { word('On your marks', 'var(--text)', 'Läufer in den Startblock'); command('marks'); link.send({ k: 'cmd', w: 'marks' }) }, tM),
      window.setTimeout(() => { word('Set', 'var(--go)', 'Pause ' + secs(pause / 1000)); command('set'); link.send({ k: 'cmd', w: 'set' }) }, tM + tS),
      window.setTimeout(() => {
        gunshot()
        // Startzeit = wann der Knall aus dem Lautsprecher kommt
        const lat = (ctx.outputLatency || ctx.baseLatency || 0) * 1000
        link.send({ k: 'shot', t: now() + lat })
        word('Peng!', 'var(--bad)', 'Startzeit an Zielgerät gesendet')
        done()
        if (cur.kind === 'relay') relayStart(now() + lat)
      }, tM + tS + pause),
      window.setTimeout(() => word('Bereit', 'var(--muted)', 'Nächster Lauf möglich'), tM + tS + pause + 3200)
    ]
  }

  // Staffel (Ticket 21): nach dem Schuss ist dieses Handy das Wechselgeraet. Bei jedem Stabwechsel tippen.
  let shotAt = 0
  let xs: number[] = []
  const xbox = $('#xbox', el), xtap = $<HTMLButtonElement>('#xtap', el)
  const renderX = () => {
    xtap.textContent = xs.length < 3 ? `Wechsel ${xs.length + 1}` : 'Alle Wechsel getippt'
    xtap.disabled = xs.length >= 3
    $<HTMLButtonElement>('#xundo', el).disabled = !xs.length
    $('#xinfo', el).textContent = xs.length ? xs.map((t, i) => `Wechsel ${i + 1}: ${num((t - shotAt) / 1000)} s`).join(' · ') : 'Tippe genau, wenn der Stab übergeben wird.'
  }
  const relayStart = (t: number) => {
    shotAt = t; xs = []
    xbox.hidden = false
    renderX()
    clearTimeout(seq[seq.length - 1])   // „Bereit“ nicht ueber die Wechsel schreiben
    word('Staffel läuft', 'var(--finish)', 'Bei jedem Stabwechsel tippen')
  }
  xtap.onclick = () => {
    if (xs.length >= 3) return
    xs.push(now())
    navigator.vibrate?.(40)
    link.send({ k: 'xchg', t: xs })
    renderX()
    if (xs.length === 3) word('Letzter Läufer', 'var(--finish)', 'Zeit misst das Zielgerät')
  }
  $('#xundo', el).onclick = () => { xs.pop(); link.send({ k: 'xchg', t: xs }); renderX() }

  $('#end', el).onclick = () => {
    seq.forEach(clearTimeout)
    // Nicht warten: bei schlechtem Netz haengt die Antwort, alte Sessions schliesst der Server sonst selbst
    if (supabase) supabase.rpc('close_session', { sid: cur.id }).then(() => {}, () => {})
    saveCurrent(null)
    go('session')
  }

  return () => { seq.forEach(clearTimeout); link.close(); unbindSound(); releaseAudio() }
}

function stepper(id: string, label: string, def: string, hint: string) {
  return `<div class="sl">
    <label for="${id}">${label}</label>
    <div class="step">
     <button type="button" class="pm" data-for="${id}" data-d="-1" aria-label="${label} eine Sekunde früher">−</button>
     <div class="field"><input type="text" inputmode="decimal" id="${id}" value="${def}"><span class="unit">s</span></div>
     <button type="button" class="pm" data-for="${id}" data-d="1" aria-label="${label} eine Sekunde später">+</button>
    </div>
    <div class="hint">${hint}</div>
   </div>`
}
