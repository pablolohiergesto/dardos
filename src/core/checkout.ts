import { BULL, type Dart, value } from './darts'

// Dobles de cierre, del más cómodo al menos: si fallas por dentro, los pares
// altos siguen dejando otro doble.
const DOUBLES = [20, 16, 18, 12, 8, 10, 14, 4, 6, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1]

const finishes: { d: Dart; cost: number }[] = [
  ...DOUBLES.map((seg, i) => ({ d: { seg, mult: 2 } as Dart, cost: i * 0.6 })),
  { d: BULL, cost: 9 },
]

const setups: { d: Dart; cost: number }[] = []
for (let seg = 20; seg >= 1; seg--) {
  setups.push({ d: { seg, mult: 1 }, cost: 1 + (20 - seg) * 0.05 })
  setups.push({ d: { seg, mult: 3 }, cost: 4 + (20 - seg) * 0.4 })
  setups.push({ d: { seg, mult: 2 }, cost: 9 + (20 - seg) * 0.1 })
}
setups.push({ d: { seg: 25, mult: 1 }, cost: 6 }, { d: BULL, cost: 10 })

const cache = new Map<string, Dart[] | null>()

/** Cierre sugerido para lo que queda, con el menor número de dardos. null si no hay. */
export function checkout(left: number, dartsInHand: number): Dart[] | null {
  if (left < 2 || left > 170 || dartsInHand < 1) return null
  const key = `${left}/${dartsInHand}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  let found: Dart[] | null = null
  for (let n = 1; n <= dartsInHand && !found; n++) found = search(left, n)?.darts ?? null
  cache.set(key, found)
  return found
}

function search(left: number, n: number): { darts: Dart[]; cost: number } | null {
  if (n === 1) {
    const f = finishes.find((x) => value(x.d) === left)
    return f ? { darts: [f.d], cost: f.cost } : null
  }
  let best: { darts: Dart[]; cost: number } | null = null
  for (const s of setups) {
    const rest = left - value(s.d)
    if (rest < 2 || (best && s.cost >= best.cost)) continue
    const tail = search(rest, n - 1)
    if (tail && (!best || s.cost + tail.cost < best.cost)) {
      best = { darts: [s.d, ...tail.darts], cost: s.cost + tail.cost }
    }
  }
  // Primero lo que más puntúa, como se canta siempre: T20 T19 Bull.
  if (best) {
    const last = best.darts[best.darts.length - 1]
    best.darts = [...best.darts.slice(0, -1).sort((a, b) => value(b) - value(a)), last]
  }
  return best
}
