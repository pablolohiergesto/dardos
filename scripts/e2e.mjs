// Prueba de la app en Chrome con un reconocedor de voz simulado.
// Uso: npm run build && npm run e2e   (capturas en la carpeta que se pase como argumento)
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
const server = await preview({ base: '/dardos/', preview: { port: 4199, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, permissions: ['microphone'] })
  await ctx.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.__started = true
      }
      stop() {
        const alts = window.__say ? [].concat(window.__say) : null
        window.__say = null
        if (alts) {
          const r = alts.map((transcript) => ({ transcript }))
          r.isFinal = true
          this.onresult?.({ results: [r] })
        }
        this.onend?.()
      }
      abort() {}
    }
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` })
  const left = (i) => page.locator('.left').nth(i).innerText()
  const visits = () =>
    page.evaluate(
      () =>
        new Promise((ok) => {
          const r = indexedDB.open('dardos')
          r.onsuccess = () => {
            const q = r.result.transaction('matches').objectStore('matches').getAll()
            q.onsuccess = () => ok(q.result.at(-1).visits.length)
          }
        }),
    )
  let spoken = 0
  const say = async (text, { space = false } = {}) => {
    await page.evaluate((t) => ((window.__say = t), (window.__started = false)), text)
    if (space) await page.keyboard.down(' ')
    else {
      await page.locator('.left').first().hover()
      await page.mouse.down()
    }
    // Como una persona: no se suelta antes de que el reconocedor haya arrancado.
    await page.waitForFunction(() => window.__started)
    await page.locator('.bar.live').waitFor()
    if (spoken++ === 0) await shot('escuchando')
    if (space) await page.keyboard.up(' ')
    else await page.mouse.up()
    await page.locator('.bar.live').waitFor({ state: 'detached', timeout: 3000 })
  }

  await page.goto('http://localhost:4199/dardos/')
  await shot('inicio-vacio')
  for (const n of ['Dani', 'Ana', 'Luis', 'Marta']) {
    await page.fill('#new-player', n)
    await page.click('text=Añadir jugador')
    await page.locator('.chip', { hasText: n }).first().waitFor()
  }
  await page.fill('#new-player', 'dani')
  await page.click('text=Añadir jugador')
  await page.locator('.error').waitFor()
  await page.fill('#new-player', '')
  await shot('inicio')
  await page.click('button:has-text("Empezar")')
  await page.locator('.match').waitFor()

  // Voz con ratón y con la barra espaciadora
  await say('12 13 doble 12')
  assert.equal(await left(0), '452')
  await say(['1213 doble 12'], { space: true })
  assert.equal(await left(1), '452')
  // A mano, con triple que se suelta solo
  for (const b of ['Triple', '20', '20', '5']) await page.locator('.pad button', { hasText: new RegExp(`^T?${b}$`) }).click()
  assert.equal(await left(0), '367')
  // Deshacer y corregir un dardo
  const undo = page.locator('.undo:visible')
  assert.equal(await undo.count(), 1)
  assert.equal(await page.locator('.side0 .undo').isVisible(), true) // acaba de tirar Dani
  await undo.hover()
  await page.mouse.down()
  assert.equal(await page.locator('.bar.live').count(), 0, 'deshacer no debe abrir el micro')
  await page.mouse.up()
  assert.equal(await page.locator('.side1 .undo').isVisible(), true) // ahora, el turno anterior
  assert.equal(await page.locator('.slot').first().innerText(), 'T20')
  await page.locator('.slot').nth(2).click()
  await page.locator('.pad button', { hasText: /^1$/ }).click()
  await page.click('.ok')
  assert.equal(await left(0), '371')
  // Algo que no se entiende no se apunta
  const before = await visits()
  await say('hola qué tal')
  await page.locator('.toast p', { hasText: 'hola qué tal' }).waitFor()
  await say('20 patata 5')
  assert.equal(await page.locator('.slot').nth(1).innerText(), '5')
  assert.equal(await visits(), before)
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  // Recargar no pierde nada
  await page.reload()
  assert.equal(await left(0), '371')
  await say('ciento ochenta') // Ana 272
  await say('ciento ochenta') // Dani 191
  await say('fallo fallo fallo')
  await say('triple 20 triple 17 doble 20') // 191-151 = 40
  assert.equal(await left(0), '40')
  await say('1 1 1')
  assert.equal(await page.locator('.finish').innerText(), 'D20')
  await shot('cierre')
  await say('20 20') // 0 sin doble: se pasa y se apunta solo
  assert.equal(await left(0), '40')
  await page.locator('.foot', { hasText: 'se pasa' }).waitFor()
  await say('1 1 1')
  await say('doble 20')
  await page.locator('.toast p', { hasText: 'Leg para Dani: cierra 40' }).waitFor()
  assert.equal(await left(0), '501')
  // Segundo leg: empieza Ana, y el turno que cerró se puede deshacer
  assert.equal(await page.locator('.side0 .undo').isVisible(), true)
  assert.equal(await page.locator('.side.on h2').innerText(), 'Ana')
  for (const t of ['0 0 0', '180', '0 0 0', '180', '0 0 0', 'triple 20 triple 19 doble 12']) await say(t)
  await page.locator('.result').waitFor()
  await shot('resultado')
  // Corregir el último turno reabre el partido y vuelve a cerrarlo
  await page.click('text=Corregir el último turno')
  await page.locator('.match').waitFor()
  await say('triple 20 triple 19 doble 12')
  await page.locator('.result').waitFor()
  // Revancha y salir a medias
  await page.click('text=Revancha')
  await page.locator('.match').waitFor()
  assert.equal(await page.locator('.side.on h2').innerText(), 'Ana')
  await say('20 20 20')
  await page.click('text=Salir')
  await page.locator('.resume').waitFor()

  await page.click('nav >> text=Historial')
  await page.locator('.pairs').waitFor()
  await shot('historial')
  await page.click('.pairs a')
  await page.locator('.duel').waitFor()
  const duel = (await page.locator('.duel').innerText()).replace(/\s+/g, ' ')
  assert.ok(/Dani 1/.test(duel) && /Ana 0/.test(duel), duel)
  await shot('entre-dos')
  await page.click('.matches summary')
  await page.locator('.legs li').nth(1).waitFor()
  await page.click('nav >> text=Jugadores')
  const dl = page.waitForEvent('download')
  await page.click('text=Descargar copia')
  const file = await (await dl).path()
  await page.setInputFiles('#backup-file', file)
  await page.locator('.notice', { hasText: '0 partidos recuperados' }).waitFor()
  await shot('jugadores')

  // Nada se sale de la pantalla, en móvil y en ventanas pequeñas
  for (const [w, h] of [[390, 844], [390, 664], [360, 640], [360, 560], [844, 390], [1024, 768], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h })
    for (const hash of ['#/', '#/historial', '#/jugadores', 'match', 'pair']) {
      if (hash === 'match') {
        await page.goto('http://localhost:4199/dardos/#/')
        await page.click('.resume')
        await page.locator('.match').waitFor()
        const bottom = await page.locator('.mods').evaluate((e) => e.getBoundingClientRect().bottom)
        assert.ok(bottom <= h + 1, `teclado cortado a ${w}x${h}: ${bottom}`)
        const fit = await page.evaluate(() =>
          [...document.querySelectorAll('.side')].every((s) => s.scrollHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1),
        )
        const clash = await page.evaluate(() => {
          const box = (e) => e.getBoundingClientRect()
          const entry = box(document.querySelector('.entry'))
          const out = []
          const how = document.querySelector('.how')
          if (how && box(how).bottom > box(document.querySelector('.pad')).top + 1) out.push('ayuda y teclado')
          for (const s of document.querySelectorAll('.side')) {
            const [who, left, foot] = ['.who', '.left', '.foot'].map((q) => box(s.querySelector(q)))
            if (who.bottom > left.top + 1) out.push('nombre y número')
            if (left.bottom > foot.top + 1) out.push('número y pie')
            if (box(s).bottom > entry.top + 1 && box(s).right > entry.left + 1) out.push('marcador y teclado')
          }
          return out
        })
        if (clash.length) errors.push(`se pisan ${clash.join(', ')} a ${w}x${h}`)
        if (!fit) errors.push(`marcador desbordado a ${w}x${h}`)
      } else if (hash === 'pair') {
        await page.goto('http://localhost:4199/dardos/#/historial')
        await page.click('.pairs a')
        await page.locator('.duel').waitFor()
      } else await page.goto(`http://localhost:4199/dardos/${hash}`)
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))))
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (over > 0) errors.push(`${hash} se sale ${over}px a ${w}x${h}`)
      await shot(`${w}-${hash.replace('#/', '') || 'inicio'}`)
    }
  }
  // Salir de 301
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.goto('http://localhost:4199/dardos/#/')
  for (const n of ['Luis', 'Marta', '301']) await page.locator('.chip', { hasText: n }).first().click()
  await shot('inicio-301')
  await page.click('button:has-text("Empezar")')
  await page.locator('.match').waitFor()
  assert.equal(await left(0), '301')
  // Sin conexión sigue abriendo
  await page.evaluate(() => navigator.serviceWorker.ready)
  await ctx.setOffline(true)
  await page.reload()
  assert.equal(await left(0), '301')
  await ctx.setOffline(false)
  assert.deepEqual(errors, [])
  console.log('e2e OK')
} catch (e) {
  console.error(e, errors)
  process.exitCode = 1
} finally {
  await browser.close()
  await server.close()
}
