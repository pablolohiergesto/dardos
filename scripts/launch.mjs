// Arranca la app y la abre en una ventana de Chrome sin pestañas.
import { spawn } from 'node:child_process'
import { preview } from 'vite'

const url = 'http://localhost:4173'
try {
  await preview()
  console.log(`\n  Dardos está en marcha en ${url}\n  Deja esta ventana abierta mientras juegas; al cerrarla se para la app.\n`)
} catch (e) {
  // Si el puerto está ocupado, lo normal es que la app ya esté abierta.
  if (!/in use/i.test(String(e))) throw e
}
spawn('cmd', ['/c', 'start', '', 'chrome', `--app=${url}`], { stdio: 'ignore' })
