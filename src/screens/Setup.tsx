import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { Board } from '../Board'
import { describeConfig, type Match, type MatchConfig, replay, score, STARTS } from '../core/match'
import { addPlayer, db } from '../db'

const SAVED = 'dardos:config'
function savedConfig(): MatchConfig {
  try {
    const c = JSON.parse(localStorage.getItem(SAVED) ?? '')
    if (c.legsToWin >= 1 && c.setsToWin >= 1 && STARTS.includes(c.start)) return { start: c.start, legsToWin: c.legsToWin, setsToWin: c.setsToWin }
  } catch {
    // primera vez
  }
  return { start: 501, legsToWin: 2, setsToWin: 1 }
}

function Stepper(p: { label: string; value: number; min: number; max: number; show?: string; onChange: (n: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={p.label}>
      <span>{p.label}</span>
      <button type="button" aria-label="Menos" disabled={p.value <= p.min} onClick={() => p.onChange(p.value - 1)}>
        −
      </button>
      <output>{p.show ?? p.value}</output>
      <button type="button" aria-label="Más" disabled={p.value >= p.max} onClick={() => p.onChange(p.value + 1)}>
        +
      </button>
    </div>
  )
}

export function Setup() {
  const players = useLiveQuery(() => db.players.filter((p) => !p.archived).sortBy('createdAt'))
  const names = useLiveQuery(async () => new Map((await db.players.toArray()).map((p) => [p.id, p.name])))
  const pending = useLiveQuery(() => db.matches.filter((m) => !m.finishedAt).reverse().sortBy('createdAt'))
  const [picked, setPicked] = useState<string[]>([])
  const [first, setFirst] = useState<0 | 1>(0)
  const [config, setConfig] = useState(savedConfig)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  if (!players || !names || !pending) return null

  const toggle = (id: string) => {
    setFirst(0)
    setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids.slice(-1), id]))
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    setAdding(true) // por si vienen más, el formulario se queda abierto
    try {
      const p = await addPlayer(name)
      setName('')
      setError('')
      if (picked.length < 2) setPicked((ids) => [...ids, p.id])
    } catch (err) {
      setError((err as Error).message)
    }
  }
  const play = async () => {
    const m: Match = {
      id: crypto.randomUUID(),
      players: [picked[0], picked[1]],
      config,
      first,
      visits: [],
      createdAt: Date.now(),
    }
    localStorage.setItem(SAVED, JSON.stringify(config))
    await db.matches.add(m)
    location.hash = `#/partido/${m.id}`
  }
  const ready = picked.length === 2
  const last = pending[0]

  return (
    <main className="setup">
      <div className="setup-form">
        {last && (
          <a className="resume" href={`#/partido/${last.id}`}>
            <strong>Seguir el partido a medias</strong>
            <span>
              {names.get(last.players[0])} {score(last, replay(last)).join('–')} {names.get(last.players[1])}
            </span>
          </a>
        )}
        <div className="group players">
        <h1>¿Quién juega?</h1>
        <div className="chips">
          {players.map((p) => {
            const i = picked.indexOf(p.id)
            return (
              <button
                key={p.id}
                type="button"
                className={i < 0 ? 'chip' : `chip side${i}`}
                aria-pressed={i >= 0}
                onClick={() => toggle(p.id)}
              >
                {p.name}
              </button>
            )
          })}
          {players.length >= 2 && !adding && (
            <button type="button" className="chip more" onClick={() => setAdding(true)}>+ Jugador</button>
          )}
        </div>
        {(players.length < 2 || adding) && (
        <form className="add" onSubmit={add}>
          <input
            id="new-player"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre"
            aria-label="Nombre del jugador nuevo"
            maxLength={20}
            autoComplete="off"
          />
          <button type="submit">Añadir jugador</button>
        </form>
        )}
        {error && <p className="error">{error}</p>}
        </div>

        <div className="group format">
        <h2><span className="pre">Formato: </span>{describeConfig(config)}</h2>
        <div className="chips" role="group" aria-label="Puntos de salida">
          {STARTS.map((start) => (
            <button
              key={start}
              type="button"
              className={config.start === start ? 'chip start picked' : 'chip start'}
              aria-pressed={config.start === start}
              onClick={() => setConfig({ ...config, start })}
            >
              {start}
            </button>
          ))}
        </div>
        <div className="steppers">
          <Stepper
            label="Legs"
            value={config.legsToWin}
            min={1}
            max={18}
            onChange={(legsToWin) => setConfig({ ...config, legsToWin })}
          />
          <Stepper
            label="Sets"
            value={config.setsToWin}
            show={config.setsToWin === 1 ? 'No' : undefined}
            min={1}
            max={7}
            onChange={(setsToWin) => {
              // Al poner o quitar sets, los legs habituales de cada formato.
              const legsToWin = config.setsToWin === 1 ? 3 : setsToWin === 1 ? 2 : config.legsToWin
              setConfig({ ...config, setsToWin, legsToWin })
            }}
          />
        </div>

        </div>

        {ready && (
          <div className="group first">
            <h2>¿Quién empieza? <span className="why">Un dardo cada uno: el más cerca del bull</span></h2>
            <div className="chips">
              {picked.map((id, i) => (
                <button
                  key={id}
                  type="button"
                  className={first === i ? `chip side${i}` : 'chip'}
                  aria-pressed={first === i}
                  onClick={() => setFirst(i as 0 | 1)}
                >
                  {names.get(id)}
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" className="primary" disabled={!ready} onClick={play}>
          {ready ? 'Empezar' : players.length < 2 ? 'Añade dos jugadores para empezar' : 'Elige dos jugadores'}
        </button>
      </div>
      <Board />
    </main>
  )
}
