import type { AccessLadderObject, PlatformObject, Point, StairObject } from '../types'

/**
 * Mezzi di accesso permanenti secondo UNI EN ISO 14122 (parti 2, 3 e 4), in prospetto laterale.
 * - Scala (20°–45°) e scala a gradini ripida (45°–75°): alzata e pedata calcolate rispettando
 *   600 ≤ g + 2h ≤ 660 mm (scale), rampe di altezza massima 3000 mm con pianerottoli intermedi ≥ 800 mm,
 *   corrimano a 900–1000 mm sul filo dei gradini, parapetto sui pianerottoli.
 * - Scala fissa a pioli (75°–90°): pioli equidistanti 225–300 mm, montanti prolungati 1100 mm oltre lo sbarco,
 *   gabbia di protezione oltre 3000 mm di salita (inizio a 2200–3000 mm, anelli ≤ 1500 mm, barre ≤ 300 mm).
 * - Piattaforma / passerella e parapetto: corrimano ≥ 1100 mm, corrente intermedio con luci ≤ 500 mm,
 *   fermapiede ≥ 100 mm, montanti a interasse ≤ 1500 mm.
 * I valori sono calcolati in automatico; la tabella di verifica riporta i requisiti principali.
 * Origine e verso: (x1, y1) = punto di partenza a terra, (x2, y2) = arrivo (y verso il basso come sulla tela).
 */

export type Check = { label: string; value: string; ok: boolean }
export type Drawing = { outline: string; thin: string; axis: string; bounds: { x: number; y: number; w: number; h: number }; checks: Check[]; label: string }

const f = (n: number) => +n.toFixed(2)
const nf = (n: number, d = 0) => (+n.toFixed(d)).toLocaleString('it-IT')

/** costruttore del disegno in coordinate locali (u orizzontale nel verso di salita, v verso l'alto) */
function canvas(x0: number, y0: number, dir: number, angle = 0) {
  let outline = '', thin = '', axis = ''
  const all: Point[] = []
  // rotazione (gradi, oraria come sulla tela) attorno all'origine
  const ca = Math.cos((angle * Math.PI) / 180), sa = Math.sin((angle * Math.PI) / 180)
  const W = (u: number, v: number): Point => {
    const x = dir * u, y = -v
    return { x: x0 + x * ca - y * sa, y: y0 + x * sa + y * ca }
  }
  const path = (pts: [number, number][], close: boolean) => {
    const w = pts.map(([u, v]) => W(u, v))
    all.push(...w)
    return `M ${w.map(p => `${f(p.x)} ${f(p.y)}`).join(' L ')}${close ? ' Z' : ''} `
  }
  return {
    W,
    poly: (pts: [number, number][]) => { outline += path(pts, true) },
    line: (pts: [number, number][]) => { thin += path(pts, false) },
    ax: (pts: [number, number][]) => { axis += path(pts, false) },
    /** tubo o piatto: nastro di larghezza w lungo il segmento */
    bar: (a: [number, number], b: [number, number], w: number) => {
      const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv) || 1
      const nu = (-dv / l) * w / 2, nv = (du / l) * w / 2
      outline += path([[a[0] + nu, a[1] + nv], [b[0] + nu, b[1] + nv], [b[0] - nu, b[1] - nv], [a[0] - nu, a[1] - nv]], true)
    },
    circle: (c: [number, number], r: number) => {
      outline += path(Array.from({ length: 16 }, (_, i) => [c[0] + r * Math.cos((i * Math.PI) / 8), c[1] + r * Math.sin((i * Math.PI) / 8)] as [number, number]), true)
    },
    done: () => {
      const xs = all.map(p => p.x), ys = all.map(p => p.y)
      const x = Math.min(...xs), y = Math.min(...ys)
      return { outline, thin, axis, bounds: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } }
    },
  }
}

type C = ReturnType<typeof canvas>

/** parapetto lungo un tratto orizzontale (u0 → u1) a quota v: montanti, corrimano, correnti, fermapiede */
function guardRail(c: C, u0: number, u1: number, v: number, H: number, toe = true) {
  const L = Math.abs(u1 - u0)
  const nPosts = Math.max(1, Math.ceil(L / 1500))
  const step = (u1 - u0) / nPosts
  for (let i = 0; i <= nPosts; i++) c.bar([u0 + i * step, v], [u0 + i * step, v + H], 40)
  c.bar([u0 - Math.sign(step || 1) * 20, v + H - 20], [u1 + Math.sign(step || 1) * 20, v + H - 20], 40)
  const rails = railLevels(H)
  for (const r of rails) c.bar([u0, v + r], [u1, v + r], 30)
  if (toe) c.poly([[u0, v + 10], [u1, v + 10], [u1, v + 110], [u0, v + 110]])
  return { posts: nPosts, spacing: L / nPosts, rails }
}

/** quote dei correnti intermedi: luci (fermapiede–corrente–corrimano) non oltre 500 mm */
export function railLevels(H: number) {
  const bottom = 110, top = H - 40
  const n = Math.max(1, Math.ceil((top - bottom) / 500)) - 1
  return Array.from({ length: n }, (_, i) => bottom + ((top - bottom) * (i + 1)) / (n + 1))
}

/* ================= SCALA E SCALA A GRADINI ================= */

/** Tab. 2 della 14122-3: distanza libera X tra linea di pendenza e corrimano della scala a gradini (esempio) */
const STEP_LADDER_X: [number, number][] = [[45, 625], [50, 500], [55, 375], [60, 250], [65, 200], [70, 150], [75, 100]]
export const stepLadderX = (alpha: number) => {
  const a = Math.min(75, Math.max(45, alpha))
  for (let i = 0; i < STEP_LADDER_X.length - 1; i++) {
    const [a0, x0] = STEP_LADDER_X[i], [a1, x1] = STEP_LADDER_X[i + 1]
    if (a <= a1) return x0 + ((x1 - x0) * (a - a0)) / (a1 - a0)
  }
  return 100
}

export function stairDims(o: StairObject) {
  const dx = o.x2 - o.x1, dy = o.y1 - o.y2
  const H = Math.abs(dy) || 1
  const run = Math.abs(dx) || 1
  const ship = o.kind === 'ship'
  const [aMin, aMax] = ship ? [45, 75] : [20, 45]
  const clickAngle = (Math.atan2(H, run) * 180) / Math.PI
  const alpha0 = Math.min(aMax, Math.max(aMin, o.angle ?? clickAngle))
  const t = Math.tan((alpha0 * Math.PI) / 180)
  const width = o.width ?? (ship ? 600 : 800)
  // rampe: scala unica fino a 4000 mm (scala) / 3000 mm (a gradini); altrimenti rampe ≤ 3000 mm con pianerottoli
  const single = ship ? 3000 : 4000
  const flights = H <= single + 1e-9 ? 1 : Math.ceil(H / 3000 - 1e-9)
  const Hf = H / flights
  /** numero di alzate con alzata h nell'intervallo [lo, hi], la più vicina al valore cercato */
  const pick = (target: number, lo: number, hi: number) => {
    let best = Math.max(2, Math.round(Hf / target))
    for (let k = Math.max(2, Math.floor(Hf / hi)); k <= Math.ceil(Hf / lo) + 1; k++) {
      const hk = Hf / k
      if (hk >= lo - 1e-9 && hk <= hi + 1e-9 && Math.abs(hk - target) < Math.abs(Hf / best - target)) best = k
    }
    return best
  }
  let n: number, h: number, g: number, tread: number
  if (!ship) {
    // 600 ≤ g + 2h ≤ 660 (si usa 630) e pedata 210–310 mm: alzata tra 160 e 210 mm
    const hT = Math.min(210, Math.max(160, (630 * t) / (1 + 2 * t)))
    n = pick(hT, 160, 210)
    h = Hf / n
    g = Math.min(310, Math.max(210, 630 - 2 * h))
    tread = g + 10
  } else {
    // Tab. 1: 45°–60° alzata 150–200 mm, 60°–75° alzata 230–300 mm; pedata g ≥ 80 mm
    const [lo, hi] = alpha0 <= 60 ? [150, 200] : [230, 300]
    n = pick(alpha0 <= 60 ? 180 : 260, lo, hi)
    h = Hf / n
    g = Math.max(80, h / t)
    tread = g + 10
  }
  const landing = Math.max(800, width, o.landing ?? 1000)
  const flightRun = (n - 1) * g
  const total = flights * flightRun + (flights - 1) * landing
  return { H, flights, Hf, n, h, g, tread, alpha: (Math.atan2(h, g) * 180) / Math.PI, landing, flightRun, total, ship, aMin, aMax, clickAngle, width, single }
}

export function stairDrawing(o: StairObject): Drawing {
  const D = stairDims(o)
  // si parte dal punto più basso e si sale verso l'altro
  const up = o.y2 <= o.y1
  const bx = up ? o.x1 : o.x2, by = up ? o.y1 : o.y2
  const tx = up ? o.x2 : o.x1
  const dir = Math.sign(tx - bx) || 1
  const c = canvas(bx, by, dir)
  const { n, h, g, tread, landing, Hf } = D
  const rail = o.railHeight ?? 1000
  const T = 30 // spessore del grigliato
  const sDepth = D.ship ? 160 : 200
  const tn = h / g
  let u0 = 0, v0 = 0
  for (let fl = 0; fl < D.flights; fl++) {
    // cosciale (UPN / piatto) parallelo alla linea dei fili
    const line = (u: number) => v0 + h + (u - u0) * tn
    const Dv = sDepth / Math.cos(Math.atan(tn))
    const top = -12
    const ua = u0 + (v0 - (v0 + h + top)) / tn
    const ub = u0 + (v0 - (v0 + h - Dv)) / tn
    const uEnd = u0 + (n - 1) * g
    const vTop = v0 + Hf
    const ut = u0 + (vTop - (v0 + h + top)) / tn
    c.poly([[ua, v0], [Math.min(ut, uEnd), vTop], [uEnd, vTop], [uEnd, line(uEnd) - Dv], [ub, v0]])
    // gradini in grigliato sopra il cosciale: pedata i con il filo a u0 + (i-1)g, quota v0 + i·h
    for (let i = 1; i < n; i++) {
      const nu = u0 + (i - 1) * g, nv = v0 + i * h
      c.poly([[nu, nv], [nu + tread, nv], [nu + tread, nv - T], [nu, nv - T]])
    }
    // corrimano e corrente intermedio paralleli alla rampa, montanti
    // scala: corrimano a quota verticale `rail` sul filo; scala a gradini: distanza X (Tab. 2) dalla linea di pendenza
    const railV = D.ship ? stepLadderX(D.alpha) / Math.cos(Math.atan(tn)) : rail
    const r0: [number, number] = [u0, line(u0) + railV], r1: [number, number] = [uEnd, vTop + railV]
    c.bar(r0, r1, 40)
    if (!D.ship) c.bar([u0, line(u0) + rail / 2], [uEnd, vTop + rail / 2], 30)
    const posts = Math.max(1, Math.ceil(Math.hypot(uEnd - u0, vTop - line(u0)) / 1500))
    for (let i = 0; i <= posts; i++) {
      const u = u0 + ((uEnd - u0) * i) / posts
      const vb = Math.min(vTop, line(u) + top)
      c.bar([u, vb], [u, Math.min(vTop, line(u)) + railV], 40)
    }
    // pianerottolo intermedio con parapetto
    if (fl < D.flights - 1) {
      c.poly([[uEnd, vTop], [uEnd + landing, vTop], [uEnd + landing, vTop - T], [uEnd, vTop - T]])
      c.poly([[uEnd, vTop - T], [uEnd + landing, vTop - T], [uEnd + landing, vTop - T - 160], [uEnd, vTop - T - 160]])
      guardRail(c, uEnd, uEnd + landing, vTop, 1100)
    }
    // linea di pendenza (asse)
    c.ax([[u0, v0 + h], [uEnd, vTop]])
    u0 = uEnd + (fl < D.flights - 1 ? landing : 0)
    v0 = vTop
  }
  // livello di arrivo
  c.line([[u0, v0], [u0 + 400, v0]])
  c.line([[-400, 0], [0, 0]])
  const r = c.done()
  const width = D.width
  const range = (v: number, lo: number, hi: number) => v >= lo - 0.05 && v <= hi + 0.05
  const kneeGap = Math.max(rail / 2 - 15, rail - rail / 2 - 35)
  const checks: Check[] = D.ship
    ? [
        { label: 'Inclinazione 45°–75° (14122-1)', value: `${nf(D.alpha, 1)}°`, ok: range(D.alpha, 45, 75) },
        D.alpha <= 60
          ? { label: 'Alzata 150–200 mm per 45°–60° (Tab. 1)', value: `${nf(D.h, 1)} mm`, ok: range(D.h, 150, 200) }
          : { label: 'Alzata 230–300 mm per 60°–75° (Tab. 1)', value: `${nf(D.h, 1)} mm`, ok: range(D.h, 230, 300) },
        { label: 'Pedata g ≥ 80 mm (6.1)', value: `${nf(D.g, 1)} mm`, ok: D.g >= 79.95 },
        { label: 'Sovrapposizione r ≥ 0 mm (6.3)', value: `${nf(D.tread - D.g)} mm`, ok: D.tread - D.g >= 0 },
        { label: 'Larghezza libera 500–800 mm, preferibile 600 (6.4)', value: `${nf(width)} mm`, ok: range(width, 500, 800) },
        { label: 'Altezza della rampa ≤ 3000 mm (6.8)', value: `${nf(Hf)} mm`, ok: Hf <= 3000.5 },
        { label: 'Due corrimani, distanza X dalla linea di pendenza (Tab. 2)', value: `${nf(stepLadderX(D.alpha))} mm`, ok: true },
        { label: 'Altezza libera e ≥ 2300 mm, franco c ≥ 850 mm (6.6, 6.7)', value: 'da verificare', ok: true },
      ]
    : [
        { label: 'Inclinazione 20°–45° (14122-1)', value: `${nf(D.alpha, 1)}°`, ok: range(D.alpha, 20, 45) },
        { label: '600 ≤ g + 2h ≤ 660 mm (5.1)', value: `${nf(D.g + 2 * D.h)} mm`, ok: range(D.g + 2 * D.h, 600, 660) },
        { label: 'Pedata g 210–310 mm (5.2)', value: `${nf(D.g, 1)} mm`, ok: range(D.g, 210, 310) },
        { label: 'Sovrapposizione r ≥ 10 mm (5.3)', value: `${nf(D.tread - D.g)} mm`, ok: D.tread - D.g >= 9.95 },
        D.flights === 1
          ? { label: 'Rampa unica: salita ≤ 4000 mm (5.9)', value: `${nf(D.H)} mm`, ok: D.H <= 4000.5 }
          : { label: 'Più rampe: ciascuna ≤ 3000 mm (5.9)', value: `${nf(Hf)} mm`, ok: Hf <= 3000.5 },
        ...(D.flights > 1 ? [{ label: 'Pianerottolo ≥ larghezza della scala e ≥ 800 mm (5.9)', value: `${nf(landing)} mm`, ok: landing >= Math.max(800, width) }] : []),
        { label: 'Larghezza libera ≥ 800 mm; 1000 per più persone (5.8)', value: `${nf(width)} mm`, ok: width >= 800 },
        { label: 'Corrimano 900–1000 mm sul filo, ≥ 1100 sui pianerottoli (7.2.1.4)', value: `${nf(rail)} mm`, ok: range(rail, 900, 1000) },
        { label: 'Luci tra corrimano, corrente e cosciale ≤ 500 mm (7.2.1.2)', value: `${nf(kneeGap)} mm`, ok: kneeGap <= 500 },
        { label: 'Due corrimani (uno se addossata a parete e larga < 1200) (7.2.1.3)', value: 'nel disegno: lato in vista', ok: true },
        { label: 'Altezza libera e ≥ 2300 mm, franco c ≥ 1900 mm (5.6, 5.7)', value: 'da verificare', ok: true },
      ]
  const label = `${D.ship ? 'Scala a gradini' : 'Scala'} H ${nf(D.H)} · ${D.flights > 1 ? `${D.flights} rampe × ` : ''}${D.n} alzate h ${nf(D.h, 1)} · pedata g ${nf(D.g, 1)} · ${nf(D.alpha, 1)}°`
  return { ...r, checks, label }
}

/* ================= SCALA FISSA A PIOLI ================= */

export function ladderDims(o: AccessLadderObject) {
  const H = Math.abs(o.y1 - o.y2) || 1
  // pioli equidistanti 225–300 mm (5.2.2.2); il più alto al livello dello sbarco (5.4.3)
  let n = Math.max(1, Math.round(H / 280))
  while (H / n > 300) n++
  while (n > 1 && H / n < 225) n--
  const t = H / n
  // protezione contro le cadute da 3000 mm di salita (4.2.1): gabbia
  const cageNeeded = H >= 3000
  const cage = o.cage === 'on' || (o.cage !== 'off' && cageNeeded)
  const cageStart = Math.min(3000, Math.max(2200, o.cageStart ?? 2500))
  // la gabbia arriva all'altezza del parapetto dello sbarco (5.5.1.2)
  const cageTop = H + 1100
  const hoops = cage ? Math.max(2, Math.ceil((cageTop - cageStart) / 1500) + 1) : 0
  const depth = Math.min(800, Math.max(650, o.cageDepth ?? 700))
  const cageWidth = Math.min(800, Math.max(650, o.cageWidth ?? 700))
  const width = o.width ?? 500
  const wallGap = o.wallGap ?? 200
  // montanti verticali della gabbia equidistanti ≤ 300 mm lungo l'anello
  const R = cageWidth / 2, half = width / 2 + 12
  const side = Math.hypot(depth - R - 30, Math.max(0, R - half))
  const ringLen = 2 * side + Math.PI * R
  const uprights = Math.max(3, Math.ceil(ringLen / 300) - 1)
  return {
    H, n, t, cage, cageNeeded, cageStart, cageTop, hoops, hoopStep: hoops > 1 ? (cageTop - cageStart) / (hoops - 1) : 0,
    depth, cageWidth, width, wallGap, uprights, uprightStep: ringLen / (uprights + 1),
  }
}

export function ladderDrawing(o: AccessLadderObject): Drawing {
  const D = ladderDims(o)
  const up = o.y2 <= o.y1
  const bx = up ? o.x1 : o.x2, by = up ? o.y1 : o.y2
  const tx = up ? o.x2 : o.x1
  // il punto di arrivo indica il lato della piattaforma (parete); chi sale sta dall'altra parte, dove va la gabbia
  const dir = Math.sign(tx - bx) || 1
  const c = canvas(bx, by, dir, o.view === 'plan' ? o.planAngle ?? 0 : 0)
  const { H, n, t } = D
  if (o.view === 'plan') {
    // sezione orizzontale sopra un piolo: u = profondità (verso la parete), v = larghezza
    const hw = D.width / 2
    c.poly([[-30, hw], [30, hw], [30, hw + 12], [-30, hw + 12]])
    c.poly([[-30, -hw], [30, -hw], [30, -hw - 12], [-30, -hw - 12]])
    c.bar([0, -hw], [0, hw], 25)
    // parete o struttura dietro la scala, a ≥ 200 mm dal fronte dei pioli (4.1.3)
    const wu = -12.5 + D.wallGap
    c.poly([[wu, -hw - 500], [wu + 100, -hw - 500], [wu + 100, hw + 500], [wu, hw + 500]])
    if (D.cage) {
      // anello: dai montanti al semicerchio di diametro libero cageWidth, profondità libera dal piolo `depth`
      const R = D.cageWidth / 2, cu = -(D.depth - R), sh = hw + 12
      const pts: [number, number][] = [[-30, sh]]
      if (R > sh) pts.push([cu, R])
      for (let i = 0; i <= 24; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 24
        pts.push([cu + R * Math.cos(a), R * Math.sin(a)])
      }
      if (R > sh) pts.push([cu, -R])
      pts.push([-30, -sh])
      // fascia di 8 mm all'esterno della linea libera
      for (let i = 0; i < pts.length - 1; i++) c.bar(pts[i], pts[i + 1], 8)
      // montanti della gabbia all'interno dell'anello, a passo uguale
      const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))
      const total = segs.reduce((a, b) => a + b, 0)
      for (let k = 1; k <= D.uprights; k++) {
        let d = (total * k) / (D.uprights + 1), j = 0
        while (j < segs.length - 1 && d > segs[j]) { d -= segs[j]; j++ }
        const a = pts[j], b = pts[j + 1], f = d / (segs[j] || 1)
        const p: [number, number] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
        // verso l'interno (centro della gabbia)
        const du = cu - p[0], dv = -p[1], l = Math.hypot(du, dv) || 1
        const q: [number, number] = [p[0] + (du / l) * 10, p[1] + (dv / l) * 10]
        c.poly([[q[0] - 8, q[1] - 8], [q[0] + 8, q[1] - 8], [q[0] + 8, q[1] + 8], [q[0] - 8, q[1] + 8]])
      }
    }
    // assi della scala
    c.ax([[-D.depth - 150, 0], [D.wallGap + 150, 0]])
    c.ax([[0, -hw - 150], [0, hw + 150]])
  } else {
    // prospetto laterale: montante (piatto 60) e pioli (Ø 25)
    c.poly([[-30, 0], [30, 0], [30, H + 1100], [-30, H + 1100]])
    for (let i = 1; i <= n; i++) c.circle([0, i * t], 14)
    // montanti prolungati fino all'altezza del parapetto dello sbarco e piegati verso la piattaforma
    c.bar([0, H + 1100], [120, H + 1180], 50)
    c.bar([120, H + 1180], [260, H + 1100], 50)
    c.bar([260, H + 1100], [260, H], 50)
    c.line([[0, H], [700, H]])
    c.line([[-900, 0], [400, 0]])
    // parete dietro la scala
    c.line([[D.wallGap - 12.5, -100], [D.wallGap - 12.5, H - 200]])
    if (D.cage) {
      const dp = D.depth
      for (let i = 0; i < D.hoops; i++) {
        const v = D.cageStart + i * D.hoopStep
        c.poly([[0, v - 25], [-dp, v - 25], [-dp, v + 25], [0, v + 25]])
      }
      // montanti verticali visti di fianco: a varie profondità lungo l'anello
      const R = D.cageWidth / 2
      for (let k = 0; k <= 4; k++) {
        const a = (k * Math.PI) / 4
        const u = -(dp - R) - R * Math.sin(a)
        c.bar([u, D.cageStart], [u, D.cageTop], k === 2 ? 12 : 8)
      }
    }
    c.ax([[0, -100], [0, H + 1200]])
  }
  const r = c.done()
  const range = (v: number, lo: number, hi: number) => v >= lo - 0.05 && v <= hi + 0.05
  const checks: Check[] = [
    { label: 'Passo costante dei pioli 225–300 mm (5.2.2.2)', value: `${nf(t, 1)} mm`, ok: range(t, 225, 300) },
    { label: 'Primo piolo a 100–400 mm dalla partenza (5.4.2)', value: `${nf(t, 1)} mm`, ok: range(t, 100, 400) },
    { label: 'Piolo più alto al livello dello sbarco (5.4.3)', value: 'sì', ok: true },
    { label: 'Larghezza libera tra i montanti 400–600 mm (5.2.2.3)', value: `${nf(D.width)} mm`, ok: range(D.width, 400, 600) },
    { label: 'Apertura allo sbarco 500–700 mm (5.4.4.1)', value: `${nf(D.width)} mm`, ok: range(D.width, 500, 700) },
    { label: 'Distanza dietro la scala ≥ 200 mm dal fronte dei pioli (4.1.3)', value: `${nf(D.wallGap)} mm`, ok: D.wallGap >= 200 },
    { label: 'Protezione dalle cadute da 3000 mm di salita (4.2.1)', value: D.cage ? 'gabbia' : 'nessuna', ok: D.cage || !D.cageNeeded },
    ...(D.cage ? [
      { label: 'Anello più basso a 2200–3000 mm (5.5.1.2)', value: `${nf(D.cageStart)} mm`, ok: range(D.cageStart, 2200, 3000) },
      { label: 'Distanza tra gli anelli ≤ 1500 mm (5.5.1.2)', value: `${nf(D.hoopStep)} mm`, ok: D.hoopStep <= 1500.5 },
      { label: 'Montanti della gabbia a ≤ 300 mm (5.5.1.2)', value: `${D.uprights} a ${nf(D.uprightStep)} mm`, ok: D.uprightStep <= 300.5 },
      { label: 'Dimensione libera dell\'anello 650–800 mm (5.5.1.2)', value: `${nf(D.cageWidth)} mm`, ok: range(D.cageWidth, 650, 800) },
      { label: 'Distanza piolo–gabbia 650–800 mm (5.5.1.2)', value: `${nf(D.depth)} mm`, ok: range(D.depth, 650, 800) },
      { label: 'Gabbia fino al parapetto dello sbarco (5.5.1.2)', value: '+1100 mm', ok: true },
    ] : []),
    H <= 10000
      ? { label: 'Salita ≤ 10 m: rampa unica con gabbia ammessa (4.3.2)', value: `${nf(H)} mm`, ok: true }
      : { label: 'Oltre 10 m: rampe sfalsate ≤ 6000 mm con gabbia (4.3.3)', value: `${nf(H)} mm`, ok: false },
    { label: 'Parapetti allo sbarco per ≥ 1500 mm per lato (5.4.1)', value: 'da verificare', ok: true },
  ]
  const label = `Scala a pioli H ${nf(H)} · ${n} pioli passo ${nf(t, 1)}${D.cage ? ' · con gabbia' : ''}${o.view === 'plan' ? ' · pianta' : ''}`
  return { ...r, checks, label }
}

/* ================= PIATTAFORMA E PARAPETTO ================= */

export function platformDrawing(o: PlatformObject): Drawing {
  const dx = o.x2 - o.x1, dy = o.y2 - o.y1
  const L = Math.hypot(dx, dy) || 1
  const dir = Math.sign(dx) || 1
  // passerella orizzontale o in leggera pendenza: si lavora lungo la linea
  const ang = Math.atan2(-dy, Math.abs(dx) || 1e-6)
  const c = canvas(o.x1, o.y1, dir)
  const rot = (u: number, v: number): [number, number] => [u * Math.cos(ang) - v * Math.sin(ang), u * Math.sin(ang) + v * Math.cos(ang)]
  const H = 1100
  const R = (pts: [number, number][]) => pts.map(([u, v]) => rot(u, v))
  if (o.floor !== false) {
    c.poly(R([[0, 0], [L, 0], [L, -30], [0, -30]]))
    if (o.beam !== false) c.poly(R([[0, -30], [L, -30], [L, -190], [0, -190]]))
  }
  let spacing = 0, rails: number[] = []
  if (o.rail !== false) {
    // parapetto: montanti verticali, corrimano, correnti, fermapiede lungo la linea
    const nP = Math.max(1, Math.ceil(L / 1500))
    spacing = L / nP
    for (let i = 0; i <= nP; i++) {
      const [u, v] = rot(i * spacing, 0)
      c.bar([u, v], [u, v + H], 40)
    }
    c.bar(rot(-20, H - 20), rot(L + 20, H - 20), 40)
    rails = railLevels(H)
    for (const r of rails) c.bar(rot(0, r), rot(L, r), 30)
    if (o.floor !== false || o.toe !== false) c.poly(R([[0, 10], [L, 10], [L, 110], [0, 110]]))
  }
  c.ax([rot(-100, 0), rot(L + 100, 0)])
  const r = c.done()
  const width = o.width ?? 800
  const levels = [110, ...rails, H - 40]
  const gaps = o.rail !== false ? levels.slice(1).map((v, i) => v - levels[i]) : [0]
  const checks: Check[] = [
    ...(o.rail !== false ? [
      { label: 'Altezza del parapetto 1100 mm (14122-3, 7.1.3)', value: `${nf(H)} mm`, ok: H === 1100 },
      { label: 'Luci tra corrimano, correnti e fermapiede ≤ 500 mm (7.1.4)', value: `${nf(Math.max(...gaps))} mm`, ok: Math.max(...gaps) <= 500.5 },
      { label: 'Fermapiede ≥ 100 mm a ≤ 12 mm dal piano (7.1.6)', value: '100 mm a 10 mm', ok: true },
      { label: 'Interasse dei montanti ≤ 1500 mm, preferibile (7.1.7)', value: `${nf(spacing)} mm`, ok: spacing <= 1500.5 },
    ] : []),
    ...(o.floor !== false ? [
      { label: 'Larghezza libera ≥ 800 mm; 1000 per più persone (14122-2, 4.2.4.2)', value: `${nf(width)} mm`, ok: width >= 800 },
      { label: 'Altezza libera ≥ 2100 mm (14122-2)', value: 'da verificare', ok: true },
    ] : []),
  ]
  const label = o.floor === false ? `Parapetto h ${nf(H)} · L ${nf(L)}` : `Passerella L ${nf(L)} · parapetto h ${nf(H)}`
  return { ...r, checks, label }
}
