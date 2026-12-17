import { average, doublePct, first9, type Stats } from './core/stats'

const n1 = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const fmtAvg = (st: Stats) => (st.darts ? n1(average(st)) : '–')

const SHORTEST = 'Leg más corto'

const ROWS: { name: string; show: (s: Stats) => string; rank?: (s: Stats) => number }[] = [
  { name: 'Media por turno', show: fmtAvg, rank: average },
  { name: 'Media en los 9 primeros', show: (s) => (s.first9Darts ? n1(first9(s)) : '–'), rank: first9 },
  { name: 'Legs ganados', show: (s) => String(s.legs), rank: (s) => s.legs },
  {
    name: 'Acierto en dobles',
    show: (s) => (s.atDouble ? `${Math.round(doublePct(s))} % (${s.doublesHit} de ${s.atDouble})` : '–'),
    rank: doublePct,
  },
  { name: 'Mejor cierre', show: (s) => (s.bestCheckout ? String(s.bestCheckout) : '–'), rank: (s) => s.bestCheckout },
  {
    name: SHORTEST,
    show: (s) => (s.bestLeg ? `${s.bestLeg} dardos` : '–'),
    rank: (s) => (s.bestLeg ? 1000 - s.bestLeg : 0),
  },
  { name: 'Mejor turno', show: (s) => (s.darts ? String(s.highVisit) : '–'), rank: (s) => s.highVisit },
  { name: '180', show: (s) => String(s.s180), rank: (s) => s.s180 },
  { name: 'Turnos de 140 a 179', show: (s) => String(s.s140), rank: (s) => s.s140 },
  { name: 'Turnos de 100 a 139', show: (s) => String(s.s100), rank: (s) => s.s100 },
]

/** Comparativa de dos jugadores; en negrita, quien va mejor. */
export function StatsTable(p: { a: Stats; b: Stats; names: [string, string]; several?: boolean }) {
  const { a, b, names } = p
  return (
    <table className="stats">
      <thead>
        <tr>
          <th scope="col">{names[0]}</th>
          <td />
          <th scope="col">{names[1]}</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((r) => {
          const diff = r.rank ? r.rank(a) - r.rank(b) : 0
          return (
            <tr key={r.name}>
              <td className={diff > 0 ? 'best' : ''}>{r.show(a)}</td>
              <th scope="row">{r.name === SHORTEST && p.several ? `${SHORTEST} a 501` : r.name}</th>
              <td className={diff < 0 ? 'best' : ''}>{r.show(b)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
