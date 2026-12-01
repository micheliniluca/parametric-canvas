import type { BoltObject, Point } from '../types'
import { boltCenters, boltDims } from './boltUtils'

/**
 * Accessibilità del bullone e distanze dai bordi.
 * - Spazio minimo per la manovra di dadi esagonali (UNI 6761), per apertura di chiave S:
 *   chiave a forchetta a, b, n, f, g, R (b = asse–parete laterale, g = interasse minimo tra dadi,
 *   R = raggio di manovra per una rotazione di 15°); chiave poligonale h (asse–parete), k (interasse);
 *   chiave a bussola a mano D (diametro libero minimo).
 * - Distanze e interassi dei bulloni secondo EN 1993-1-8, prospetto 3.3 (fori normali).
 */

type Open = { a: number; b: number; n: number; f: number; g: number; R: number }
// S: a, b, n, f, g, R (chiavi a forchetta) · h, k (poligonali)
const OPEN: Record<number, [number, number, number, number, number, number, number, number]> = {
  8: [9, 7, 16.5, 10.5, 18.5, 17, 7.25, 14],
  10: [9, 8.5, 20, 13, 22.5, 20.5, 9.25, 17],
  13: [11, 10, 23, 16, 28.5, 25.5, 11.5, 21.5],
  16: [14, 12, 29, 18, 33.5, 30, 13.75, 25.5],
  18: [15.5, 13, 31.5, 20.5, 37.5, 34, 15, 28.5],
  21: [17.5, 15.5, 34.5, 23, 43, 38.5, 17, 33],
  24: [19, 17.5, 38.5, 25, 48, 43, 19.75, 38],
  30: [23, 20.5, 48, 30, 60, 53, 23.75, 46],
  34: [25, 22.5, 52.5, 34.5, 68, 59.5, 27, 52],
  36: [26.5, 23.5, 54, 37, 73, 63.5, 28.25, 55],
  41: [30, 26, 62, 41.5, 82.5, 71, 32.25, 63],
  46: [35, 28.5, 67, 45, 90, 77.5, 36.25, 71],
  55: [45, 32.5, 77, 49, 102.5, 88.5, 45, 88],
}
/** chiave a bussola a mano: diametro libero minimo D (quadro più piccolo disponibile) */
const SOCKET: Record<number, number> = { 8: 14, 10: 17, 13: 21, 16: 26, 18: 27, 21: 30.5, 24: 35, 30: 43.5, 34: 51.5, 36: 54, 41: 60, 46: 66.5, 55: 77.5 }

export type WrenchTool = 'none' | 'socket' | 'ring' | 'open'
export const TOOL_LABEL: Record<WrenchTool, string> = {
  none: 'Nessuna', socket: 'Bussola a mano', ring: 'Chiave poligonale', open: 'Chiave a forchetta',
}

export function wrenchData(S: number) {
  const keys = Object.keys(OPEN).map(Number)
  const k = keys.find(x => x >= S) ?? keys[keys.length - 1]
  const [a, b, n, f, g, R, h, kk] = OPEN[k]
  const open: Open = { a, b, n, f, g, R }
  return { S: k, open, ring: { h, k: kk }, socket: SOCKET[k] }
}

/** Interasse minimo tra bulloni e distanza minima dall'asse a un ostacolo per l'attrezzo scelto */
export function toolClearance(tool: WrenchTool, S: number) {
  const w = wrenchData(S)
  const c = (v: number) => String(v).replace('.', ',')
  switch (tool) {
    case 'socket': return { pitch: w.socket, wall: w.socket / 2, note: `D ${c(w.socket)}` }
    case 'ring': return { pitch: w.ring.k, wall: w.ring.h, note: `h ${c(w.ring.h)} · k ${c(w.ring.k)}` }
    case 'open': return { pitch: w.open.g, wall: w.open.b, note: `b ${c(w.open.b)} · g ${c(w.open.g)} · R ${c(w.open.R)}` }
    default: return null
  }
}

/* ---------- EN 1993-1-8, prospetto 3.3 ---------- */

export type Exposure = 'exposed' | 'protected' | 'weathering'
export const EXPOSURE_LABEL: Record<Exposure, string> = {
  exposed: 'Esposto alle intemperie', protected: 'Non esposto', weathering: 'Acciaio EN 10025-5 non protetto',
}

export function boltSpacingLimits(d0: number, t: number, exposure: Exposure) {
  const min = { e1: 1.2 * d0, e2: 1.2 * d0, p1: 2.2 * d0, p2: 2.4 * d0 }
  const max = exposure === 'exposed'
    ? { e1: 4 * t + 40, e2: 4 * t + 40, p1: Math.min(14 * t, 200), p2: Math.min(14 * t, 200) }
    : exposure === 'protected'
      ? { e1: Infinity, e2: Infinity, p1: Math.min(14 * t, 200), p2: Math.min(14 * t, 200) }
      : { e1: Math.max(8 * t, 125), e2: Math.max(8 * t, 125), p1: Math.min(14 * t, 175), p2: Math.min(14 * t, 175) }
  return { min, max }
}

/** distanze effettive: quelle scelte o le minime arrotondate ai 5 mm */
export function plateDistances(o: BoltObject) {
  const d0 = boltDims(o.diameter).d0
  const r5 = (v: number) => Math.ceil(v / 5) * 5
  return { d0, e1: o.e1 ?? r5(1.2 * d0), e2: o.e2 ?? r5(1.2 * d0) }
}

export type Check = { label: string; value: string; ok: boolean }

export function boltChecks(o: BoltObject): Check[] {
  const D = boltDims(o.diameter)
  const t = o.plateT ?? 10
  const exp = o.exposure ?? 'protected'
  const L = boltSpacingLimits(D.d0, t, exp)
  const { e1, e2 } = plateDistances(o)
  const cols = Math.max(1, Math.round(o.cols)), rows = Math.max(1, Math.round(o.rows))
  const nf = (v: number) => (+v.toFixed(1)).toLocaleString('it-IT')
  const lim = (lo: number, hi: number) => (Number.isFinite(hi) ? `${nf(lo)}–${nf(hi)} mm` : `≥ ${nf(lo)} mm`)
  const out: Check[] = [
    { label: `Distanza dal bordo e1 ${lim(L.min.e1, L.max.e1)} (prosp. 3.3)`, value: `${nf(e1)} mm`, ok: e1 >= L.min.e1 - 0.05 && e1 <= L.max.e1 + 0.05 },
    { label: `Distanza dal bordo e2 ${lim(L.min.e2, L.max.e2)} (prosp. 3.3)`, value: `${nf(e2)} mm`, ok: e2 >= L.min.e2 - 0.05 && e2 <= L.max.e2 + 0.05 },
  ]
  if (cols > 1) out.push({ label: `Interasse p1 ${lim(L.min.p1, L.max.p1)} (prosp. 3.3)`, value: `${nf(o.pitchX)} mm`, ok: o.pitchX >= L.min.p1 - 0.05 && o.pitchX <= L.max.p1 + 0.05 })
  if (rows > 1) out.push({ label: `Interasse p2 ${lim(L.min.p2, L.max.p2)} (prosp. 3.3)`, value: `${nf(o.pitchY)} mm`, ok: o.pitchY >= L.min.p2 - 0.05 && o.pitchY <= L.max.p2 + 0.05 })
  const tool = o.tool ?? 'none'
  const c = toolClearance(tool, D.s)
  if (c) {
    if (cols > 1) out.push({ label: `Interasse p1 per ${TOOL_LABEL[tool].toLowerCase()} ≥ ${nf(c.pitch)} (UNI 6761)`, value: `${nf(o.pitchX)} mm`, ok: o.pitchX >= c.pitch - 0.05 })
    if (rows > 1) out.push({ label: `Interasse p2 per ${TOOL_LABEL[tool].toLowerCase()} ≥ ${nf(c.pitch)} (UNI 6761)`, value: `${nf(o.pitchY)} mm`, ok: o.pitchY >= c.pitch - 0.05 })
    out.push({ label: `Asse–ostacolo ≥ ${nf(c.wall)} mm (UNI 6761)`, value: c.note, ok: true })
  }
  return out
}

/* ---------- disegno: chiave, contorno minimo, piastra minima ---------- */

const f2 = (n: number) => +n.toFixed(2)
const circle = (c: Point, r: number) => `M ${f2(c.x - r)} ${f2(c.y)} a ${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0 a ${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0 Z `
const poly = (pts: Point[], close = true) => `M ${pts.map(p => `${f2(p.x)} ${f2(p.y)}`).join(' L ')}${close ? ' Z' : ''} `

/** Geometria aggiuntiva in vista dalla testa / dal dado / del foro (coordinate mondo non ruotate) */
export function boltAccessDrawing(o: BoltObject) {
  let tool = '', clearance = '', plate = ''
  if (o.view === 'section') return { tool, clearance, plate }
  const D = boltDims(o.diameter)
  const S = D.s
  const w = wrenchData(S)
  const centers = boltCenters(o)
  const ang = ((o.toolAngle ?? 0) * Math.PI) / 180
  const u = { x: Math.cos(ang), y: Math.sin(ang) }, v = { x: -u.y, y: u.x }
  const at = (c: Point, a: number, b: number): Point => ({ x: c.x + u.x * a + v.x * b, y: c.y + u.y * a + v.y * b })
  const kind = o.tool ?? 'none'
  // l'attrezzo si disegna sul primo bullone (gli altri hanno solo il contorno minimo)
  centers.forEach((c, i) => {
    if (kind === 'socket') {
      clearance += circle(c, w.socket / 2)
      if (i === 0) tool += circle(c, w.socket / 2 - 2) + circle(c, (S * 1.1547) / 2 + 1.5)
    } else if (kind === 'ring') {
      clearance += circle(c, w.ring.h)
      if (i === 0) {
        const rh = w.ring.h - 1, hw = Math.max(S * 0.32, 6), Lh = S * 9
        // testa ad anello e manico
        tool += circle(c, rh) + circle(c, (S * 1.1547) / 2 + 1)
        tool += poly([at(c, rh * 0.8, -hw), at(c, Lh, -hw * 0.8), at(c, Lh, hw * 0.8), at(c, rh * 0.8, hw)])
      }
    } else if (kind === 'open') {
      // contorno di manovra: raggio R per la rotazione di 15°
      clearance += circle(c, w.open.R)
      if (i === 0) {
        const rh = w.open.n / 2, hw = Math.max(S * 0.3, 6), Lh = S * 10, s2 = S / 2
        // la testa si appoggia sui piatti dell'esagono (multipli di 60°), il manico va nella direzione scelta
        const jawAng = Math.round((o.toolAngle ?? 0) / 60) * 60 * (Math.PI / 180)
        const ju = { x: Math.cos(jawAng), y: Math.sin(jawAng) }, jv = { x: -ju.y, y: ju.x }
        const at = (cc: Point, a: number, b: number): Point => ({ x: cc.x + ju.x * a + jv.x * b, y: cc.y + ju.y * a + jv.y * b })
        const ath = (cc: Point, a: number, b: number): Point => ({ x: cc.x + u.x * a + v.x * b, y: cc.y + u.y * a + v.y * b })
        // testa a forchetta aperta dal lato opposto al manico, ganasce sui piatti dell'esagono
        // arco esterno dalla ganascia superiore, attorno al lato del manico, fino a quella inferiore
        const beta = Math.asin(Math.min(0.95, s2 / rh))
        const pts: Point[] = []
        for (let k = 0; k <= 24; k++) {
          const th = Math.PI - beta - (k / 24) * (2 * Math.PI - 2 * beta)
          pts.push(at(c, rh * Math.cos(th), rh * Math.sin(th)))
        }
        // fondo della forcella oltre lo spigolo dell'esagono, ganasce sui piatti
        const bottom = S * 0.62
        tool += poly([...pts, at(c, bottom, -s2), at(c, bottom, s2)])
        tool += poly([ath(c, rh * 0.85, -hw), ath(c, Lh, -hw * 0.8), ath(c, Lh, hw * 0.8), ath(c, rh * 0.85, hw)])
      }
    }
  })
  if (o.showPlate) {
    const { e1, e2 } = plateDistances(o)
    const xs = centers.map(c => c.x), ys = centers.map(c => c.y)
    plate = poly([
      { x: Math.min(...xs) - e1, y: Math.min(...ys) - e2 }, { x: Math.max(...xs) + e1, y: Math.min(...ys) - e2 },
      { x: Math.max(...xs) + e1, y: Math.max(...ys) + e2 }, { x: Math.min(...xs) - e1, y: Math.max(...ys) + e2 },
    ])
  }
  return { tool, clearance, plate }
}
