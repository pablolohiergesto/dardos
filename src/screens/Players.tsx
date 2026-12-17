import { useLiveQuery } from 'dexie-react-hooks'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import { addPlayer, db, exportBackup, importBackup, renamePlayer } from '../db'

export function Players() {
  const players = useLiveQuery(() => db.players.toCollection().sortBy('createdAt'))
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [msg, setMsg] = useState('')
  if (!players) return null

  const attempt = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      setMsg('')
      return true
    } catch (e) {
      setMsg((e as Error).message)
      return false
    }
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (await attempt(() => addPlayer(name))) setName('')
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (editing && (await attempt(() => renamePlayer(editing.id, editing.name)))) setEditing(null)
  }
  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `dardos-${new Date().toLocaleDateString('sv-SE')}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const n = await importBackup(await file.text())
      setMsg(n === 1 ? '1 partido recuperado.' : `${n} partidos recuperados.`)
    } catch (err) {
      setMsg((err as Error).message)
    }
    input.value = ''
  }

  return (
    <main className="page">
      <h1>Jugadores</h1>
      {msg && <p className="notice" role="status">{msg}</p>}
      <ul className="rows">
        {players.map((p) => (
          <li key={p.id} className={p.archived ? 'dim' : ''}>
            {editing?.id === p.id ? (
              <form className="add" onSubmit={save}>
                <input
                  id="rename"
                  autoFocus
                  value={editing.name}
                  maxLength={20}
                  aria-label={`Nuevo nombre de ${p.name}`}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
                <button type="submit">Guardar</button>
                <button type="button" onClick={() => setEditing(null)}>Cancelar</button>
              </form>
            ) : (
              <>
                <strong>{p.name}</strong>
                <button type="button" onClick={() => setEditing({ id: p.id, name: p.name })}>Cambiar nombre</button>
                <button type="button" onClick={() => db.players.update(p.id, { archived: !p.archived })}>
                  {p.archived ? 'Recuperar' : 'Ocultar'}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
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
      <p className="hint">Ocultar a alguien lo quita de la lista para jugar, pero sus partidos siguen en el historial.</p>

      <h2>Copia de seguridad</h2>
      <p className="hint">
        Los partidos se guardan solo en este navegador. Si borras sus datos de navegación, se pierden: descarga una copia
        de vez en cuando.
      </p>
      <div className="chips">
        <button type="button" className="chip" onClick={download}>Descargar copia</button>
        <label className="chip file">
          Recuperar copia
          <input id="backup-file" type="file" accept="application/json,.json" onChange={upload} />
        </label>
      </div>
    </main>
  )
}
