import { applyVisit, type Dart, type VisitResult } from './darts'

export interface Player {
  id: string
  name: string
  createdAt: number
  archived?: boolean
}

export const STARTS = [301, 401, 501, 601, 701]

export interface MatchConfig {
  /** Puntos de salida de cada leg, uno de STARTS. */
  start: number
  /** Legs para ganar un set (o el partido, si setsToWin es 1). */
  legsToWin: number
  /** 1 = partido sin sets. */
  setsToWin: number
}

/**
 * Solo se guardan los turnos, dardo a dardo. Marcador, medias y demás se
 * recalculan con replay(), así deshacer es quitar el último turno.
 */
export interface Match {
  id: string
  players: [string, string]
  config: MatchConfig
  /** Quién empieza el primer leg (0 o 1). */
  first: 0 | 1
  visits: Dart[][]
  createdAt: number
  finishedAt?: number
  winner?: 0 | 1
}

export interface VisitLog extends VisitResult {
  player: 0 | 1
  before: number
  leg: number
}

export interface LegLog {
  set: number
  starter: 0 | 1
  winner?: 0 | 1
  visits: VisitLog[]
}

export interface MatchState {
  start: number
  left: [number, number]
  /** Legs en el set actual. */
  legs: [number, number]
  sets: [number, number]
  totalLegs: [number, number]
  thrower: 0 | 1
  legStarter: 0 | 1
  history: LegLog[]
  winner?: 0 | 1
}

const other = (p: 0 | 1): 0 | 1 => (p === 0 ? 1 : 0)

export function replay(m: Pick<Match, 'config' | 'first' | 'visits'>): MatchState {
  const { start, legsToWin, setsToWin } = m.config
  let setStarter = m.first
  const s: MatchState = {
    start,
    left: [start, start],
    legs: [0, 0],
    sets: [0, 0],
    totalLegs: [0, 0],
    thrower: m.first,
    legStarter: m.first,
    history: [{ set: 0, starter: m.first, visits: [] }],
  }
  for (const darts of m.visits) {
    if (s.winner !== undefined) break
    const p = s.thrower
    const leg = s.history[s.history.length - 1]
    const before = s.left[p]
    const r = applyVisit(before, darts)
    leg.visits.push({ ...r, player: p, before, leg: s.history.length - 1 })
    s.left[p] = r.after
    if (!r.win) {
      s.thrower = other(p)
      continue
    }
    leg.winner = p
    s.legs[p]++
    s.totalLegs[p]++
    let set = leg.set
    if (s.legs[p] === legsToWin) {
      s.sets[p]++
      if (s.sets[p] === setsToWin) {
        s.winner = p
        break
      }
      // El saque del set también se alterna.
      s.legs = [0, 0]
      set++
      setStarter = other(setStarter)
      s.legStarter = setStarter
    } else {
      s.legStarter = other(s.legStarter)
    }
    s.left = [start, start]
    s.thrower = s.legStarter
    s.history.push({ set, starter: s.legStarter, visits: [] })
  }
  return s
}

/** Resultado que se enseña: sets si los hay, si no legs. */
export const score = (m: Match, s: MatchState): [number, number] =>
  m.config.setsToWin > 1 ? s.sets : s.totalLegs

export function describeConfig(c: MatchConfig): string {
  const game = `${c.start} a doble, `
  const legs = c.legsToWin === 1 ? '1 leg' : `primero a ${c.legsToWin} legs`
  return game + (c.setsToWin > 1 ? `primero a ${c.setsToWin} sets, cada set ${legs}` : legs)
}
