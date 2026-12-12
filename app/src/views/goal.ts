import { $, num } from '../lib/dom'

export default function goal(el: HTMLElement) {
  el.innerHTML = `
  <div class="row"><h1>Zielgerät</h1><span class="chip ok">● Start verbunden</span></div>
  <p class="sub">Handy quer an die Ziellinie stellen. Die Zeit läuft ab dem Schuss.</p>
  <div class="cam"><div class="tag chip fin" id="camstate">● Wartet auf Schuss</div><div class="lane"></div><div class="line"></div><div class="runner" id="runner"></div></div>
  <div class="card row"><span class="muted">Gemessene Zeit</span><span class="big" id="clock" style="font-size:44px">0,00</span></div>
  <button class="full" id="simulate">Vorschau: Lauf simulieren</button>
  <button class="pri full" id="toassign" style="margin-top:8px" hidden data-go="assign">Zeiten zuweisen</button>`

  // Kamera und echte Messung kommen mit Ticket 06
  let raf = 0
  $('#simulate', el).onclick = () => {
    const r = $('#runner', el), end = 7.92
    r.style.transition = 'none'; r.style.left = '8%'; void r.offsetWidth
    $('#camstate', el).textContent = '● Läuft'
    $('#toassign', el).hidden = true
    const t0 = performance.now()
    r.style.transition = 'left 1.6s cubic-bezier(.5,0,.9,.6)'; r.style.left = '62%'
    cancelAnimationFrame(raf)
    const tick = () => {
      const s = (performance.now() - t0) / 1000 * 5
      if (s < end) { $('#clock', el).textContent = num(s); raf = requestAnimationFrame(tick) }
      else { $('#clock', el).textContent = num(end); $('#camstate', el).textContent = '✓ Ziel erkannt'; $('#toassign', el).hidden = false }
    }
    tick()
  }
  return () => cancelAnimationFrame(raf)
}
