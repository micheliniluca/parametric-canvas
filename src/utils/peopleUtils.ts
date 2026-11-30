import type { PersonId, PersonObject, Point } from '../types'
import { buildFigure } from './peopleFigures'

/**
 * Sagome di persone in scala: operai, pubblico, tifosi, frontali e di profilo.
 * Le figure sono disegnate in peopleFigures (scheletro in posa naturale vestito con abiti a curve morbide)
 * per una statura di 1800 mm; qui il catalogo, la scala alla statura scelta e lo specchio.
 * Coordinate locali in mm con l'origine a terra, al centro dei piedi; y verso il basso come sulla tela.
 */

export const REF_STATURE = 1800

export type PersonDef = { id: PersonId; label: string; group: 'Operai' | 'Pubblico' | 'Tifosi'; view: 'front' | 'side'; stature?: number }

export const PEOPLE: PersonDef[] = [
  { id: 'workerStand', label: 'Operaio con casco', group: 'Operai', view: 'front' },
  { id: 'workerShovel', label: 'Operaio con pala', group: 'Operai', view: 'front' },
  { id: 'workerPoint', label: 'Operaio che indica', group: 'Operai', view: 'front' },
  { id: 'workerLoad', label: 'Operaio con sacco in spalla', group: 'Operai', view: 'front' },
  { id: 'workerKneel', label: 'Operaio in ginocchio (profilo)', group: 'Operai', view: 'side' },
  { id: 'workerWalkSide', label: 'Operaio che cammina (profilo)', group: 'Operai', view: 'side' },
  { id: 'workerLadderSide', label: 'Operaio con scala in spalla (profilo)', group: 'Operai', view: 'side' },
  { id: 'man', label: 'Uomo', group: 'Pubblico', view: 'front' },
  { id: 'woman', label: 'Donna', group: 'Pubblico', view: 'front', stature: 1650 },
  { id: 'manBag', label: 'Uomo con borsa', group: 'Pubblico', view: 'front' },
  { id: 'child', label: 'Bambino', group: 'Pubblico', view: 'front', stature: 1200 },
  { id: 'elderCane', label: 'Anziano con bastone', group: 'Pubblico', view: 'front', stature: 1700 },
  { id: 'wheelchair', label: 'Persona in carrozzina (profilo)', group: 'Pubblico', view: 'side' },
  { id: 'manWalkSide', label: 'Uomo che cammina (profilo)', group: 'Pubblico', view: 'side' },
  { id: 'womanWalkSide', label: 'Donna che cammina (profilo)', group: 'Pubblico', view: 'side', stature: 1650 },
  { id: 'stairsSide', label: 'Persona che sale le scale (profilo)', group: 'Pubblico', view: 'side' },
  { id: 'fanArms', label: 'Tifoso a braccia alzate', group: 'Tifosi', view: 'front' },
  { id: 'fanScarf', label: 'Tifoso con sciarpa tesa', group: 'Tifosi', view: 'front' },
  { id: 'fanFlag', label: 'Tifoso con bandiera', group: 'Tifosi', view: 'front' },
  { id: 'fanSeated', label: 'Tifoso seduto che applaude', group: 'Tifosi', view: 'front' },
  { id: 'fanJumpSide', label: 'Tifoso che esulta (profilo)', group: 'Tifosi', view: 'side' },
]

export const personDef = (id: PersonId) => PEOPLE.find(p => p.id === id) ?? PEOPLE[0]

const P = (x: number, y: number): Point => ({ x, y })

const cache = new Map<PersonId, Point[][]>()

/** poligoni della figura a statura 1800, y verso il basso, orientati tutti nello stesso verso */
export function personShapes(id: PersonId): Point[][] {
  let s = cache.get(id)
  if (!s) {
    s = buildFigure(id).map(pl => {
      const q = pl.map(p => P(+p.x.toFixed(1), -p.y.toFixed(1)))
      const area = q.reduce((a, p, i) => { const r = q[(i + 1) % q.length]; return a + p.x * r.y - r.x * p.y }, 0)
      return area < 0 ? q.reverse() : q
    })
    cache.set(id, s)
  }
  return s
}

/** poligoni in coordinate della tela (prima della rotazione) */
export function personPolygons(o: PersonObject): Point[][] {
  const k = o.height / REF_STATURE
  const fx = o.flipX ? -1 : 1
  return personShapes(o.person).map(pl => pl.map(p => P(o.x + fx * p.x * k, o.y + p.y * k)))
}

export function personPath(o: PersonObject): string {
  return personPolygons(o).map(pl => 'M ' + pl.map(p => `${+p.x.toFixed(2)} ${+p.y.toFixed(2)}`).join(' L ') + ' Z').join(' ')
}

export function personBounds(o: PersonObject) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const pl of personPolygons(o)) for (const p of pl) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export const personLabel = (o: PersonObject) =>
  `${personDef(o.person).label} · h ${String(+(o.height / 1000).toFixed(2)).replace('.', ',')} m`
