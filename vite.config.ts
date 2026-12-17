import { createHash } from 'node:crypto'
import { readdirSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Genera sw.js con la lista de archivos de esta versión, para abrir sin conexión. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    closeBundle() {
      const assets = readdirSync('dist/assets').filter((f) => !/latin-ext|vietnamese|\.woff$/.test(f))
      const files = ['./', 'icon.svg', 'icon-192.png', 'manifest.webmanifest', ...assets.map((f) => 'assets/' + f)]
      const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 10)
      writeFileSync(
        'dist/sw.js',
        `const CACHE = 'dardos-${version}'
const FILES = ${JSON.stringify(files)}
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('dardos-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  // La página, de la red si la hay (para recibir versiones nuevas); lo demás, de lo guardado.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true })))
  else e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request)))
})
`,
      )
    },
  }
}

// Los datos del navegador van ligados a la dirección: la app de verdad vive
// siempre en el 4173 y el desarrollo en el 5173, así no se mezclan.
export default defineConfig({
  base: './', // GitHub Pages la sirve desde una subcarpeta
  plugins: [react(), offline()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
})
