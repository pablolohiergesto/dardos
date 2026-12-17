/** Un dardo. seg 0 = fallo, 25 = bull (mult 1 = 25 puntos, mult 2 = 50 puntos). */
export interface Dart {
  seg: number
  mult: 1 | 2 | 3
}

export const MISS: Dart = { seg: 0, mult: 1 }
export const BULL: Dart = { seg: 25, mult: 2 }

export const value = (d: Dart) => d.seg * d.mult
export const total = (ds: Dart[]) => ds.reduce((n, d) => n + value(d), 0)

export function isValid(d: Dart): boolean {
  if (d.seg === 0) return d.mult === 1
  if (d.seg === 25) return d.mult <= 2
  return Number.isInteger(d.seg) && d.seg >= 1 && d.seg <= 20 && d.mult >= 1 && d.mult <= 3
}

export function label(d: Dart): string {
  if (d.seg === 0) return 'Fallo'
  if (d.seg === 25) return d.mult === 2 ? 'Bull' : '25'
  return ['', 'D', 'T'][d.mult - 1] + d.seg
}

export interface VisitResult {
  /** Dardos que cuentan: se corta en el que cierra el leg o se pasa. */
  darts: Dart[]
  scored: number
  after: number
  bust: boolean
  win: boolean
  /** Dardos tirados a un doble de cierre. */
  atDouble: number
}

/** Aplica un turno a lo que queda. Se cierra en doble; pasarse devuelve la puntuación inicial. */
export function applyVisit(before: number, thrown: Dart[]): VisitResult {
  let left = before
  let atDouble = 0
  for (let i = 0; i < Math.min(thrown.length, 3); i++) {
    const d = thrown[i]
    // Con 50 muchos preparan el cierre en vez de ir al bull: solo cuenta si fue
    // el último dardo del turno o si dio en la zona del bull.
    if ((left <= 40 && left % 2 === 0) || (left === 50 && (i === 2 || d.seg === 25))) atDouble++
    left -= value(d)
    const darts = thrown.slice(0, i + 1)
    if (left === 0 && d.mult === 2) {
      return { darts, scored: before, after: 0, bust: false, win: true, atDouble }
    }
    if (left < 2) return { darts, scored: 0, after: before, bust: true, win: false, atDouble }
  }
  return {
    darts: thrown.slice(0, 3),
    scored: before - left,
    after: left,
    bust: false,
    win: false,
    atDouble,
  }
}

/** Completa con fallos un turno a medias, salvo que ya haya terminado. */
export function completeVisit(before: number, thrown: Dart[]): Dart[] {
  const r = applyVisit(before, thrown)
  const darts = [...r.darts]
  if (!r.win && !r.bust) while (darts.length < 3) darts.push(MISS)
  return darts
}
