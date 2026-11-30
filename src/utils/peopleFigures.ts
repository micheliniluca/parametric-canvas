import type { PersonId, Point } from '../types'

/**
 * Sagome di persone, versione disegnata: ogni figura ha uno scheletro posato a mano (spalle, gomiti, polsi,
 * anche, ginocchia, caviglie) in una postura naturale (peso su una gamba, braccia morbide), vestito con abiti
 * a curve morbide: giacca o gilet da lavoro, maglietta, cappotto, pantaloni con l'orlo, gonna, scarponi o scarpe,
 * capelli, casco o cappellino. Proporzioni di una persona di 1800 mm (circa 7,5 teste).
 * Coordinate in mm, y verso l'alto, origine a terra al centro dei piedi (personShapes le ribalta).
 */

type V = [number, number]
/** punto di una curva; il terzo valore 1 = spigolo vivo */
type K = [number, number] | [number, number, 1]

const P = (x: number, y: number): Point => ({ x, y })
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]]
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k]
const lerp = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const len = (a: V) => Math.hypot(a[0], a[1]) || 1e-6
const unit = (a: V): V => mul(a, 1 / len(a))
/** normale a sinistra */
const nrm = (u: V): V => [-u[1], u[0]]

/** curva di Hermite (tipo Catmull–Rom) per i punti; gli spigoli hanno tangente nulla */
function curve(pts: K[], closed = true, n = 7): Point[] {
  const m = pts.length
  const at = (i: number): K => (closed ? pts[((i % m) + m) % m] : pts[Math.max(0, Math.min(m - 1, i))])
  const tan = (i: number): V => {
    const p = at(i)
    if (p[2] === 1) return [0, 0]
    return mul(sub(at(i + 1) as V, at(i - 1) as V), 0.5)
  }
  const out: Point[] = []
  const last = closed ? m : m - 1
  for (let i = 0; i < last; i++) {
    const p0 = at(i), p1 = at(i + 1), m0 = tan(i), m1 = tan(i + 1)
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2
      out.push(P(h00 * p0[0] + h10 * m0[0] + h01 * p1[0] + h11 * m1[0], h00 * p0[1] + h10 * m0[1] + h01 * p1[1] + h11 * m1[1]))
    }
  }
  if (!closed) out.push(P(pts[m - 1][0], pts[m - 1][1]))
  return out
}

/** sposta e specchia una curva (f = 1 a destra, -1 a sinistra) */
const place = (pts: K[], o: V, f = 1, k = 1): K[] =>
  pts.map(p => (p[2] ? [o[0] + f * p[0] * k, o[1] + p[1] * k, 1] : [o[0] + f * p[0] * k, o[1] + p[1] * k]) as K)

/** arto (o oggetto allungato) lungo una spezzata con semilarghezze ai nodi e estremità arrotondate */
function limb(pts: V[], w: number[], caps: [boolean, boolean] = [true, true]): Point[] {
  const n = pts.length
  const tangents = pts.map((_, i) => unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])))
  const L: V[] = [], R: V[] = []
  pts.forEach((p, i) => {
    const v = nrm(tangents[i])
    L.push(add(p, mul(v, w[i])))
    R.push(add(p, mul(v, -w[i])))
  })
  const cap = (c: V, r: number, u: V, end: boolean): V[] => {
    // semicerchio dall'esterno: da sinistra a destra passando per la punta
    const a0 = Math.atan2(u[1], u[0]) + (end ? Math.PI / 2 : -Math.PI / 2)
    return Array.from({ length: 7 }, (_, i) => {
      const a = a0 - (Math.PI * (i + 1)) / 8
      return add(c, [r * Math.cos(a), r * Math.sin(a)])
    })
  }
  const side = (q: V[]) => (q.length > 2 ? curve(q as K[], false, 6).map(p => [p.x, p.y] as V) : q)
  const out: V[] = [...side(L)]
  if (caps[1]) out.push(...cap(pts[n - 1], w[n - 1], tangents[n - 1], true))
  out.push(...side(R).reverse())
  if (caps[0]) out.push(...cap(pts[0], w[0], tangents[0], false).map(p => p))
  return out.map(p => P(p[0], p[1]))
}

const ellipse = (c: V, rx: number, ry: number, rot = 0, n = 30): Point[] => {
  const cs = Math.cos(rot), sn = Math.sin(rot)
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const x = rx * Math.cos(a), y = ry * Math.sin(a)
    return P(c[0] + x * cs - y * sn, c[1] + x * sn + y * cs)
  })
}
const rod = (a: V, b: V, w: number) => limb([a, b], [w / 2, w / 2])
const poly = (pts: V[]) => pts.map(p => P(p[0], p[1]))

/* ================= TESTA ================= */

type HeadStyle = 'hardhat' | 'short' | 'long' | 'bun' | 'bald' | 'cap' | 'child'

/** testa di fronte con collo; c = centro della testa (circa all'altezza degli occhi) */
function headFront(c: V, neck: V, style: HeadStyle, k = 1, tilt = 0): Point[][] {
  const out: Point[][] = []
  const rot = (p: K): K => {
    const x = p[0] * Math.cos(tilt) - p[1] * Math.sin(tilt), y = p[0] * Math.sin(tilt) + p[1] * Math.cos(tilt)
    return (p[2] ? [x, y, 1] : [x, y]) as K
  }
  const H = (pts: K[]) => curve(place(pts.map(rot), c, 1, k))
  // collo, più largo alla base
  out.push(limb([add(c, [0, -70 * k]), neck], [50 * k, 60 * k]))
  // viso: tempie, zigomi, mandibola, mento
  out.push(H([[0, 122], [52, 108], [76, 58], [77, 8], [70, -40], [54, -82], [26, -108], [0, -114], [-26, -108], [-54, -82], [-70, -40], [-77, 8], [-76, 58], [-52, 108]]))
  // orecchie
  if (style !== 'long') {
    out.push(H([[74, 22], [90, 26], [92, -6], [84, -30], [72, -26]]))
    out.push(H([[-74, 22], [-90, 26], [-92, -6], [-84, -30], [-72, -26]]))
  }
  switch (style) {
    case 'hardhat':
      out.push(H([[-90, 34, 1], [-88, 84], [-64, 128], [-22, 146], [22, 146], [64, 128], [88, 84], [90, 34, 1]]))
      // tesa con visiera
      out.push(H([[-114, 40, 1], [-112, 24, 1], [-30, 18], [0, 10, 1], [30, 18], [112, 24, 1], [114, 40, 1]]))
      // costolatura
      out.push(H([[-14, 140], [-12, 160, 1], [12, 160, 1], [14, 140]]))
      break
    case 'cap':
      out.push(H([[-84, 40, 1], [-82, 88], [-56, 128], [0, 142], [56, 128], [82, 88], [84, 40, 1]]))
      out.push(H([[-80, 46, 1], [-60, 22], [0, 8], [60, 22], [80, 46, 1]]))
      break
    case 'short':
      out.push(H([[-80, 10, 1], [-86, 62], [-70, 110], [-34, 136], [8, 142], [48, 134], [76, 108], [86, 62], [80, 10, 1], [72, 62], [40, 98], [-20, 92], [-66, 64]]))
      break
    case 'child':
      out.push(H([[-82, 0, 1], [-88, 60], [-72, 112], [-30, 140], [16, 144], [60, 128], [84, 92], [88, 40], [82, 0, 1], [70, 70], [20, 104], [-40, 96], [-70, 60]]))
      break
    case 'bald':
      out.push(H([[-78, 0, 1], [-84, 40], [-80, 70, 1], [-72, 40], [-70, 0, 1]]))
      out.push(H([[78, 0, 1], [84, 40], [80, 70, 1], [72, 40], [70, 0, 1]]))
      break
    case 'bun':
      out.push(H([[-80, 0, 1], [-86, 60], [-66, 112], [-20, 138], [20, 138], [66, 112], [86, 60], [80, 0, 1], [70, 70], [0, 112], [-70, 70]]))
      out.push(ellipse(add(c, [0, 150 * k]), 46 * k, 36 * k))
      break
    case 'long':
      // capelli sciolti fino alle spalle, ai lati del collo
      out.push(H([[0, 142], [-54, 132], [-88, 92], [-96, 20], [-100, -70], [-112, -150], [-124, -196], [-92, -206], [-70, -170], [-62, -90], [-64, 20], [-50, 86], [0, 104], [50, 86], [64, 20], [62, -90], [70, -170], [92, -206], [124, -196], [112, -150], [100, -70], [96, 20], [88, 92], [54, 132]]))
      break
  }
  return out
}

/** testa di profilo con collo; f = verso dello sguardo (1 = destra) */
function headSide(c: V, neck: V, f: number, style: HeadStyle, k = 1): Point[][] {
  const out: Point[][] = []
  const H = (pts: K[]) => curve(place(pts, c, f, k))
  out.push(limb([add(c, [f * -6 * k, -64 * k]), neck], [50 * k, 58 * k]))
  // cranio e profilo del viso: fronte, sopracciglio, naso, labbra, mento, mandibola, nuca
  out.push(H([[-4, 128], [46, 116], [78, 78], [86, 36], [84, 18], [104, -10, 1], [88, -28], [90, -44], [86, -56], [88, -70], [80, -96], [56, -112], [20, -104], [-10, -84], [-60, -70], [-92, -30], [-102, 30], [-84, 90], [-48, 120]]))
  switch (style) {
    case 'hardhat':
      out.push(H([[-98, 40, 1], [-92, 96], [-56, 136], [-6, 152], [44, 144], [82, 108], [94, 52, 1]]))
      out.push(H([[-110, 44, 1], [-112, 28, 1], [80, 30], [140, 36, 1], [138, 50, 1], [80, 50], [-40, 52]]))
      break
    case 'cap':
      out.push(H([[-94, 40, 1], [-88, 96], [-50, 134], [10, 144], [62, 126], [84, 80, 1]]))
      out.push(H([[60, 70, 1], [150, 54], [154, 44, 1], [70, 46, 1]]))
      break
    case 'short':
    case 'child':
      out.push(H([[-104, 0, 1], [-108, 60], [-86, 112], [-40, 140], [16, 146], [62, 128], [86, 94, 1], [50, 98], [0, 104], [-60, 70], [-82, 10]]))
      break
    case 'bald':
      out.push(H([[-100, -10, 1], [-106, 40], [-94, 60, 1], [-84, 20]]))
      break
    case 'bun':
      out.push(H([[-104, -10, 1], [-108, 60], [-80, 114], [-30, 142], [26, 144], [68, 124], [88, 90, 1], [40, 100], [-40, 80], [-84, 10]]))
      out.push(ellipse(add(c, [f * -118 * k, 56 * k]), 48 * k, 42 * k))
      break
    case 'long':
      out.push(H([[-104, -10, 1], [-108, 60], [-80, 114], [-30, 142], [26, 144], [68, 124], [88, 90, 1], [40, 100], [-40, 80], [-84, 10]]))
      // coda di cavallo
      out.push(limb(place([[-98, 50], [-138, 0], [-150, -90], [-136, -170]], c, f, k) as V[], [26 * k, 30 * k, 24 * k, 12 * k]))
      break
  }
  return out
}

/* ================= MANI E PIEDI ================= */

type HandKind = 'relaxed' | 'fist' | 'point' | 'grip' | 'open'

/** mano dal polso w nella direzione d; s = lato del pollice (1 o -1, perpendicolare a d) */
function hand(w: V, d: V, kind: HandKind, s = 1, k = 1): Point[][] {
  const u = unit(d), v = mul(nrm(u), s)
  const at = (a: number, b: number): V => add(w, add(mul(u, a * k), mul(v, b * k)))
  switch (kind) {
    case 'fist':
    case 'grip':
      return [curve([at(0, -30), at(30, -44), at(80, -46), at(108, -24), at(110, 16), at(84, 44), at(40, 46), at(6, 34)] as K[]),
        limb([at(30, 34), at(62, 50)], [16 * k, 14 * k])]
    case 'point':
      return [curve([at(0, -30), at(36, -42), at(78, -40), at(96, -14), at(90, 26), at(52, 40), at(8, 32)] as K[]),
        limb([at(80, -16), at(190, -20)], [15 * k, 11 * k]),
        limb([at(34, 34), at(76, 56)], [15 * k, 12 * k])]
    case 'open':
      return [limb([at(0, 0), at(80, 0), at(170, 4)], [30 * k, 46 * k, 34 * k]),
        limb([at(40, 30), at(96, 70)], [15 * k, 12 * k])]
    default:
      // mano rilassata: palmo e dita leggermente chiuse
      return [limb([at(0, 0), at(60, 4), at(130, 8), at(160, 2)], [28 * k, 40 * k, 32 * k, 20 * k]),
        limb([at(28, 24), at(78, 36)], [14 * k, 11 * k])]
  }
}

type ShoeKind = 'boots' | 'shoes' | 'heels' | 'sneakers'

/** scarpa vista di fronte; a = caviglia, splay = punta girata verso l'esterno (-1 sinistra, 1 destra) */
function shoeFront(a: V, kind: ShoeKind, splay = 0, k = 1): Point[] {
  const x = a[0], y0 = a[1] - 85 * k
  const W = (kind === 'boots' ? 62 : kind === 'heels' ? 42 : 56) * k
  const top = (kind === 'boots' ? 160 : kind === 'heels' ? 66 : 92) * k
  const so = splay * 18 * k
  return curve([[x - W * 0.8, y0 + top], [x + W * 0.8, y0 + top], [x + W + so * 0.4, y0 + top * 0.45], [x + W + so, y0 + 14 * k], [x + W * 0.9 + so, y0, 1], [x - W * 0.9 + so, y0, 1], [x - W + so, y0 + 14 * k], [x - W + so * 0.4, y0 + top * 0.45]])
}

/** scarpa di profilo; a = caviglia, f = verso della punta, tilt = rotazione (punta su/giù, rad) */
function shoeSide(a: V, f: number, kind: ShoeKind, tilt = 0, k = 1): Point[] {
  const pts: K[] = kind === 'boots'
    ? [[-50, 70], [36, 72], [56, 30], [130, 10], [186, -6], [198, -36], [190, -84, 1], [-56, -84, 1], [-62, -40]]
    : kind === 'heels'
      ? [[-46, 40], [30, 44], [110, 0], [176, -40], [188, -72], [170, -84, 1], [60, -70], [-34, -40], [-40, -84, 1], [-56, -84, 1], [-60, -30]]
      : [[-46, 50], [38, 52], [64, 14], [150, -12], [190, -40], [196, -66], [186, -84, 1], [-56, -84, 1], [-60, -44]]
  const c = Math.cos(tilt * f), s = Math.sin(tilt * f)
  return curve(pts.map(p => {
    const x = f * p[0] * k, y = p[1] * k
    return (p[2] ? [a[0] + x * c - y * s, a[1] + x * s + y * c, 1] : [a[0] + x * c - y * s, a[1] + x * s + y * c]) as K
  }))
}

/* ================= FIGURA DI FRONTE ================= */

type Top = 'jacket' | 'vest' | 'tshirt' | 'coat' | 'shirt' | 'blouse'
type Legs = 'work' | 'jeans' | 'slacks' | 'skirt' | 'shorts'

type Front = {
  head: V; neck: V
  sh: [V, V]; el: [V, V]; wr: [V, V]
  hip: [V, V]; kn: [V, V]; an: [V, V]
  hands?: [HandKind, HandKind]
  /** direzione della mano se diversa da gomito→polso */
  handDir?: [V | null, V | null]
  feet?: [number, number]
  top: Top; legs: Legs; shoes: ShoeKind; hair: HeadStyle
  /** orlo della giacca / del cappotto (y) */
  hem?: number
  skirt?: { hem: number; flare: number }
  /** corporatura: semilarghezze di vita e fianchi, scala degli arti, scala della testa */
  waist?: number; hips?: number; k?: number; headK?: number; tilt?: number
  /** braccio sotto il busto (es. dietro la schiena): disegnato prima */
  shoulderSlope?: number
}

function frontFigure(f: Front): Point[][] {
  const out: Point[][] = []
  const k = f.k ?? 1
  const [sL, sR] = f.sh, [hL, hR] = f.hip
  const cx = (hL[0] + hR[0]) / 2
  const hipY = (hL[1] + hR[1]) / 2
  const shY = (sL[1] + sR[1]) / 2
  const waistY = hipY + (shY - hipY) * 0.36
  const waist = (f.waist ?? 150) * k, hips = (f.hips ?? 172) * k
  const wide = f.top === 'coat' || f.top === 'jacket' || f.top === 'vest'

  // gambe (sotto il busto)
  const legW: Record<Legs, number[]> = {
    work: [100, 82, 70, 66], jeans: [92, 74, 58, 52], slacks: [94, 76, 62, 58], skirt: [78, 60, 54, 38], shorts: [86, 66, 56, 38],
  }
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1
    const kn = f.kn[i], a = f.an[i]
    const h: V = [f.hip[i][0] - s * 14 * k, f.hip[i][1] + 30 * k]
    const w = legW[f.legs].map(x => x * k)
    out.push(limb([h, lerp(h, kn, 0.5), kn, lerp(kn, a, 0.35), a], [w[0] * 0.9, w[1] * 1.02, w[1] * 0.9, w[2], w[3]], [false, true]))
    out.push(shoeFront(a, f.shoes, f.feet?.[i] ?? (i === 0 ? -0.3 : 0.3), k))
  }
  // bacino / pantaloni fino al cavallo
  if (f.legs !== 'skirt') {
    out.push(curve([[cx - waist, waistY, 1], [cx - hips + 4 * k, hipY + 30 * k], [hL[0] - 62 * k, hL[1] - 60 * k], [cx, hipY - 96 * k, 1], [hR[0] + 62 * k, hR[1] - 60 * k], [cx + hips - 4 * k, hipY + 30 * k], [cx + waist, waistY, 1]]))
  }
  if (f.skirt) {
    const { hem, flare } = f.skirt
    out.push(curve([[cx - waist, waistY + 20 * k, 1], [cx - hips, hipY], [cx - hips - flare * 0.5, (hipY + hem) / 2], [cx - hips - flare, hem, 1], [cx + hips + flare, hem, 1], [cx + hips + flare * 0.5, (hipY + hem) / 2], [cx + hips, hipY], [cx + waist, waistY + 20 * k, 1]]))
  }

  // busto: collo, trapezi, spalle, ascelle, vita, fianchi, orlo
  const side = (s: number, S: V): K[] => {
    const N = f.neck
    // colletto attorno al collo, spalla che scende dolcemente, deltoide, ascella
    const top = S[1] + 16 * k
    const out: K[] = [
      [N[0] + s * 64 * k, N[1] + 26 * k],
      [N[0] + s * 82 * k, N[1] - 6 * k],
      [lerp(N, S, 0.62)[0], N[1] - 6 * k - (N[1] - 6 * k - top) * 0.62],
      [S[0] + s * 14 * k, top],
      [S[0] + s * 44 * k, S[1] - 24 * k],
      [S[0] + s * 50 * k, S[1] - 80 * k],
      [S[0] - s * 8 * k, S[1] - 170 * k],
      [cx + s * (waist + (wide ? 22 : 4) * k), waistY],
    ]
    if (f.top === 'coat' || f.top === 'jacket' || f.top === 'vest') {
      out.push([cx + s * (hips + 10 * k), hipY + 30 * k])
      out.push([cx + s * (hips + (f.top === 'coat' ? 40 : 16) * k), f.hem ?? hipY - 60 * k, 1])
    } else {
      out.push([cx + s * (hips - 6 * k), hipY + 40 * k])
      out.push([cx + s * (hips - 20 * k), hipY - 10 * k, 1])
    }
    return out
  }
  const L = side(-1, sL), R = side(1, sR)
  out.push(curve([...L, ...R.reverse()]))

  // braccia: manica e mano
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1
    const S: V = add(f.sh[i], [-s * 4 * k, -50 * k]), E = f.el[i], W = f.wr[i]
    if (f.top === 'tshirt' || f.top === 'blouse') {
      out.push(limb([S, lerp(S, E, 0.45)], [58 * k, 54 * k], [true, false]))
      out.push(limb([S, lerp(S, E, 0.5), E, lerp(E, W, 0.4), W], [48 * k, 42 * k, 36 * k, 38 * k, 29 * k]))
    } else if (f.top === 'vest') {
      // gilet sopra la camicia a maniche lunghe
      out.push(limb([S, lerp(S, E, 0.5), E, lerp(E, W, 0.45), W], [50 * k, 44 * k, 37 * k, 38 * k, 31 * k]))
    } else {
      out.push(limb([S, lerp(S, E, 0.5), E, lerp(E, W, 0.45), W], [52 * k, 46 * k, 38 * k, 40 * k, 33 * k]))
    }
    const d = f.handDir?.[i] ?? sub(W, E)
    // pollice verso il corpo per le mani lungo i fianchi
    const thumb = Math.sign(nrm(unit(d))[0] * -s) || 1
    out.push(...hand(W, d, f.hands?.[i] ?? 'relaxed', thumb, k))
  }
  out.push(...headFront(f.head, f.neck, f.hair, f.headK ?? k, f.tilt ?? 0))
  return out
}

/* ================= FIGURA DI PROFILO ================= */

type Side = {
  /** verso dello sguardo: 1 = destra */
  f: number
  head: V; neck: V; sh: V; hip: V
  /** braccio lontano e vicino: gomito, polso */
  far: { el: V; wr: V; hand?: HandKind; dir?: V }
  near: { el: V; wr: V; hand?: HandKind; dir?: V }
  /** gamba lontana e vicina: ginocchio, caviglia, inclinazione della scarpa */
  farLeg: { kn: V; an: V; tilt?: number }
  nearLeg: { kn: V; an: V; tilt?: number }
  top: Top; legs: Legs; shoes: ShoeKind; hair: HeadStyle
  hem?: number
  skirt?: { hem: number; flare: number }
  woman?: boolean
  k?: number
}

function sideFigure(f: Side): Point[][] {
  const out: Point[][] = []
  const k = f.k ?? 1, F = f.f
  const S = f.sh, H = f.hip, N = f.neck
  const legW: Record<Legs, number[]> = {
    work: [90, 72, 62, 58], jeans: [86, 66, 54, 48], slacks: [86, 68, 56, 52], skirt: [80, 56, 54, 36], shorts: [82, 62, 52, 36],
  }
  const leg = (l: Side['nearLeg']) => {
    const w = legW[f.legs].map(x => x * k)
    out.push(limb([H, lerp(H, l.kn, 0.5), l.kn, lerp(l.kn, l.an, 0.35), l.an], [w[0], w[1], w[1] * 0.88, w[2], w[3]]))
    out.push(shoeSide(l.an, F, f.shoes, l.tilt ?? 0, k))
  }
  const arm = (a: Side['near']) => {
    const Sa: V = add(S, [-F * 8 * k, -30 * k])
    if (f.top === 'tshirt' || f.top === 'blouse') {
      out.push(limb([Sa, lerp(Sa, a.el, 0.5)], [62 * k, 56 * k], [true, false]))
      out.push(limb([Sa, a.el, lerp(a.el, a.wr, 0.4), a.wr], [50 * k, 38 * k, 38 * k, 29 * k]))
    } else {
      out.push(limb([Sa, lerp(Sa, a.el, 0.5), a.el, lerp(a.el, a.wr, 0.45), a.wr], [52 * k, 45 * k, 37 * k, 38 * k, 31 * k]))
    }
    const d = a.dir ?? sub(a.wr, a.el)
    out.push(...hand(a.wr, d, a.hand ?? 'relaxed', F * (d[1] < 0 ? 1 : -1), k))
  }
  arm(f.far)
  leg(f.farLeg)
  leg(f.nearLeg)
  // busto di profilo: torace, ventre, glutei, schiena; giacca fino all'orlo
  const mid = lerp(S, H, 0.5)
  const torso: K[] = f.woman
    ? [[N[0] + F * 44 * k, N[1] - 4 * k], [S[0] + F * 78 * k, S[1] - 20 * k], [S[0] + F * 128 * k, S[1] - 150 * k], [S[0] + F * 102 * k, S[1] - 230 * k],
      [mid[0] + F * 70 * k, mid[1] - 40 * k], [H[0] + F * 92 * k, H[1] + 70 * k]]
    : [[N[0] + F * 46 * k, N[1] - 4 * k], [S[0] + F * 86 * k, S[1] - 20 * k], [S[0] + F * 108 * k, S[1] - 150 * k],
      [mid[0] + F * 96 * k, mid[1] - 30 * k], [H[0] + F * 104 * k, H[1] + 80 * k]]
  if (f.top === 'jacket' || f.top === 'coat' || f.top === 'vest') {
    const hem = f.hem ?? H[1] - 70 * k
    torso.push([H[0] + F * (f.top === 'coat' ? 130 : 112) * k, hem, 1], [H[0] - F * (f.top === 'coat' ? 150 : 128) * k, hem, 1])
  } else {
    torso.push([H[0] + F * 60 * k, H[1] - 80 * k], [H[0] - F * 30 * k, H[1] - 96 * k])
  }
  torso.push([H[0] - F * (f.woman ? 128 : 116) * k, H[1] - 20 * k], [H[0] - F * 98 * k, H[1] + 120 * k], [mid[0] - F * 96 * k, mid[1] + 40 * k],
    [S[0] - F * 108 * k, S[1] - 80 * k], [S[0] - F * 84 * k, S[1] + 10 * k], [N[0] - F * 48 * k, N[1] + 16 * k])
  out.push(curve(torso))
  if (f.skirt) {
    const { hem, flare } = f.skirt
    out.push(curve([[H[0] + F * 96 * k, H[1] + 110 * k], [H[0] + F * (110 * k + flare * 0.6), (H[1] + hem) / 2], [H[0] + F * (120 * k + flare), hem, 1],
      [H[0] - F * (130 * k + flare), hem, 1], [H[0] - F * (128 * k + flare * 0.5), (H[1] + hem) / 2], [H[0] - F * 126 * k, H[1] + 80 * k]]))
  }
  arm(f.near)
  out.push(...headSide(f.head, N, F, f.hair, k))
  return out
}

/* ================= POSE ================= */

/** uomo in piedi di fronte, peso sulla gamba sinistra (della figura a sinistra del disegno) */
const STAND: Omit<Front, 'top' | 'legs' | 'shoes' | 'hair'> = {
  head: [6, 1680], neck: [0, 1520],
  sh: [[-186, 1448], [190, 1440]], el: [[-226, 1132], [232, 1126]], wr: [[-218, 862], [246, 858]],
  hip: [[-94, 952], [96, 934]], kn: [[-92, 508], [126, 492]], an: [[-88, 88], [156, 96]],
  feet: [-0.5, 0.7],
}


export function buildFigure(id: PersonId): Point[][] {
  switch (id) {
    case 'workerStand':
      return frontFigure({ ...STAND, top: 'jacket', legs: 'work', shoes: 'boots', hair: 'hardhat', waist: 160, hips: 178 })

    case 'workerShovel': {
      const fig = frontFigure({
        ...STAND, top: 'jacket', legs: 'work', shoes: 'boots', hair: 'hardhat', waist: 160, hips: 178,
        el: [[-226, 1132], [278, 1212]], wr: [[-218, 862], [318, 1316]],
        hands: ['relaxed', 'grip'], handDir: [null, [0.2, -1]],
      })
      // pala appoggiata a terra: manico, impugnatura a D, lama
      return [
        rod([338, 1480], [368, 300], 40),
        curve([[300, 1480], [300, 1590], [338, 1620], [376, 1590], [376, 1480], [356, 1500], [356, 1580], [338, 1596], [320, 1580], [320, 1500]]),
        curve([[368, 330], [470, 300], [480, 120], [452, 40], [368, 0, 1], [284, 40], [256, 120], [266, 300]]),
        ...fig,
      ]
    }

    case 'workerPoint':
      return frontFigure({
        ...STAND, top: 'vest', legs: 'work', shoes: 'boots', hair: 'hardhat', waist: 160, hips: 178,
        head: [16, 1682], el: [[-226, 1132], [500, 1468]], wr: [[-218, 862], [770, 1486]],
        hands: ['relaxed', 'point'],
      })

    case 'workerLoad': {
      const fig = frontFigure({
        ...STAND, top: 'jacket', legs: 'work', shoes: 'boots', hair: 'hardhat', waist: 160, hips: 178,
        head: [24, 1676], tilt: -0.1,
        el: [[-372, 1360], [232, 1126]], wr: [[-280, 1640], [246, 858]],
        hands: ['grip', 'relaxed'], handDir: [[0.4, 1], null],
      })
      // sacco sulla spalla
      return [...fig, curve([[-430, 1560], [-420, 1680], [-300, 1760], [-120, 1748], [-40, 1690], [-50, 1600], [-150, 1530], [-330, 1510]])]
    }

    case 'workerKneel':
      // in ginocchio di profilo: ginocchio dietro a terra, gamba davanti a 90°, mano sul ginocchio
      return sideFigure({
        f: 1, head: [70, 1290], neck: [46, 1120], sh: [34, 1062], hip: [0, 560],
        far: { el: [120, 800], wr: [250, 640], hand: 'relaxed', dir: [0.6, -0.8] }, near: { el: [150, 820], wr: [380, 600], hand: 'relaxed', dir: [0.8, -0.6] },
        farLeg: { kn: [-40, 74], an: [-420, 96], tilt: -1.1 }, nearLeg: { kn: [440, 540], an: [430, 96], tilt: 0 },
        top: 'jacket', legs: 'work', shoes: 'boots', hair: 'hardhat', hem: 470,
      })

    case 'workerWalkSide':
      return sideFigure({
        f: 1, head: [52, 1676], neck: [22, 1526], sh: [16, 1446], hip: [0, 944],
        far: { el: [92, 1170], wr: [178, 936] }, near: { el: [-70, 1166], wr: [-120, 900] },
        farLeg: { kn: [-70, 520], an: [-200, 220], tilt: -0.85 }, nearLeg: { kn: [96, 520], an: [190, 96], tilt: 0.18 },
        top: 'jacket', legs: 'work', shoes: 'boots', hair: 'hardhat',
      })

    case 'workerLadderSide': {
      const fig = sideFigure({
        f: 1, head: [40, 1676], neck: [10, 1526], sh: [4, 1446], hip: [0, 944],
        far: { el: [96, 1166], wr: [170, 934] }, near: { el: [110, 1290], wr: [56, 1600], hand: 'grip', dir: [-0.2, 1] },
        farLeg: { kn: [-60, 520], an: [-180, 220], tilt: -0.85 }, nearLeg: { kn: [90, 520], an: [180, 96], tilt: 0.18 },
        top: 'jacket', legs: 'work', shoes: 'boots', hair: 'hardhat',
      })
      // scala a pioli appoggiata sulla spalla
      const a: V = [-1020, 1500], b: V = [1060, 1580]
      const u = unit(sub(b, a)), v = nrm(u)
      const rails = [rod(add(a, mul(v, 30)), add(b, mul(v, 30)), 34), rod(add(a, mul(v, -60)), add(b, mul(v, -60)), 34)]
      const rungs = Array.from({ length: 8 }, (_, i) => rod(add(lerp(a, b, 0.06 + i * 0.125), mul(v, -60)), add(lerp(a, b, 0.06 + i * 0.125), mul(v, 30)), 24))
      return [...fig, ...rails, ...rungs]
    }

    case 'man':
      return frontFigure({ ...STAND, top: 'shirt', legs: 'slacks', shoes: 'shoes', hair: 'short', waist: 146, hips: 168 })

    case 'woman':
      return frontFigure({
        head: [-8, 1682], neck: [-4, 1510], tilt: 0.06,
        sh: [[-170, 1446], [166, 1440]], el: [[-214, 1146], [208, 1150]], wr: [[-184, 880], [234, 900]],
        hip: [[-96, 940], [98, 958]], kn: [[-46, 500], [72, 508]], an: [[-14, 88], [86, 96]],
        feet: [-0.2, 0.5], top: 'blouse', legs: 'skirt', shoes: 'heels', hair: 'long',
        waist: 118, hips: 186, k: 0.92, headK: 0.95, skirt: { hem: 560, flare: 50 },
      })

    case 'manBag': {
      const fig = frontFigure({
        ...STAND, top: 'coat', legs: 'slacks', shoes: 'shoes', hair: 'short', waist: 160, hips: 180, hem: 640,
        el: [[-226, 1132], [254, 1120]], wr: [[-218, 862], [282, 846]], hands: ['relaxed', 'grip'], handDir: [null, [0, -1]],
      })
      // valigetta: maniglia e corpo
      return [...fig, curve([[200, 780, 1], [220, 830], [340, 830], [360, 780, 1], [346, 780], [330, 812], [230, 812], [214, 780]]),
        curve([[120, 780, 1], [440, 780, 1], [444, 470, 1], [116, 470, 1]])]
    }

    case 'child':
      // bambino: testa grande, arti corti (statura riportata a 1200 mm dall'oggetto)
      return frontFigure({
        head: [0, 1580], neck: [0, 1404],
        sh: [[-200, 1340], [202, 1334]], el: [[-250, 1000], [256, 996]], wr: [[-236, 700], [266, 700]],
        hip: [[-104, 800], [104, 790]], kn: [[-98, 440], [118, 430]], an: [[-92, 94], [130, 96]],
        top: 'tshirt', legs: 'shorts', shoes: 'sneakers', hair: 'child', waist: 160, hips: 168, k: 1.08, headK: 1.62,
      })

    case 'elderCane': {
      const fig = frontFigure({
        head: [22, 1646], neck: [12, 1482], tilt: -0.08,
        sh: [[-176, 1424], [186, 1414]], el: [[-214, 1108], [292, 1110]], wr: [[-200, 846], [330, 900]],
        hip: [[-94, 932], [96, 924]], kn: [[-104, 500], [112, 490]], an: [[-98, 88], [138, 94]],
        top: 'coat', legs: 'slacks', shoes: 'shoes', hair: 'bald', hem: 700, waist: 166, hips: 180,
        hands: ['relaxed', 'grip'], handDir: [null, [0.1, -1]], feet: [-0.6, 0.6],
      })
      // bastone con manico curvo
      return [rod([352, 890], [392, 0], 30), curve([[300, 940], [312, 990], [352, 1004], [392, 980], [396, 940], [380, 940], [370, 974], [352, 984], [322, 974], [316, 940]]), ...fig]
    }

    case 'wheelchair': {
      // di profilo: seduto, piedi sul poggiapiedi, mano sul corrimano della ruota
      const fig = sideFigure({
        f: 1, head: [-6, 1290], neck: [-30, 1126], sh: [-44, 1060], hip: [-70, 560],
        far: { el: [-20, 810], wr: [110, 690], hand: 'grip', dir: [0.4, -1] }, near: { el: [-10, 800], wr: [130, 660], hand: 'grip', dir: [0.4, -1] },
        farLeg: { kn: [230, 590], an: [250, 176], tilt: 0 }, nearLeg: { kn: [250, 580], an: [280, 170], tilt: 0 },
        top: 'jacket', legs: 'slacks', shoes: 'shoes', hair: 'short', hem: 520,
      })
      // anello fatto di archi sovrapposti (un nastro chiuso su sé stesso non si triangola nel DXF)
      const ring = (c: V, r: number, w: number): Point[][] => Array.from({ length: 6 }, (_, j) =>
        limb(Array.from({ length: 9 }, (_, i) => {
          const a = ((j + (i / 8) * 1.2) / 6) * 2 * Math.PI
          return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as V
        }), Array(9).fill(w / 2)))
      const C: V = [-60, 310]
      return [
        // schienale con maniglia di spinta, sedile, telaio, poggiapiedi, ruotina
        rod([-250, 520], [-280, 1020], 34), rod([-280, 1020], [-360, 1030], 30),
        poly([[-260, 500], [230, 500], [230, 540], [-260, 540]]),
        rod([200, 510], [300, 140], 26), rod([250, 130], [380, 130], 34),
        rod([200, 510], [210, 150], 22), ...ring([210, 70], 62, 22), ellipse([210, 70], 16, 16),
        ...fig,
        ...ring(C, 300, 30), ...ring(C, 250, 14), ellipse(C, 40, 40),
        ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return rod(C, [C[0] + 292 * Math.cos(a), C[1] + 292 * Math.sin(a)], 8) }),
      ]
    }

    case 'manWalkSide':
      return sideFigure({
        f: 1, head: [52, 1678], neck: [20, 1528], sh: [14, 1448], hip: [0, 948],
        far: { el: [84, 1172], wr: [168, 940] }, near: { el: [-64, 1168], wr: [-114, 904] },
        farLeg: { kn: [-66, 524], an: [-196, 220], tilt: -0.85 }, nearLeg: { kn: [92, 524], an: [188, 96], tilt: 0.2 },
        top: 'coat', legs: 'slacks', shoes: 'shoes', hair: 'short', hem: 700,
      })

    case 'womanWalkSide':
      return sideFigure({
        f: 1, head: [40, 1680], neck: [12, 1530], sh: [8, 1452], hip: [0, 950], woman: true, k: 0.94,
        far: { el: [70, 1180], wr: [144, 950] }, near: { el: [-56, 1176], wr: [-96, 920] },
        farLeg: { kn: [-46, 520], an: [-144, 210], tilt: -0.85 }, nearLeg: { kn: [78, 524], an: [150, 92], tilt: 0.12 },
        top: 'blouse', legs: 'skirt', shoes: 'heels', hair: 'long', skirt: { hem: 560, flare: 30 },
      })

    case 'stairsSide':
      // sale un gradino: piede avanti più alto di 170 mm, busto inclinato in avanti
      return sideFigure({
        f: 1, head: [140, 1700], neck: [100, 1548], sh: [86, 1466], hip: [0, 980],
        far: { el: [160, 1210], wr: [220, 980] }, near: { el: [-14, 1186], wr: [-30, 920] },
        farLeg: { kn: [-40, 540], an: [-150, 110], tilt: -0.4 }, nearLeg: { kn: [180, 690], an: [176, 262], tilt: 0 },
        top: 'shirt', legs: 'jeans', shoes: 'sneakers', hair: 'short',
      })

    case 'fanArms':
      return frontFigure({
        ...STAND, head: [0, 1690], tilt: 0,
        sh: [[-188, 1452], [188, 1452]], el: [[-380, 1710], [380, 1716]], wr: [[-450, 1996], [452, 2000]],
        hands: ['fist', 'fist'], top: 'tshirt', legs: 'jeans', shoes: 'sneakers', hair: 'short', feet: [-0.6, 0.6],
        hip: [[-96, 944], [96, 944]], kn: [[-120, 500], [124, 500]], an: [[-140, 88], [146, 88]],
      })

    case 'fanScarf': {
      const fig = frontFigure({
        ...STAND, head: [0, 1690],
        sh: [[-188, 1452], [188, 1452]], el: [[-376, 1690], [376, 1690]], wr: [[-380, 1990], [380, 1990]],
        hands: ['fist', 'fist'], handDir: [[0, 1], [0, 1]], top: 'tshirt', legs: 'jeans', shoes: 'sneakers', hair: 'cap',
        hip: [[-96, 944], [96, 944]], kn: [[-110, 500], [114, 500]], an: [[-124, 88], [130, 88]], feet: [-0.5, 0.5],
      })
      // sciarpa tesa sopra la testa, con le frange
      const fringe = (x: number, s: number) => Array.from({ length: 4 }, (_, i) => rod([x, 2050 - i * 26], [x + s * 70, 2040 - i * 30], 10))
      return [...fig, curve([[-420, 2030], [-200, 2010], [0, 2004], [200, 2010], [420, 2030], [420, 2100], [200, 2080], [0, 2074], [-200, 2080], [-420, 2100]]),
        ...fringe(-420, -1), ...fringe(420, 1)]
    }

    case 'fanFlag': {
      const fig = frontFigure({
        ...STAND, head: [-6, 1686],
        el: [[-226, 1132], [360, 1690]], wr: [[-218, 862], [380, 1960]],
        hands: ['relaxed', 'grip'], handDir: [null, [0.05, 1]], top: 'tshirt', legs: 'jeans', shoes: 'sneakers', hair: 'short',
      })
      // pennone e bandiera al vento
      return [rod([392, 1850], [418, 2640], 26), ...fig,
        curve([[418, 2630], [560, 2660], [720, 2600], [880, 2640], [1000, 2610], [990, 2400, 1], [880, 2420], [720, 2380], [560, 2440], [418, 2410, 1]])]
    }

    case 'fanSeated':
      // seduto, mani che applaudono davanti al petto
      return frontFigure({
        head: [0, 1270], neck: [0, 1100],
        sh: [[-188, 1044], [188, 1040]], el: [[-290, 820], [290, 816]], wr: [[-60, 930], [60, 934]],
        hip: [[-100, 560], [100, 560]], kn: [[-150, 520], [150, 520]], an: [[-160, 90], [160, 90]],
        hands: ['open', 'open'], handDir: [[0.5, 1], [-0.5, 1]], top: 'tshirt', legs: 'jeans', shoes: 'sneakers', hair: 'cap',
        feet: [-0.4, 0.4],
      })

    case 'fanJumpSide':
      // salto di esultanza: braccia in alto, ginocchia piegate dietro
      return sideFigure({
        f: 1, head: [40, 2000], neck: [16, 1840], sh: [6, 1770], hip: [-20, 1270],
        far: { el: [120, 2040], wr: [190, 2330], hand: 'fist', dir: [0.2, 1] }, near: { el: [-60, 2060], wr: [-60, 2350], hand: 'fist', dir: [0, 1] },
        farLeg: { kn: [160, 900], an: [-170, 760], tilt: -1.2 }, nearLeg: { kn: [200, 930], an: [-110, 720], tilt: -1.1 },
        top: 'tshirt', legs: 'jeans', shoes: 'sneakers', hair: 'short',
      })
  }
  return []
}

