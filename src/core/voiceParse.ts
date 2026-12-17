import { BULL, type Dart, isValid, MISS } from './darts'

/**
 * Convierte lo que transcribe el navegador ("12 13 doble 12") en dardos.
 * Lo difícil es que junta los números: "doce trece" llega a veces como "1213",
 * y "veinte uno" como "21".
 */

const NUMBERS: Record<string, number> = {
  uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
  nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16,
  diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintes: 20, veinticinco: 25,
  cincuenta: 50,
}
const DOUBLE = new Set(['doble', 'dobles', 'doblete', 'dobla', 'double', 'noble', 'd'])
const TRIPLE = new Set(['triple', 'triples', 'triplete', 'triplo', 'tripe', 'tiple', 'treble', 't'])
const SINGLE = new Set(['simple', 'sencillo', 'solo', 'single'])
const BULLS = new Set(['bull', 'bul', 'bulls', 'vul', 'pull', 'full', 'diana', 'centro', 'bullseye'])
const HALF = new Set(['medio', 'media', 'medium'])
const MISSES = new Set([
  'fallo', 'fallos', 'falla', 'fallado', 'fayo', 'fuera', 'nada', 'cero', 'rebote', 'miss',
])
const FILLER = new Set([
  'y', 'e', 'de', 'el', 'la', 'al', 'luego', 'despues', 'eh', 'em', 'vale', 'venga', 'apunta', 'pues',
  'verde', 'a',
])

type Token =
  | { k: 'mult'; m: 1 | 2 | 3 }
  | { k: 'num'; options: { segs: number[]; cost: number }[] }
  | { k: 'dart'; d: Dart }
  | { k: 'all180' }
  | { k: 'unknown'; text: string }

export interface Parsed {
  darts: Dart[]
  /** Palabras que no se han entendido. */
  unknown: string[]
  cost: number
}

/** Formas de leer una tira de dígitos como números de la diana. */
function splitDigits(s: string): { segs: number[]; cost: number }[] {
  const out: { segs: number[]; cost: number }[] = []
  const walk = (i: number, segs: number[], cost: number) => {
    if (segs.length > 3) return
    if (i === s.length) {
      out.push({ segs, cost: cost - 1 })
      return
    }
    for (const len of [2, 1]) {
      if (i + len > s.length || s[i] === '0') continue
      const n = Number(s.slice(i, i + len))
      if (n <= 20 || n === 25 || n === 50) walk(i + len, [...segs, n], cost + 1)
      else if (n > 20 && n < 30) walk(i + len, [...segs, 20, n - 20], cost + 1.5)
    }
  }
  walk(0, [], 0)
  return out.sort((a, b) => a.cost - b.cost)
}

function tokenize(text: string): Token[] {
  const words = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1') // "1.220" es "12 20" con separador de miles
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/([a-z])(?=\d)/g, '$1 ')
    .replace(/(\d)(?=[a-z])/g, '$1 ')
    .trim()
    .split(' ')
    .filter(Boolean)
  const out: Token[] = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w === 'ciento' && words[i + 1] === 'ochenta') {
      out.push({ k: 'all180' })
      i++
    } else if (w === '180') out.push({ k: 'all180' })
    else if (HALF.has(w) && BULLS.has(words[i + 1] ?? '')) {
      out.push({ k: 'dart', d: { seg: 25, mult: 1 } })
      i++
    } else if (FILLER.has(w)) continue
    else if (DOUBLE.has(w)) out.push({ k: 'mult', m: 2 })
    else if (TRIPLE.has(w)) out.push({ k: 'mult', m: 3 })
    else if (SINGLE.has(w)) out.push({ k: 'mult', m: 1 })
    else if (BULLS.has(w)) out.push({ k: 'dart', d: BULL })
    else if (MISSES.has(w) || w === '0') out.push({ k: 'dart', d: MISS })
    else if (w in NUMBERS) out.push({ k: 'num', options: [{ segs: [NUMBERS[w]], cost: 0 }] })
    else {
      const options = /^\d+$/.test(w) ? splitDigits(w) : []
      out.push(options.length ? { k: 'num', options } : { k: 'unknown', text: w })
    }
  }
  return out
}

const single = (seg: number): Dart => (seg === 50 ? BULL : { seg, mult: 1 })

/** null si no sale una lectura con entre 1 y `max` dardos. */
export function parseVoice(text: string, max = 3): Parsed | null {
  const tokens = tokenize(text)
  let best: Parsed | null = null

  const walk = (i: number, mult: 1 | 2 | 3 | 0, darts: Dart[], unknown: string[], cost: number) => {
    if (darts.length > max || (best && cost >= best.cost)) return
    if (i === tokens.length) {
      // Un "doble" colgando al final: falta el número.
      if (mult) {
        unknown = [...unknown, ['', 'simple', 'doble', 'triple'][mult]]
        cost += 3
      }
      if (darts.length && (!best || cost < best.cost)) best = { darts, unknown, cost }
      return
    }
    const t = tokens[i]
    if (t.k === 'unknown') walk(i + 1, mult, darts, [...unknown, t.text], cost + 3)
    else if (t.k === 'mult') walk(i + 1, t.m, darts, unknown, mult ? cost + 1 : cost)
    else if (t.k === 'all180') {
      const t20: Dart = { seg: 20, mult: 3 }
      walk(i + 1, 0, [...darts, t20, t20, t20], unknown, cost)
    } else if (t.k === 'dart') walk(i + 1, 0, [...darts, t.d], unknown, cost)
    else {
      for (const o of t.options) {
        const [head, ...rest] = o.segs
        const first: Dart = mult ? { seg: head, mult } : single(head)
        if (!isValid(first)) continue
        walk(i + 1, 0, [...darts, first, ...rest.map(single)], unknown, cost + o.cost)
      }
    }
  }
  walk(0, 0, [], [], 0)
  return best
}

/** Elige entre las varias transcripciones que ofrece el navegador. */
export function parseAlternatives(texts: string[], max = 3): Parsed | null {
  let best: Parsed | null = null
  let bestScore = Infinity
  texts.forEach((text, i) => {
    const p = parseVoice(text, max)
    if (!p) return
    const s = p.cost + i * 0.5 - (p.darts.length === max ? 2 : 0)
    if (s < bestScore) {
      best = p
      bestScore = s
    }
  })
  return best
}
