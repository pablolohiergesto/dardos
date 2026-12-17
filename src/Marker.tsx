import { useEffect, useRef } from 'react'
import { BULL, type Dart, label, MISS, total, type VisitResult } from './core/darts'

const NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1)
export type Mult = 1 | 2 | 3

interface PadProps {
  mult: Mult
  setMult: (m: Mult) => void
  onDart: (d: Dart) => void
  onBack: () => void
  canBack: boolean
  /** El turno ya está completo: no caben más dardos. */
  locked?: boolean
}

export function Pad({ mult, setMult, onDart, onBack, canBack, locked }: PadProps) {
  return (
    <div className="pad">
      {NUMBERS.map((n) => (
        <button key={n} type="button" className="num" disabled={locked} onClick={() => onDart({ seg: n, mult })}>
          {mult > 1 && <small>{mult === 2 ? 'D' : 'T'}</small>}
          {n}
        </button>
      ))}
      <div className="mods">
        <button type="button" disabled={locked} aria-pressed={mult === 2} onClick={() => setMult(mult === 2 ? 1 : 2)}>
          Doble
        </button>
        <button type="button" disabled={locked} aria-pressed={mult === 3} onClick={() => setMult(mult === 3 ? 1 : 3)}>
          Triple
        </button>
        <button type="button" disabled={locked} onClick={() => onDart({ seg: 25, mult: 1 })}>25</button>
        <button type="button" disabled={locked} onClick={() => onDart(BULL)}>Bull</button>
        <button type="button" disabled={locked} onClick={() => onDart(MISS)}>Fallo</button>
        <button type="button" disabled={!canBack} onClick={onBack}>Borrar</button>
      </div>
    </div>
  )
}

interface SlotsProps {
  draft: Dart[]
  slot: number | null
  setSlot: (i: number | null) => void
}

export function Slots({ draft, slot, setSlot }: SlotsProps) {
  return (
    <div className="slots">
      {[0, 1, 2].map((i) => (
        <button
          key={i}
          type="button"
          className="slot"
          disabled={!draft[i]}
          aria-pressed={slot === i}
          aria-label={draft[i] ? `Dardo ${i + 1}: ${label(draft[i])}. Cambiar` : `Dardo ${i + 1}, vacío`}
          onClick={() => setSlot(slot === i ? null : i)}
        >
          {draft[i] ? label(draft[i]) : ''}
        </button>
      ))}
    </div>
  )
}

interface DialogProps extends SlotsProps, Omit<PadProps, 'locked' | 'canBack'> {
  side: 0 | 1
  name: string
  now: VisitResult
  full: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** En el móvil los números salen encima del marcador, y nada se apunta hasta confirmar. */
export function MarkDialog(p: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  const { draft, now, full, slot } = p
  const sum = now.bust ? 'se pasa' : now.win ? 'cierra el leg' : total(now.darts)
  return (
    <dialog
      ref={ref}
      className="mark-dialog"
      aria-label={`Marcar el turno de ${p.name}`}
      onCancel={(e) => {
        e.preventDefault()
        p.onCancel()
      }}
    >
      <div className={`mark-turn side${p.side}`}>
        <p className="mark-who">
          <span>{p.name}</span>
          <b>{now.after}</b>
        </p>
        <Slots draft={draft} slot={slot} setSlot={p.setSlot} />
        <p className="mark-help">
          {slot !== null
            ? 'Elige el número correcto.'
            : full
              ? 'Toca un dardo si quieres cambiarlo.'
              : draft.length
                ? 'Si confirmas ya, los que faltan cuentan como fallo.'
                : 'Marca los tres dardos.'}
        </p>
        <div className="mark-actions">
          <button type="button" className="cancel" onClick={p.onCancel}>Cancelar</button>
          <button type="button" className="ok" disabled={!draft.length} onClick={p.onConfirm}>
            {draft.length ? `Confirmar ${sum}` : 'Confirmar'}
          </button>
        </div>
      </div>
      <Pad
        mult={p.mult}
        setMult={p.setMult}
        onDart={p.onDart}
        onBack={p.onBack}
        canBack={!!draft.length}
        locked={full && slot === null}
      />
    </dialog>
  )
}
