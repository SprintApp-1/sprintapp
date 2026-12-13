import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { LatLon } from './geo'
import type { Arena, Track } from './tracks'

// Satellitenkarte mit Leaflet. Kacheln: Esri World Imagery, werden zur Laufzeit geladen.
const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ATTRIBUTION = 'Satellitenbild: Esri, Maxar, Earthstar Geographics'

export function satelliteMap(el: HTMLElement, arena: Arena) {
  const map = L.map(el, { zoomControl: false, attributionControl: true, maxZoom: 21 })
    .setView([arena.lat, arena.lon], arena.zoom)
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Hineinzoomen', zoomOutTitle: 'Herauszoomen' }).addTo(map)
  L.tileLayer(TILES, { maxNativeZoom: 19, maxZoom: 21, attribution: ATTRIBUTION }).addTo(map)
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>')
  return map
}

/** Runder Punkt als Marker; mit Text (z. B. „Z“ fuers Ziel) */
export function dot(color: string, label = '', big = false) {
  const s = big ? 26 : 18
  return L.divIcon({
    className: 'mapdot',
    html: `<span style="background:${color};width:${s}px;height:${s}px">${label}</span>`,
    iconSize: [s, s], iconAnchor: [s / 2, s / 2]
  })
}

/** Strecke zeichnen: Kurve gestrichelt, Gerade durchgezogen, Start als Punkt, Ziel als weisser Balken */
export function drawTrack(layer: L.LayerGroup, t: Pick<Track, 'start' | 'curve' | 'finish'>, color: string, weight = 5) {
  if (t.curve) {
    L.polyline(curvePath(t.start, t.curve, t.finish), { color, weight, dashArray: '2 9', lineCap: 'round', interactive: false }).addTo(layer)
    L.polyline([t.curve, t.finish], { color, weight, interactive: false }).addTo(layer)
  } else {
    L.polyline([t.start, t.finish], { color, weight, interactive: false }).addTo(layer)
  }
  L.marker(t.start, { icon: dot(color), interactive: false, keyboard: false }).addTo(layer)
  L.marker(t.finish, { icon: dot('#ffffff', '', false), interactive: false, keyboard: false }).addTo(layer)
}

/**
 * Halbkreis von Start zum Kurvenausgang, so gewoelbt, dass er vom Ziel weg zeigt
 * (wie die Kurve vor der Zielgeraden). Nur zur Anzeige.
 */
export function curvePath(a: LatLon, b: LatLon, finish?: LatLon): LatLon[] {
  const k = Math.cos(a[0] * Math.PI / 180)
  const ax = a[1] * k, ay = a[0], bx = b[1] * k, by = b[0]
  const cx = (ax + bx) / 2, cy = (ay + by) / 2
  const r = Math.hypot(bx - ax, by - ay) / 2
  if (r === 0) return [a, b]
  const a0 = Math.atan2(ay - cy, ax - cx)
  // Richtung des Bogens: auf der Seite, die vom Ziel abgewandt ist
  let sign = 1
  if (finish) {
    const fx = finish[1] * k - cx, fy = finish[0] - cy
    const mx = Math.cos(a0 + Math.PI / 2), my = Math.sin(a0 + Math.PI / 2)
    sign = fx * mx + fy * my > 0 ? -1 : 1
  }
  const pts: LatLon[] = []
  for (let i = 0; i <= 24; i++) {
    const ang = a0 + sign * Math.PI * i / 24
    pts.push([cy + r * Math.sin(ang), (cx + r * Math.cos(ang)) / k])
  }
  return pts
}

export function boundsOf(tracks: Pick<Track, 'start' | 'curve' | 'finish'>[]) {
  const pts = tracks.flatMap(t => [t.start, t.finish, ...(t.curve ? curvePath(t.start, t.curve, t.finish) : [])])
  return pts.length ? L.latLngBounds(pts) : null
}

export { L }
