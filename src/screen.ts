import { useSyncExternalStore } from 'react'

/** Pantalla de móvil, tumbado o de pie. La misma condición está en styles.css. */
const phone = matchMedia('(max-width: 760px), (max-height: 560px)')

export const useIsPhone = () =>
  useSyncExternalStore(
    (on) => {
      phone.addEventListener('change', on)
      return () => phone.removeEventListener('change', on)
    },
    () => phone.matches,
  )

/**
 * Que no rebote como una página web: arrastrar solo mueve algo si el dedo está
 * sobre una zona que de verdad no cabe en pantalla.
 */
export function stopBounce() {
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) return // ampliar con dos dedos sigue funcionando
      const area = (e.target as Element | null)?.closest?.('.scroll')
      if (!area || area.scrollHeight <= area.clientHeight) e.preventDefault()
    },
    { passive: false },
  )
}
