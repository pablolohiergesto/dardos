import { useCallback, useEffect, useRef, useState } from 'react'

// TypeScript no trae todavía los tipos de esta API.
interface Recognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type Ctor = new () => Recognition

const Api = ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition) as Ctor | undefined
// En Android, Chrome repite resultados en modo continuo: allí se encadenan sesiones cortas.
const CONTINUOUS = !/Android/i.test(navigator.userAgent)

/** Ya se ha resuelto el permiso en esta visita. Safari seguiría diciendo "prompt" siempre. */
let micReady = false

const ERRORS: Record<string, string> = {
  'not-allowed': 'El navegador tiene bloqueado el micrófono para esta página. Actívalo en el icono junto a la dirección.',
  'service-not-allowed': 'Este navegador no permite dictar. Usa Chrome.',
  'audio-capture': 'No encuentro ningún micrófono.',
  network: 'El dictado necesita internet. Mientras tanto, apunta a mano.',
}

interface Session {
  held: boolean
  /** Trozos ya definitivos de sesiones anteriores, cada uno con sus alternativas. */
  done: string[][]
  current: string[][]
  error?: string
  finished: boolean
  rec?: Recognition
}

interface Options {
  onResult: (alternatives: string[]) => void
  onProblem: (message: string) => void
}

/** Mantener para hablar: start() al pulsar, stop() al soltar. */
export function useVoice({ onResult, onProblem }: Options) {
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const session = useRef<Session | null>(null)
  const cb = useRef({ onResult, onProblem })
  cb.current = { onResult, onProblem }

  const finish = useCallback((s: Session) => {
    if (s.finished) return
    s.finished = true
    if (session.current === s) session.current = null
    setListening(false)
    setHeard('')
    const parts = [...s.done, ...s.current]
    if (parts.length) {
      const depth = Math.max(...parts.map((p) => p.length))
      const texts = Array.from({ length: depth }, (_, i) => parts.map((p) => p[i] ?? p[0]).join(' '))
      cb.current.onResult([...new Set(texts)])
    } else if (s.error && ERRORS[s.error]) cb.current.onProblem(ERRORS[s.error])
    else cb.current.onProblem('No te he oído. Mantén pulsado mientras hablas.')
  }, [])

  const run = useCallback(
    (s: Session) => {
      const rec = new Api!()
      s.rec = rec
      rec.lang = 'es-ES'
      rec.continuous = CONTINUOUS
      rec.interimResults = true
      rec.maxAlternatives = 5
      rec.onresult = (e) => {
        s.current = Array.from(e.results, (r) => Array.from(r, (a) => a.transcript.trim())).filter((p) => p[0])
        if (!s.finished) setHeard([...s.done, ...s.current].map((p) => p[0]).join(' '))
      }
      rec.onerror = (e) => {
        if (e.error !== 'no-speech' && e.error !== 'aborted') s.error = e.error
      }
      rec.onend = () => {
        s.done.push(...s.current)
        s.current = []
        // El navegador corta solo tras una pausa; si sigue pulsado, se continúa.
        if (s.held && !s.error) run(s)
        else finish(s)
      }
      try {
        rec.start()
      } catch {
        finish(s)
      }
    },
    [finish],
  )

  const start = useCallback(async () => {
    if (session.current) return
    if (!Api) {
      cb.current.onProblem('Este navegador no permite dictar. Puedes apuntar a mano.')
      return
    }
    const s: Session = { held: true, done: [], current: [], finished: false }
    session.current = s
    setListening(true)
    if (micReady) return run(s)
    // La primera vez el permiso interrumpe la pulsación: se pide aparte.
    const perm = await navigator.permissions?.query({ name: 'microphone' as PermissionName }).catch(() => null)
    if (perm?.state === 'prompt' && navigator.mediaDevices) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null)
      stream?.getTracks().forEach((t) => t.stop())
      micReady = !!stream
      s.finished = true
      session.current = null
      setListening(false)
      cb.current.onProblem(stream ? 'Micrófono listo. Mantén pulsado y dicta los tres dardos.' : ERRORS['not-allowed'])
      return
    }
    micReady = perm?.state !== 'denied'
    if (s.held) run(s)
    else finish(s)
  }, [run, finish])

  const stop = useCallback(() => {
    const s = session.current
    if (!s?.held) return
    s.held = false
    if (!s.rec) return // start() aún está mirando el permiso y lo cerrará
    // Un margen para no comerse la última palabra.
    setTimeout(() => s.rec?.stop(), 250)
    setTimeout(() => finish(s), 4000)
  }, [finish])

  useEffect(() => {
    // Cambiar de ventana con la tecla pulsada no avisa de que se ha soltado.
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('blur', stop)
      const s = session.current
      if (s) {
        s.held = false
        s.finished = true
        session.current = null
        s.rec?.abort()
      }
    }
  }, [stop])

  return { supported: !!Api, listening, heard, start, stop }
}
