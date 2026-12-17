# Dardos

Marcador de 301 a 701 (salida libre, cierre en doble) para dos jugadores, con dictado en español e historial entre amigos.

**Para jugar:** doble clic en `Dardos.cmd`. Necesita Node.js y Chrome. El dictado necesita internet; apuntar a mano, no.

**En el móvil:** cada `push` a `main` la publica en GitHub Pages. Los partidos se guardan en cada aparato.

## Para cambiarla

    npm run dev      # desarrollo en localhost:5173, con datos aparte de los de verdad
    npm test         # reglas, estadísticas, cierres y lectura de la voz
    npm run build    # genera dist/, que es lo que abre Dardos.cmd
    npm run e2e      # partido completo en Chrome (después de build)

- `src/core/`: la lógica, sin pantalla ni navegador. De cada partido solo se guardan los turnos, dardo a dardo; `replay()` recalcula todo lo demás.
- `src/core/voiceParse.ts`: de «12 13 doble 12» a dardos. Si Chrome transcribe algo raro, se añade aquí y a los tests.
- `src/db.ts`: datos en el navegador (IndexedDB), ligados a `localhost:4173`.
- `src/useVoice.ts`: el micrófono. Es lo que habrá que sustituir por voz nativa en iPhone.
