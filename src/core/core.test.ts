import { describe, expect, it } from 'vitest'
import { checkout } from './checkout'
import { applyVisit, completeVisit, type Dart, label, total } from './darts'
import { type Match, replay } from './match'
import { average, doublePct, headToHead, matchStats } from './stats'
import { parseAlternatives, parseVoice } from './voiceParse'

const d = (s: string): Dart => {
  if (s === 'Bull') return { seg: 25, mult: 2 }
  if (s === 'Fallo') return { seg: 0, mult: 1 }
  const m = /^([DT]?)(\d+)$/.exec(s)!
  return { seg: Number(m[2]), mult: m[1] === 'T' ? 3 : m[1] === 'D' ? 2 : 1 }
}
const v = (s: string) => s.split(' ').map(d)
const show = (ds: Dart[] | null | undefined) => ds?.map(label).join(' ') ?? null

describe('turno', () => {
  it('resta los tres dardos', () => {
    expect(applyVisit(501, v('12 13 D12'))).toMatchObject({ scored: 49, after: 452, bust: false })
  })
  it('cierra en doble y en bull, y corta los dardos que sobran', () => {
    expect(applyVisit(40, v('D20 5 5'))).toMatchObject({ win: true, after: 0, darts: v('D20') })
    expect(applyVisit(170, v('T20 T20 Bull'))).toMatchObject({ win: true, scored: 170 })
  })
  it('se pasa: por debajo de 0, en 1, o a 0 sin doble', () => {
    for (const [left, t] of [[20, '19'], [10, '20'], [20, '20'], [60, 'T20'], [32, '16 15']] as const) {
      expect(applyVisit(left, v(t))).toMatchObject({ bust: true, scored: 0, after: left, win: false })
    }
  })
  it('cuenta los dardos a doble', () => {
    expect(applyVisit(40, v('20 10 D5')).atDouble).toBe(3)
    expect(applyVisit(50, v('18 D16')).atDouble).toBe(1)
    expect(applyVisit(100, v('T20 Fallo D20')).atDouble).toBe(2)
    expect(applyVisit(110, v('T20 Bull')).atDouble).toBe(1)
  })
  it('rellena con fallos solo si el turno sigue abierto', () => {
    expect(show(completeVisit(501, v('T20')))).toBe('T20 Fallo Fallo')
    expect(show(completeVisit(40, v('D20')))).toBe('D20')
    expect(show(completeVisit(4, v('20')))).toBe('20')
  })
})

// 501 en 9 dardos: 180, 180, 141
const NINE = [v('T20 T20 T20'), v('T20 T20 T20'), v('T20 T19 D12')]
const ZERO = v('Fallo Fallo Fallo')
/** Turnos de un leg que gana en 9 dardos el jugador `w`, empezando `s`. */
const leg = (w: 0 | 1, s: 0 | 1) =>
  NINE.flatMap((n, i) => (w === s ? (i < 2 ? [n, ZERO] : [n]) : [ZERO, n]))
const game = (p: Partial<Match>): Match => ({
  id: 'x', players: ['a', 'b'], config: { start: 501, legsToWin: 2, setsToWin: 1 },
  first: 0, visits: [], createdAt: 0, ...p,
})

describe('partido', () => {
  it('alterna quién empieza cada leg y termina al llegar a los legs', () => {
    const s1 = replay(game({ visits: leg(0, 0) }))
    expect(s1).toMatchObject({ legs: [1, 0], thrower: 1, legStarter: 1, left: [501, 501] })
    const s2 = replay(game({ visits: [...leg(0, 0), ...leg(1, 1), ...leg(0, 0)] }))
    expect(s2).toMatchObject({ winner: 0, totalLegs: [2, 1] })
  })
  it('lleva sets, reinicia legs y alterna quién empieza el set', () => {
    const config = { start: 501, legsToWin: 2, setsToWin: 2 }
    const set1 = [...leg(0, 0), ...leg(1, 1), ...leg(0, 0)]
    const s = replay(game({ config, visits: set1 }))
    // El tercer leg lo empezó 0 y el set 1 también: el set 2 lo empieza 1.
    expect(s).toMatchObject({ sets: [1, 0], legs: [0, 0], thrower: 1 })
    expect(s.winner).toBeUndefined()
    const end = replay(game({ config, visits: [...set1, ...leg(0, 1), ...leg(0, 0)] }))
    expect(end).toMatchObject({ winner: 0, sets: [2, 0], totalLegs: [4, 1] })
  })
  it('se puede salir de 301, y ese leg no cuenta como el más corto a 501', () => {
    const config = { start: 301, legsToWin: 1, setsToWin: 1 }
    const m = game({ config, visits: [v('T20 T20 T20'), ZERO, v('T20 T11 D14')], finishedAt: 1 })
    const s = replay(m)
    expect(s).toMatchObject({ winner: 0, start: 301 })
    expect(matchStats(s)[0].bestLeg).toBe(6)
    expect(headToHead([m], 'a', 'b').a).toMatchObject({ wins: 1, bestLeg: 0, bestCheckout: 121 })
  })
  it('al pasarse cambia el turno sin restar', () => {
    const s = replay(game({ visits: [NINE[0], ZERO, NINE[0], ZERO, v('T20 T20 T20')] }))
    expect(s).toMatchObject({ left: [141, 501], thrower: 1 })
  })
})

describe('estadísticas', () => {
  it('medias, 180 y cierre', () => {
    const s = replay(game({ config: { start: 501, legsToWin: 1, setsToWin: 1 }, visits: leg(0, 0) }))
    const [a, b] = matchStats(s)
    expect(average(a)).toBe(167)
    expect(a).toMatchObject({ s180: 2, s140: 1, bestCheckout: 141, bestLeg: 9, legs: 1, wins: 1 })
    expect(doublePct(a)).toBe(100)
    expect(average(b)).toBe(0)
  })
  it('entre dos: da igual el orden en el que jugaran', () => {
    const config = { start: 501, legsToWin: 1, setsToWin: 1 }
    const all = [
      game({ id: '1', config, visits: leg(0, 0), finishedAt: 1 }), // gana a
      game({ id: '2', config, visits: leg(0, 0), finishedAt: 2, players: ['b', 'a'] }), // gana b
      game({ id: '3', config, visits: leg(1, 0), finishedAt: 3 }), // gana b
      game({ id: '4', config, visits: leg(0, 0), finishedAt: 4, players: ['a', 'c'] }), // otro rival
      game({ id: '5', config, visits: [] }), // sin terminar
    ]
    const h = headToHead(all, 'a', 'b')
    expect([h.a.wins, h.b.wins, h.matches.length]).toEqual([1, 2, 3])
    expect(h.streak).toEqual({ who: 'b', n: 2 })
  })
})

describe('cierres', () => {
  it('los de siempre', () => {
    expect(show(checkout(170, 3))).toBe('T20 T20 Bull')
    expect(show(checkout(167, 3))).toBe('T20 T19 Bull')
    expect(show(checkout(161, 3))).toBe('T20 T17 Bull')
    expect(show(checkout(160, 3))).toBe('T20 T20 D20')
    expect(show(checkout(100, 3))).toBe('T20 D20')
    expect(show(checkout(40, 3))).toBe('D20')
    expect(show(checkout(50, 1))).toBe('Bull')
    expect(show(checkout(2, 1))).toBe('D1')
  })
  it('no hay cierre para los imposibles', () => {
    for (const n of [171, 169, 168, 166, 165, 163, 162, 159, 1, 0]) expect(checkout(n, 3)).toBeNull()
    expect(checkout(41, 1)).toBeNull()
  })
  it('todo lo que sugiere cierra de verdad', () => {
    for (let n = 2; n <= 170; n++) {
      for (const hand of [1, 2, 3]) {
        const c = checkout(n, hand)
        if (!c) continue
        expect(total(c)).toBe(n)
        expect(applyVisit(n, c).win).toBe(true)
        expect(c.length).toBeLessThanOrEqual(hand)
      }
    }
    expect(Array.from({ length: 169 }, (_, i) => checkout(i + 2, 3)).filter((c) => !c).length).toBe(7)
  })
})

describe('voz', () => {
  const cases: [string, string | null][] = [
    ['12 13 doble 12', '12 13 D12'],
    ['doce, trece, doble doce.', '12 13 D12'],
    ['1213 doble 12', '12 13 D12'],
    ['1213', '12 13'],
    ['12:13 doble 12', '12 13 D12'],
    ['triple 20 triple 20 triple 20', 'T20 T20 T20'],
    ['Triple veinte, 20, 5', 'T20 20 5'],
    ['triple 2020 5', 'T20 20 5'],
    ['202020', '20 20 20'],
    ['20 21', '20 20 1'],
    ['veinte uno cinco', '20 1 5'],
    ['1.220', '12 20'],
    ['5.120', '5 1 20'],
    ['T20 D16', 'T20 D16'],
    ['fallo fallo doble 8', 'Fallo Fallo D8'],
    ['falló 0 uno', 'Fallo Fallo 1'],
    ['bull', 'Bull'],
    ['25 bull doble 25', '25 Bull Bull'],
    ['medio bull 50', '25 Bull'],
    ['diecisiete y dieciséis', '17 16'],
    ['ciento ochenta', 'T20 T20 T20'],
    ['triple de 19', 'T19'],
    ['triple 25', 'T2 5'], // así escribe «triple dos, cinco»
    ['triple veinticinco', null],
    ['60', null],
    ['1 2 3 4', null],
    ['hola', null],
    ['', null],
  ]
  it.each(cases)('%s → %s', (text, want) => {
    expect(show(parseVoice(text)?.darts)).toBe(want)
  })
  it('avisa de lo que no entiende', () => {
    expect(parseVoice('20 patata 5')).toMatchObject({ unknown: ['patata'] })
    expect(parseVoice('20 5 doble')).toMatchObject({ unknown: ['doble'] })
    expect(parseVoice('12 13 doble 12')!.unknown).toEqual([])
  })
  it('prefiere la alternativa completa', () => {
    const p = parseAlternatives(['12 trece de doble', '12 13 doble 12'])
    expect(show(p?.darts)).toBe('12 13 D12')
  })
  it('respeta los dardos que faltan', () => {
    expect(show(parseVoice('5', 1)?.darts)).toBe('5')
    expect(parseVoice('5 5', 1)).toBeNull()
  })
})
