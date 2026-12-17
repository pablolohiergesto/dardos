import { useEffect, useState } from 'react'
import { History } from './screens/History'
import { MatchScreen } from './screens/MatchScreen'
import { Players } from './screens/Players'
import { Setup } from './screens/Setup'

/** Rutas: #/  #/partido/ID  #/historial  #/historial/A/B  #/jugadores */
function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}

export function App() {
  const [page = '', a, b] = useRoute()
  if (page === 'partido' && a) return <MatchScreen key={a} id={a} />
  const tab = (href: string, name: string, text: string) => (
    <a href={href} aria-current={page === name ? 'page' : undefined}>
      {text}
    </a>
  )
  return (
    <>
      <nav className="nav">
        {tab('#/', '', 'Jugar')}
        {tab('#/historial', 'historial', 'Historial')}
        {tab('#/jugadores', 'jugadores', 'Jugadores')}
      </nav>
      {/* La clave hace que cada pantalla empiece arriba del todo. */}
      <div className="scroll" key={[page, a, b].join('/')}>
        {page === 'historial' ? <History a={a} b={b} /> : page === 'jugadores' ? <Players /> : <Setup />}
      </div>
    </>
  )
}
