import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { stopBounce } from './screen'
import './styles.css'

stopBounce()

createRoot(document.getElementById('root')!).render(<App />)

// Guarda la app en el aparato para que abra sin conexión.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => {})
}
