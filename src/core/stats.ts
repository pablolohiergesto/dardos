import { type Match, type MatchState, replay } from './match'

export interface Stats {
  matches: number
  wins: number
  legs: number
  darts: number
  points: number
  first9Darts: number
  first9Points: number
  s180: number
  s140: number
  s100: number
  highVisit: number
  atDouble: number
  doublesHit: number
  /** Mejor cierre (puntos) y leg más corto (dardos); 0 si no hay. */
  bestCheckout: number
  bestLeg: number
}

export const emptyStats = (): Stats => ({
  matches: 0,
  wins: 0,
  legs: 0,
  darts: 0,
  points: 0,
  first9Darts: 0,
  first9Points: 0,
  s180: 0,
  s140: 0,
  s100: 0,
  highVisit: 0,
  atDouble: 0,
  doublesHit: 0,
  bestCheckout: 0,
  bestLeg: 0,
})

/**
 * Suma a `st` lo que hizo el jugador `p` en un partido. Al juntar varios, el leg
 * más corto solo mira los de 501: uno de 301 ganaría siempre.
 */
export function addMatch(st: Stats, s: MatchState, p: 0 | 1, several = true): Stats {
  st.matches++
  if (s.winner === p) st.wins++
  for (const leg of s.history) {
    const mine = leg.visits.filter((v) => v.player === p)
    let legDarts = 0
    mine.forEach((v, i) => {
      legDarts += v.darts.length
      st.points += v.scored
      st.atDouble += v.atDouble
      st.highVisit = Math.max(st.highVisit, v.scored)
      if (v.scored === 180) st.s180++
      else if (v.scored >= 140) st.s140++
      else if (v.scored >= 100) st.s100++
      if (i < 3) {
        st.first9Darts += v.darts.length
        st.first9Points += v.scored
      }
      if (v.win) st.bestCheckout = Math.max(st.bestCheckout, v.before)
    })
    st.darts += legDarts
    if (leg.winner === p) {
      st.legs++
      st.doublesHit++
      if (!several || s.start === 501) st.bestLeg = st.bestLeg ? Math.min(st.bestLeg, legDarts) : legDarts
    }
  }
  return st
}

export const average = (st: Stats) => (st.darts ? (st.points * 3) / st.darts : 0)
export const first9 = (st: Stats) => (st.first9Darts ? (st.first9Points * 3) / st.first9Darts : 0)
export const doublePct = (st: Stats) => (st.atDouble ? (st.doublesHit * 100) / st.atDouble : 0)

export const matchStats = (s: MatchState): [Stats, Stats] => [
  addMatch(emptyStats(), s, 0, false),
  addMatch(emptyStats(), s, 1, false),
]

export interface HeadToHead {
  a: Stats
  b: Stats
  /** Partidos terminados, del más reciente al más antiguo. */
  matches: { match: Match; state: MatchState; aIs: 0 | 1 }[]
  /** Victorias seguidas de quien ganó el último. */
  streak: { who: 'a' | 'b'; n: number } | null
}

export function headToHead(all: Match[], a: string, b: string): HeadToHead {
  const h: HeadToHead = { a: emptyStats(), b: emptyStats(), matches: [], streak: null }
  const mine = all
    .filter((m) => m.finishedAt && m.players.includes(a) && m.players.includes(b))
    .sort((x, y) => y.finishedAt! - x.finishedAt!)
  for (const match of mine) {
    const state = replay(match)
    const aIs = match.players[0] === a ? 0 : 1
    addMatch(h.a, state, aIs)
    addMatch(h.b, state, aIs === 0 ? 1 : 0)
    h.matches.push({ match, state, aIs })
  }
  for (const m of h.matches) {
    const who = m.state.winner === m.aIs ? 'a' : 'b'
    if (!h.streak) h.streak = { who, n: 1 }
    else if (h.streak.who === who) h.streak.n++
    else break
  }
  return h
}

export function playerTotals(all: Match[]): Map<string, Stats> {
  const out = new Map<string, Stats>()
  for (const m of all) {
    if (!m.finishedAt) continue
    const s = replay(m)
    m.players.forEach((id, i) => {
      if (!out.has(id)) out.set(id, emptyStats())
      addMatch(out.get(id)!, s, i as 0 | 1)
    })
  }
  return out
}
