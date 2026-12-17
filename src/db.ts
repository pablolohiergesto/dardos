import Dexie, { type EntityTable } from 'dexie'
import type { Match, Player } from './core/match'

export const db = new Dexie('dardos') as Dexie & {
  players: EntityTable<Player, 'id'>
  matches: EntityTable<Match, 'id'>
}

db.version(1).stores({
  players: 'id',
  matches: 'id, createdAt, finishedAt',
})

/** Nombre del jugador nuevo ya limpio; lanza un error con el motivo si no vale. */
export async function addPlayer(raw: string): Promise<Player> {
  const name = await checkName(raw)
  const p: Player = { id: crypto.randomUUID(), name, createdAt: Date.now() }
  await db.players.add(p)
  // Pide al navegador que no borre los datos si falta espacio.
  void navigator.storage?.persist?.()
  return p
}

export async function renamePlayer(id: string, raw: string) {
  await db.players.update(id, { name: await checkName(raw, id) })
}

async function checkName(raw: string, self?: string): Promise<string> {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (!name) throw new Error('Escribe un nombre.')
  const same = (await db.players.toArray()).find(
    (p) => p.id !== self && p.name.localeCompare(name, 'es', { sensitivity: 'base' }) === 0,
  )
  if (same) {
    throw new Error(
      same.archived ? `${same.name} está oculto: recupéralo en Jugadores.` : `Ya hay alguien llamado ${same.name}.`,
    )
  }
  return name
}

interface Backup {
  app: 'dardos'
  version: 1
  players: Player[]
  matches: Match[]
}

export async function exportBackup(): Promise<string> {
  const b: Backup = {
    app: 'dardos',
    version: 1,
    players: await db.players.toArray(),
    matches: await db.matches.toArray(),
  }
  return JSON.stringify(b)
}

/** Añade lo que falte. Si un partido ya existe, gana el que tenga más turnos. */
export async function importBackup(text: string): Promise<number> {
  let b: Backup
  try {
    b = JSON.parse(text)
  } catch {
    throw new Error('Ese archivo no es una copia de Dardos.')
  }
  if (b?.app !== 'dardos' || !Array.isArray(b.players) || !Array.isArray(b.matches)) {
    throw new Error('Ese archivo no es una copia de Dardos.')
  }
  return db.transaction('rw', db.players, db.matches, async () => {
    const known = new Set(await db.players.toCollection().primaryKeys())
    await db.players.bulkAdd(b.players.filter((p) => !known.has(p.id)))
    let n = 0
    for (const m of b.matches) {
      const mine = await db.matches.get(m.id)
      if (mine && mine.visits.length >= m.visits.length) continue
      await db.matches.put(m)
      n++
    }
    return n
  })
}
