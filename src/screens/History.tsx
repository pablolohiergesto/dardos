import { useLiveQuery } from 'dexie-react-hooks'
import { label } from '../core/darts'
import { describeConfig, type Match, type MatchState, replay, score } from '../core/match'
import { headToHead, matchStats, playerTotals } from '../core/stats'
import { db } from '../db'
import { fmtAvg, StatsTable } from '../StatsTable'

type Names = Map<string, string>
const day = (t: number) =>
  new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export function History({ a, b }: { a?: string; b?: string }) {
  const data = useLiveQuery(async () => ({
    matches: await db.matches.toArray(),
    names: new Map((await db.players.toArray()).map((p) => [p.id, p.name])) as Names,
  }))
  if (!data) return null
  if (a && b) return <Pair {...data} a={a} b={b} />
  return <Overview {...data} />
}

function Overview({ matches, names }: { matches: Match[]; names: Names }) {
  const done = matches.filter((m) => m.finishedAt).sort((x, y) => y.finishedAt! - x.finishedAt!)
  if (!done.length) {
    return (
      <main className="page">
        <h1>Historial</h1>
        <p>Aquí verás cómo vais unos contra otros en cuanto terminéis el primer partido.</p>
        <a className="primary" href="#/">Jugar</a>
      </main>
    )
  }
  const pairs = new Map<string, [string, string]>()
  for (const m of done) {
    const ids = [...m.players].sort() as [string, string]
    pairs.set(ids.join('/'), ids)
  }
  const ranking = [...playerTotals(done)].sort(
    ([, x], [, y]) => y.wins / y.matches - x.wins / x.matches || y.matches - x.matches,
  )
  return (
    <main className="page">
      <h1>Historial</h1>
      <h2>Entre vosotros</h2>
      <ul className="pairs">
        {[...pairs.values()].map(([a, b]) => {
          const h = headToHead(done, a, b)
          return (
            <li key={a + b}>
              <a href={`#/historial/${a}/${b}`}>
                <span className={h.a.wins > h.b.wins ? 'best' : ''}>{names.get(a)}</span>
                <b>{h.a.wins}–{h.b.wins}</b>
                <span className={h.b.wins > h.a.wins ? 'best' : ''}>{names.get(b)}</span>
              </a>
            </li>
          )
        })}
      </ul>
      <h2>Clasificación</h2>
      <table className="ranking">
        <thead>
          <tr>
            <th scope="col">Jugador</th>
            <th scope="col">Ganados</th>
            <th scope="col">%</th>
            <th scope="col">Media</th>
            <th scope="col">180</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map(([id, st]) => (
            <tr key={id}>
              <th scope="row">{names.get(id)}</th>
              <td>{st.wins} de {st.matches}</td>
              <td>{Math.round((st.wins * 100) / st.matches)}</td>
              <td>{fmtAvg(st)}</td>
              <td>{st.s180}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Últimos partidos</h2>
      <MatchList items={done.slice(0, 20).map((match) => ({ match, state: replay(match), aIs: 0 }))} names={names} />
    </main>
  )
}

function Pair({ matches, names, a, b }: { matches: Match[]; names: Names; a: string; b: string }) {
  const h = headToHead(matches, a, b)
  const [na, nb] = [names.get(a) ?? '?', names.get(b) ?? '?']
  const recent = h.matches.slice(0, 12).reverse()
  return (
    <main className="page">
      <p><a href="#/historial">Todo el historial</a></p>
      <h1 className="duel">
        <span className="side0"><small>{na}</small> {h.a.wins}</span>
        <span className="side1"><small>{nb}</small> {h.b.wins}</span>
      </h1>
      {h.streak ? (
        <>
          <p className="streak">
            {h.streak.n > 1
              ? `${h.streak.who === 'a' ? na : nb} lleva ${h.streak.n} victorias seguidas.`
              : `El último lo ganó ${h.streak.who === 'a' ? na : nb}.`}
          </p>
          <ol className="form" aria-label="Últimos partidos, del más antiguo al más reciente">
            {recent.map(({ match, state, aIs }) => {
              const w = state.winner === aIs ? 0 : 1
              return <li key={match.id} className={`side${w}`}>{(w === 0 ? na : nb).slice(0, 3)}</li>
            })}
          </ol>
          <StatsTable a={h.a} b={h.b} names={[na, nb]} several />
          <h2>Partidos</h2>
          <MatchList items={h.matches} names={names} />
        </>
      ) : (
        <p>Todavía no habéis terminado ningún partido.</p>
      )}
    </main>
  )
}

function MatchList({ items, names }: { items: { match: Match; state: MatchState; aIs: 0 | 1 }[]; names: Names }) {
  const remove = (m: Match) => {
    if (confirm('¿Borrar este partido del historial? No se puede deshacer.')) void db.matches.delete(m.id)
  }
  return (
    <ul className="matches">
      {items.map(({ match, state, aIs }) => {
        const order: [0 | 1, 0 | 1] = aIs === 0 ? [0, 1] : [1, 0]
        const n = order.map((i) => names.get(match.players[i]) ?? '?') as [string, string]
        const sc = score(match, state)
        const st = matchStats(state)
        return (
          <li key={match.id}>
            <details>
              <summary>
                <span className="duo">
                  <span className={state.winner === order[0] ? 'best' : ''}>{n[0]}</span>
                  <b>{sc[order[0]]}–{sc[order[1]]}</b>
                  <span className={state.winner === order[1] ? 'best' : ''}>{n[1]}</span>
                </span>
                <time>{day(match.finishedAt!)}</time>
              </summary>
              <p className="hint">{describeConfig(match.config)}</p>
              <StatsTable a={st[order[0]]} b={st[order[1]]} names={n} />
              <ol className="legs">
                {state.history.map((leg, i) => {
                  const last = leg.visits[leg.visits.length - 1]
                  const thrown = leg.visits
                    .filter((v) => v.player === leg.winner)
                    .reduce((k, v) => k + v.darts.length, 0)
                  return (
                    <li key={i}>
                      {match.config.setsToWin > 1 && `Set ${leg.set + 1}: `}
                      <strong>{names.get(match.players[leg.winner!])}</strong> con {thrown} dardos, cierra {last.before}{' '}
                      ({last.darts.map(label).join(' ')})
                    </li>
                  )
                })}
              </ol>
              <button type="button" className="danger" onClick={() => remove(match)}>Borrar partido</button>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
