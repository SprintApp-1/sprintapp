import { esc, num } from './dom'
import { compass } from './geo'
import type { Weather } from './weather'
import { CALM, GROUNDS, groundName, windShort, windText, type Ground } from './wind'

// Bausteine fuer Wetter, Wind laengs der Bahn und Boden (Ticket 14)

/** WMO-Wettercode in Worten */
export function wxWord(w: Weather) {
  const c = w.code
  if (c >= 71 && c <= 77) return 'Schnee'
  if (c >= 95) return 'Gewitter'
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'Regen'
  if (c >= 45 && c <= 48) return 'Nebel'
  if (c >= 3) return 'bewölkt'
  if (c >= 1) return 'leicht bewölkt'
  return 'sonnig'
}

const ms = (kmh: number) => num(kmh / 3.6, 1)

/** Drei Werte: Grad, Regen, Wind */
export function wxGrid(w: Weather | null | undefined) {
  if (!w) return '<div class="wx3"><div><b>–</b><span>Wetter unbekannt</span></div></div>'
  return `<div class="wx3">
   <div><b>${Math.round(w.temp)}°</b><span>${esc(wxWord(w))}</span></div>
   <div><b>${num(w.rain3h ?? w.precip, 1)} mm</b><span>${w.rain3h != null ? 'Regen 3 h' : 'Regen'}</span></div>
   <div><b>${ms(w.wind)}</b><span>m/s aus ${compass(w.windDir)}</span></div>
  </div>`
}

const kind = (wa: number) => wa > CALM ? 'tail' : wa < -CALM ? 'head' : 'calm'

/** Kasten „+1,6 m/s Rückenwind“ mit Pfeil */
export function windBox(wa: number | null | undefined, note = 'Anteil längs der Zielgeraden · Richtwert aus dem Wettermodell') {
  if (wa == null) return ''
  const k = kind(wa)
  const arrow = k === 'calm' ? '<path d="M8,15 H30 M8,25 H30"/>'
    : wa > 0 ? '<path d="M8,20 H30 M30,20 L23,13 M30,20 L23,27"/>' : '<path d="M32,20 H10 M10,20 L17,13 M10,20 L17,27"/>'
  return `<div class="windbox ${k}"><svg viewBox="0 0 40 40" aria-hidden="true">${arrow}</svg><div><b>${esc(windText(wa))}</b><div class="muted" style="font-size:12px;margin-top:3px">${esc(note)}</div></div></div>`
}

/** Boden-Auswahl; sug = Vorschlag aus dem Regen */
export function groundChips(id: string, sel: Ground | null, sug: Ground | null) {
  return `<div class="gchips" id="${id}" role="group" aria-label="Boden">${GROUNDS.map(([g, n]) =>
    `<button type="button" data-g="${g}" class="${g === sel ? 'on' : ''}${g === sug ? ' sug' : ''}" aria-pressed="${g === sel}">${n}</button>`).join('')}</div>`
}
/** Klick auf einen Boden-Chip: gleiche Wahl nochmal hebt sie auf */
export function pickGround(e: Event, cur: Ground | null): Ground | null | undefined {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-g]')
  if (!b) return undefined
  const g = b.dataset.g as Ground
  return g === cur ? null : g
}

type Cond = { weather: Weather | null; wind_along?: number | null; ground?: Ground | null }

/** Kacheln in den Session-Details: Grad, Wind, Boden */
export function condTiles(s: Cond) {
  const w = s.weather, wa = s.wind_along
  return `<div class="tiles">
   <div><b>${w ? Math.round(w.temp) + '°' : '–'}</b><span>${w ? esc(wxWord(w)) : 'Wetter unbekannt'}</span></div>
   <div class="${wa == null ? '' : kind(wa)}"><b>${wa == null ? (w ? ms(w.wind) : '–') : esc(windShort(wa))}</b><span>${wa == null ? (w ? 'm/s Wind' : 'Wind') : wa > CALM ? 'Rückenwind' : wa < -CALM ? 'Gegenwind' : 'kaum Wind'}</span></div>
   <div><b>${esc(groundName(s.ground) || '–')}</b><span>Boden</span></div>
  </div>`
}

/** Kurz fuer die Sessions-Liste: „6° · +1,6 m/s · trocken“ */
export function condShort(s: Cond) {
  const parts: string[] = []
  if (s.weather) parts.push(`${Math.round(s.weather.temp)}°`)
  if (s.wind_along != null) parts.push(windShort(s.wind_along))
  else if (s.weather) parts.push(`${Math.round(s.weather.wind)} km/h`)
  if (s.ground) parts.push(groundName(s.ground))
  return parts.join(' · ') || 'Wetter unbekannt'
}
