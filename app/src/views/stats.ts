import { $, $$, esc, num } from '../lib/dom'
import { demoBest } from '../lib/demo'

export default function stats(el: HTMLElement) {
  const keys = Object.keys(demoBest)
  el.innerHTML = `
  <h1>Statistik</h1>
  <p class="sub">Dienstagsläufer · alle Sessions</p>
  <div class="seg" id="sf">${keys.map((k, i) => `<button${i ? '' : ' class="on"'} data-f="${k}">${k} m</button>`).join('')}</div>
  <div class="card bars" id="bars"></div>
  <h2>Sprints pro Tag</h2>
  <div class="card" style="padding-bottom:30px"><div class="days">
   ${[['Mo', 30], ['Di', 90], ['Mi', 15], ['Do', 50], ['Fr', 10], ['Sa', 100], ['So', 65]].map(([d, h]) => `<div style="height:${h}%"><span>${d}</span></div>`).join('')}
  </div></div>
  <h2>Bedingungen</h2>
  <div class="card">
   <table><tr><th>Wetter</th><th class="n">Ø Zeit</th><th class="n">Läufe</th></tr>
   <tr><td>☀ trocken, 15 °C+</td><td class="n">12,31</td><td class="n">22</td></tr>
   <tr><td>☁ trocken, unter 10 °C</td><td class="n">12,58</td><td class="n">17</td></tr>
   <tr><td>🌧 nass</td><td class="n">12,96</td><td class="n">6</td></tr>
   <tr><td>💨 Gegenwind über 20 km/h</td><td class="n">12,84</td><td class="n">5</td></tr></table>
  </div>`

  const bars = (f: string) => {
    const d = demoBest[f], max = d[d.length - 1][1] * 1.02, min = d[0][1] * 0.8
    $('#bars', el).innerHTML = `<h2 style="margin-top:0">Bestzeiten ${f} m</h2>` + d.map((x, i) =>
      `<div class="b"><span>${esc(x[0])}</span><div class="track"><div class="fill" style="width:${100 - (x[1] - min) / (max - min) * 70}%;${i ? 'background:var(--finish)' : ''}"></div></div><span class="t" style="font-size:18px">${num(x[1])}</span></div>`).join('')
  }
  $('#sf', el).onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!b) return
    $$('#sf button', el).forEach(x => x.classList.toggle('on', x === b))
    bars(b.dataset.f!)
  }
  bars(keys[0])
}
