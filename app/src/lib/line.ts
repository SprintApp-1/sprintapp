// Ticket 22: Ziellinie im Kamerabild, frei drehbar. Reine Geometrie ohne DOM, getestet in line.test.ts.
// Koordinaten 0..1 relativ zur Breite und Hoehe (vom Kamerabild-Kasten oder vom Videobild).

export type Line = { x1: number; y1: number; x2: number; y2: number }

export const vertical = (x: number): Line => ({ x1: x, y1: 0.04, x2: x, y2: 0.96 })
export const horizontal = (y: number): Line => ({ x1: 0.04, y1: y, x2: 0.96, y2: y })
export const mid = (l: Line) => ({ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 })

const clamp = (v: number, a = 0.01, b = 0.99) => Math.min(b, Math.max(a, v))

/** Gespeicherte Linie pruefen; alte Speicherung war nur eine x-Position (senkrecht) */
export function parseLine(v: unknown): Line {
  if (typeof v === 'number' && isFinite(v)) return vertical(clamp(v))
  const o = v as Partial<Line> | null
  if (o && [o.x1, o.y1, o.x2, o.y2].every(n => typeof n === 'number' && isFinite(n))) {
    const l = { x1: clamp(o.x1!), y1: clamp(o.y1!), x2: clamp(o.x2!), y2: clamp(o.y2!) }
    if (Math.hypot(l.x2 - l.x1, l.y2 - l.y1) >= 0.05) return l
  }
  return vertical(0.5)
}

/** Ganze Linie verschieben, ohne dass ein Ende aus dem Bild rutscht */
export function moveLine(l: Line, dx: number, dy: number): Line {
  dx = Math.min(0.99 - Math.max(l.x1, l.x2), Math.max(0.01 - Math.min(l.x1, l.x2), dx))
  dy = Math.min(0.99 - Math.max(l.y1, l.y2), Math.max(0.01 - Math.min(l.y1, l.y2), dy))
  return { x1: l.x1 + dx, y1: l.y1 + dy, x2: l.x2 + dx, y2: l.y2 + dy }
}

/** Ein Ende setzen (Griff ziehen); zu kurze Linien werden nicht angenommen */
export function setEnd(l: Line, end: 1 | 2, x: number, y: number): Line {
  const n = end === 1 ? { ...l, x1: clamp(x), y1: clamp(y) } : { ...l, x2: clamp(x), y2: clamp(y) }
  return Math.hypot(n.x2 - n.x1, n.y2 - n.y1) < 0.05 ? l : n
}

/** Winkel in Grad: 0 = waagerecht, 90 = senkrecht */
export const angle = (l: Line) => Math.round(Math.abs(Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180 / Math.PI)) % 180

/**
 * Kasten -> Videobild bei object-fit: cover. Der Kasten zeigt einen Ausschnitt des Videos,
 * darum liegt ein Punkt im Kasten woanders im vollen Bild.
 */
export function boxToFrame(l: Line, boxW: number, boxH: number, vidW: number, vidH: number): Line {
  if (!(boxW > 0 && boxH > 0 && vidW > 0 && vidH > 0)) return l
  const s = Math.max(boxW / vidW, boxH / vidH), dw = vidW * s, dh = vidH * s
  const ox = (boxW - dw) / 2, oy = (boxH - dh) / 2
  const fx = (x: number) => (x * boxW - ox) / dw, fy = (y: number) => (y * boxH - oy) / dh
  return { x1: fx(l.x1), y1: fy(l.y1), x2: fx(l.x2), y2: fy(l.y2) }
}

/**
 * Pixel eines W x H Graustufenbilds entlang der Linie: pro Bildpunkt Abstand ein Schritt,
 * quer dazu je ein Pixel links und rechts (Streifen 3 Pixel breit). Gibt Indizes y*W+x zurueck.
 */
export function stripIndices(l: Line, W: number, H: number): Int32Array {
  const ax = l.x1 * (W - 1), ay = l.y1 * (H - 1), bx = l.x2 * (W - 1), by = l.y2 * (H - 1)
  const len = Math.hypot(bx - ax, by - ay)
  const n = Math.max(2, Math.ceil(len) + 1)
  const nx = len ? -(by - ay) / len : 1, ny = len ? (bx - ax) / len : 0
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), px = ax + (bx - ax) * t, py = ay + (by - ay) * t
    for (const o of [-1, 0, 1]) {
      const x = Math.round(px + nx * o), y = Math.round(py + ny * o)
      if (x >= 0 && x < W && y >= 0 && y < H) out.push(y * W + x)
    }
  }
  return Int32Array.from(out)
}
