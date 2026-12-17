import { useCallback, useEffect, useRef, useState } from 'react'
import { checkout } from '../core/checkout'
import { applyVisit, completeVisit, type Dart, label, total } from '../core/darts'
import { type Match, type MatchState, replay, score } from '../core/match'
import { matchStats } from '../core/stats'
import { parseAlternatives } from '../core/voiceParse'
import { db } from '../db'
import { MarkDialog, type Mult, Pad, Slots } from '../Marker'
import { useIsPhone } from '../screen'
import { fmtAvg, StatsTable } from '../StatsTable'
import { useVoice } from '../useVoice'

/** En el marcador los fallos se ponen como 0, que ocupa menos y es como se dicen. */
const short = (ds: Dart[]) => ds.map((d) => (d.seg === 0 ? '0' : label(d))).join('  ')

export function MatchScreen({ id }: { id: string }) {
  const [match, setMatch] = useState<Match | null | undefined>()
  const [names, setNames] = useState<[string, string]>(['', ''])
  useEffect(() => {
    void (async () => {
      const m = await db.matches.get(id)
      if (m) setNames((await db.players.bulkGet(m.players)).map((p) => p?.name ?? '?') as [string, string])
      setMatch(m ?? null)
    })()
  }, [id])

  if (match === undefined) return null
  if (match === null) {
    return (
      <main className="page">
        <h1>Ese partido no existe</h1>
        <a className="primary" href="#/">Volver</a>
      </main>
    )
  }
  return <Table match={match} names={names} setMatch={setMatch} />
}

/** Mantiene la pantalla encendida mientras se juega. */
function useWakeLock() {
  useEffect(() => {
    let lock: { release(): Promise<void> } | undefined
    let gone = false
    const ask = async () => {
      if (document.visibilityState !== 'visible') return
      const l = await navigator.wakeLock?.request('screen').catch(() => undefined)
      if (gone) void l?.release()
      else lock = l
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [])
}

interface TableProps {
  match: Match
  names: [string, string]
  setMatch: (m: Match) => void
}

function Table({ match, names, setMatch }: TableProps) {
  useWakeLock()
  const [draft, setDraft] = useState<Dart[]>([])
  const [slot, setSlot] = useState<number | null>(null)
  const [mult, setMult] = useState<Mult>(1)
  const phone = useIsPhone()
  const [opened, setOpened] = useState(false)
  /** En móvil, un turno a medias (por ejemplo, si el dictado pilla dos dardos) se ve siempre en la ventana. */
  const marking = phone && (opened || draft.length > 0)
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)
  const say = useCallback((text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 })), [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(t)
  }, [toast])

  const s = replay(match)
  const me = s.thrower
  const now = applyVisit(s.left[me], draft)
  /** El turno a medias ya está completo (solo pasa al deshacer, para corregirlo). */
  const full = draft.length === 3 || now.win || now.bust

  const save = (m: Match) => {
    setMatch(m)
    setDraft([])
    setSlot(null)
    setMult(1)
    setOpened(false)
    db.matches.put(m).catch(() => say('No se ha podido guardar el turno en este navegador.'))
  }

  const commit = (darts: Dart[]) => {
    if (s.winner !== undefined) return
    const next: Match = { ...match, visits: [...match.visits, completeVisit(s.left[me], darts)] }
    const after = replay(next)
    if (after.winner !== undefined) {
      next.winner = after.winner
      next.finishedAt = Date.now()
    } else if (after.history.length > s.history.length) {
      const leg = after.history[after.history.length - 2]
      const thrown = leg.visits.filter((v) => v.player === me).reduce((n, v) => n + v.darts.length, 0)
      const what = after.sets[me] > s.sets[me] ? 'Set' : 'Leg'
      say(`${what} para ${names[me]}: cierra ${s.left[me]} con ${thrown} dardos`)
    }
    save(next)
  }

  /** Añade dardos al turno; al completarse se apunta solo. */
  const push = (darts: Dart[], base = draft) => {
    const next = [...base, ...darts]
    const r = applyVisit(s.left[me], next)
    if (next.length >= 3 || r.win || r.bust) commit(next)
    else {
      setDraft(next)
      setMult(1)
    }
  }

  const replaceSlot = (i: number, d: Dart) => {
    setDraft(draft.map((x, j) => (j === i ? d : x)))
    setSlot(null)
    setMult(1)
  }

  const tap = (d: Dart) => {
    if (slot !== null) replaceSlot(slot, d)
    else if (full) say('Toca el dardo que quieras cambiar, o borra el último.')
    else push([d])
  }

  /** En la ventana del móvil no se apunta nada hasta confirmar. */
  const tapInDialog = (d: Dart) => {
    if (slot !== null) return replaceSlot(slot, d)
    setDraft([...draft, d])
    setMult(1)
  }

  const cancelMark = () => {
    setDraft([])
    setSlot(null)
    setMult(1)
    setOpened(false)
  }

  const undo = () => {
    if (!match.visits.length) return
    const visits = match.visits.slice(0, -1)
    const { winner: _w, finishedAt: _f, ...rest } = match
    save({ ...rest, visits })
    // En el móvil se vuelve al marcador limpio, para repetir el turno de viva voz o con Marcar.
    if (!phone) setDraft(match.visits[match.visits.length - 1])
  }

  const back = () => {
    setDraft(draft.slice(0, -1))
    setSlot(null)
  }

  const onResult = (texts: string[]) => {
    if (s.winner !== undefined) return
    const missed = () => say(`He oído «${texts[0]}» y no me cuadra. Repítelo o apúntalo a mano.`)
    if (slot !== null) {
      const p = parseAlternatives(texts, 1)
      return p ? replaceSlot(slot, p.darts[0]) : missed()
    }
    const room = full ? 3 : 3 - draft.length
    const more = parseAlternatives(texts, room)
    // Con el turno empezado también vale repetirlo entero.
    const p = more ?? parseAlternatives(texts, 3)
    if (!p) return missed()
    const base = more && !full ? draft : []
    if (p.unknown.length) {
      // Algo no se ha entendido: se enseña, pero no se apunta solo.
      setDraft([...base, ...p.darts])
      if (!phone) say(`He oído «${texts[0]}». Revisa los dardos antes de apuntar.`)
      return
    }
    push(p.darts, base)
  }

  const voice = useVoice({ onResult, onProblem: say })

  const keys = useRef({ down: (_: KeyboardEvent) => {}, up: (_: KeyboardEvent) => {} })
  keys.current = {
    down: (e) => {
      if (s.winner !== undefined || marking || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === ' ') {
        e.preventDefault()
        if (!e.repeat) void voice.start()
      } else if (e.key === 'Backspace') back()
      else if (e.key === 'Enter' && e.target === document.body && draft.length && !e.repeat) commit(draft)
    },
    up: (e) => {
      if (e.key !== ' ') return
      if (s.winner === undefined) e.preventDefault()
      voice.stop()
    },
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.down(e)
    const up = (e: KeyboardEvent) => keys.current.up(e)
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
    }
  }, [])

  if (s.winner !== undefined) return <Result match={match} state={s} names={names} onUndo={undo} />

  const withSets = match.config.setsToWin > 1
  const stats = matchStats(s)
  const leg = s.history[s.history.length - 1]
  const { legsToWin, setsToWin } = match.config
  /** El último turno apuntado; al empezar un leg sigue siendo el que cerró el anterior. */
  const latest = s.history.flatMap((l) => l.visits).pop()
  const hint = full ? null : checkout(now.after, 3 - draft.length)

  return (
    <main
      className={phone ? 'match phone' : 'match'}
      // Tras un clic, el foco en el botón haría que Intro repitiera el dardo.
      onPointerUp={() => (document.activeElement as HTMLElement | null)?.blur()}
    >
      <a className="exit" href="#/">Salir</a>
      <section
        className="sides"
        aria-label="Marcador. Mantén pulsado para dictar"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          void voice.start()
        }}
        onPointerUp={voice.stop}
        onPointerCancel={voice.stop}
        onContextMenu={(e) => e.preventDefault()}
      >
        {([0, 1] as const).map((p) => {
          const on = p === me
          const justThrew = latest?.player === p
          const last = justThrew ? latest : leg.visits.filter((v) => v.player === p).pop()
          return (
            <article key={p} className={`side side${p}${on ? ' on' : ''}`} aria-current={on || undefined}>
              <div className="who">
                <h2>{names[p]}</h2>
                {s.legStarter === p && <small>empezó el leg</small>}
                <div className="won">
                  {withSets && (
                    <span>
                      <b>{s.sets[p]}</b> de {setsToWin} sets
                    </span>
                  )}
                  <span>
                    <b>{s.legs[p]}</b> de {legsToWin} {legsToWin === 1 ? 'leg' : 'legs'}
                  </span>
                </div>
              </div>
              <div className="left">{on ? now.after : s.left[p]}</div>
              <div className="foot">
                {on && hint ? (
                  <p className="last finish">{hint.map(label).join('  ')}</p>
                ) : (
                  <p className="last">
                    {last
                      ? phone && last.bust
                        ? 'Se pasa'
                        : `${short(last.darts)} = ${last.bust ? 'se pasa' : last.scored}`
                      : phone && on && voice.supported && !match.visits.length
                        ? 'Mantén y dicta'
                        : ''}
                  </p>
                )}
                {/* Ocupa sitio en los dos lados para que el número no salte al cambiar de turno. */}
                <button
                  type="button"
                  className="undo"
                  style={{ visibility: justThrew ? 'visible' : 'hidden' }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={undo}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3" />
                  </svg>
                  <span>Deshacer</span>
                </button>
                <p className="avg">Media {fmtAvg(stats[p])}</p>
              </div>
            </article>
          )
        })}
      </section>

      {phone ? (
        voice.listening ? (
          <p className="heard live">{voice.heard || 'Te escucho…'}</p>
        ) : (
          <button type="button" className="mark" onClick={() => setOpened(true)}>
            Marcar
          </button>
        )
      ) : (
      <section className="entry">
        <div className={`bar${voice.listening ? ' live' : ''}`}>
          {voice.listening ? (
            <p className="heard">{voice.heard || 'Te escucho…'}</p>
          ) : (
            <>
              <Slots draft={draft} slot={slot} setSlot={setSlot} />
              {draft.length ? (
                <button type="button" className="ok" onClick={() => commit(draft)}>
                  {now.bust ? 'Apuntar: se pasa' : `Apuntar ${total(now.darts)}`}
                </button>
              ) : (
                <p className="how">
                  {voice.supported ? (
                    <>
                      Mantén pulsado el marcador<span className="kbd"> o la barra espaciadora</span> y di «doce, trece,
                      doble doce»
                    </>
                  ) : (
                    'Para dictar, abre la app en Chrome. Aquí puedes apuntar a mano.'
                  )}
                </p>
              )}
            </>
          )}
        </div>

        <Pad mult={mult} setMult={setMult} onDart={tap} onBack={back} canBack={!!draft.length} />
      </section>
      )}
      {marking && (
        <MarkDialog
          side={me}
          name={names[me]}
          draft={draft}
          slot={slot}
          setSlot={setSlot}
          now={now}
          full={full}
          mult={mult}
          setMult={setMult}
          onDart={tapInDialog}
          onBack={back}
          onConfirm={() => commit(draft)}
          onCancel={cancelMark}
        />
      )}
      <div className="toast" role="status">{toast && <p key={toast.n}>{toast.text}</p>}</div>
    </main>
  )
}

function Result(p: { match: Match; state: MatchState; names: [string, string]; onUndo: () => void }) {
  const { match, state, names } = p
  const [a, b] = matchStats(state)
  const result = score(match, state)
  const rematch = async () => {
    const m: Match = {
      id: crypto.randomUUID(),
      players: match.players,
      config: match.config,
      first: match.first === 0 ? 1 : 0,
      visits: [],
      createdAt: Date.now(),
    }
    await db.matches.add(m)
    location.hash = `#/partido/${m.id}`
  }
  return (
    <div className="scroll">
    <main className="page result">
      <h1 className={`side${state.winner}`}>Gana {names[state.winner!]}</h1>
      <div className="versus">
        <span>{names[0]}</span>
        <b>{result.join('–')}</b>
        <span>{names[1]}</span>
      </div>
      <div className="chips">
        <button type="button" className="primary" onClick={rematch}>Revancha</button>
        <a className="chip" href={`#/historial/${match.players.join('/')}`}>Historial entre los dos</a>
        <a className="chip" href="#/">Otro partido</a>
        <button type="button" className="chip" onClick={p.onUndo}>Corregir el último turno</button>
      </div>
      <StatsTable a={a} b={b} names={names} />
    </main>
    </div>
  )
}
