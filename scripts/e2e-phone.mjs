// Prueba de la app en pantallas de móvil, tumbado y de pie.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
const ISLAND = { top: 0, left: 62, right: 62, bottom: 21 }
const PHONES = [
  ['iphone-tumbado', 874, 402, ISLAND],
  ['iphone-safari-tumbado', 750, 340, { top: 0, left: 0, right: 0, bottom: 21 }],
  ['android-tumbado', 640, 360],
  ['android-chrome-tumbado', 640, 290],
  ['iphone-de-pie', 402, 874, { top: 62, left: 0, right: 0, bottom: 34 }],
  ['iphone-safari-de-pie', 402, 700],
  ['iphone-mini-de-pie', 375, 812, { top: 50, left: 0, right: 0, bottom: 34 }],
  ['android-de-pie', 360, 640],
  ['android-chrome-de-pie', 360, 560],
]
const server = await preview({ base: '/dardos/', preview: { port: 4197, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
const problems = []

async function phone([name, width, height, insets]) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  const bad = (t) => problems.push(`${name}: ${t}`)
  page.on('pageerror', (e) => bad(String(e)))
  if (insets) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets })
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() { window.__started = true }
      stop() {
        const t = window.__say
        window.__say = null
        if (t) this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: true })] })
        this.onend?.()
      }
      abort() {}
    }
    navigator.permissions.query = async () => ({ state: 'granted' })
  })
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${name}-${n}.png` })
  const left = (i) => page.locator('.left').nth(i).innerText()
  const say = async (text, look) => {
    await page.evaluate((t) => ((window.__say = t), (window.__started = false)), text)
    await page.locator('.left').first().dispatchEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true })
    await page.waitForFunction(() => window.__started)
    await page.locator('.phone .live').waitFor()
    if (look) await shot('3-escuchando')
    await page.locator('.sides').dispatchEvent('pointerup', { pointerId: 1, bubbles: true })
    await page.locator('.phone .live').waitFor({ state: 'detached' })
  }
  /** Nada fuera de pantalla, nada que deslizar, y ninguna pareja de elementos se pisa. */
  const check = async (where, selectors, mayScroll = false) => {
    const found = await page.evaluate(
      ([selectors, mayScroll, ins]) => {
        const out = []
        const doc = document.scrollingElement
        if (doc.scrollHeight > innerHeight || doc.scrollWidth > innerWidth) out.push('la página se desliza')
        const sc = document.querySelector('.scroll')
        if (sc && !mayScroll && sc.scrollHeight > sc.clientHeight) out.push(`no cabe: sobran ${sc.scrollHeight - sc.clientHeight}px`)
        if (sc && sc.scrollWidth > sc.clientWidth) out.push('se sale a lo ancho')
        // Si se desliza, es normal que pase por debajo del botón fijo.
        if (mayScroll) selectors = selectors.filter((q) => q !== '.primary')
        const boxes = selectors.flatMap((q) =>
          [...document.querySelectorAll(q)]
            .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && (e.innerText || e.tagName === 'BUTTON'))
            .map((e) => {
              const r = document.createRange()
              r.selectNodeContents(e)
              // De un texto importa lo que ocupa el texto; de un botón, el botón.
              const b = e.matches('button, a, h2, .mark-who span') ? e.getBoundingClientRect() : r.getBoundingClientRect()
              // El número tiene un interlineado menor que las cifras: se mide su caja.
              const cut = e.scrollWidth > e.clientWidth + 1 && !e.matches('h2, .left, .mark-who span')
              const box = e.matches('.left') ? { ...e.getBoundingClientRect().toJSON(), left: b.left, right: b.right } : b
              return { q: `${q} «${e.innerText.trim().replace(/\s+/g, ' ')}»`, l: box.left, r: box.right, t: box.top, b: box.bottom, cut }
            }),
        )
        for (const a of boxes) {
          if (a.cut) out.push(`${a.q} cortado`)
          if (!mayScroll && (a.l < ins.left - 1 || a.r > innerWidth - ins.right + 1 || a.t < -1 || a.b > innerHeight + 1)) out.push(`${a.q} fuera de la zona visible`)
        }
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((c) => {
          if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 3) out.push(`${a.q} pisa ${c.q}`)
        }))
        return out
      },
      [selectors, mayScroll, insets ?? { left: 0, right: 0 }],
    )
    found.forEach((f) => bad(`${where}: ${f}`))
  }
  const BOARD = ['.who h2', '.won', '.left', '.last', '.avg', '.undo', '.mark', '.exit']

  try {
    await page.goto('http://localhost:4197/dardos/')
    for (const n of ['Maximiliano', 'Ana', 'Carlos', 'Nuria']) {
      await page.fill('#new-player', n)
      await page.tap('text=Añadir jugador')
      await page.locator('.chip', { hasText: n }).first().waitFor()
    }
    await page.reload() // como al volver otro día: formulario plegado
    for (const n of ['Maximiliano', 'Ana', '501']) await page.locator('.chip', { hasText: n }).first().tap()
    await page.locator('[aria-label=Sets] [aria-label=Más]').tap()
    await page.evaluate(() => document.fonts.ready)
    await shot('1-inicio')
    // Solo en la pantalla más baja se permite deslizar la de inicio.
    await check('inicio', ['.setup h1', '.chip', '.stepper button', '.setup h2', '.primary'], height < 300)
    const bounces = await page.evaluate(() => {
      const el = document.querySelector('h1')
      const touch = new Touch({ identifier: 1, target: el, clientX: 50, clientY: 80 })
      const e = new TouchEvent('touchmove', { touches: [touch], bubbles: true, cancelable: true })
      el.dispatchEvent(e)
      const sc = document.querySelector('.scroll')
      return !e.defaultPrevented && sc.scrollHeight <= sc.clientHeight
    })
    if (bounces) bad('el inicio rebota')
    await page.tap('button:has-text("Empezar")')
    await page.locator('.match.phone').waitFor()
    await check('partido nuevo', BOARD)
    await shot('2-partido-nuevo')

    // Marcar a mano: no se apunta hasta confirmar
    await page.tap('.mark')
    await page.locator('.mark-dialog').waitFor()
    const key = (t) => page.locator('.mark-dialog .pad button', { hasText: new RegExp(`^[DT]?${t}$`) })
    for (const t of ['Triple', '20', 'Triple', '19']) await key(t).tap()
    await check('marcar a medias', ['.mark-dialog button', '.mark-who span', '.mark-who b', '.mark-help'])
    await shot('4-marcar')
    const small = await page.evaluate(() => [...document.querySelectorAll('.mark-dialog .pad button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 40).length)
    if (small) bad(`${small} botones demasiado pequeños para el dedo`)
    await key('1').tap()
    assert.equal(await key('5').isDisabled(), true)
    await page.locator('.mark-dialog .slot').nth(2).tap()
    await key('Doble').tap()
    await key('12').tap()
    assert.equal(await page.locator('.mark-who b').innerText(), '360')
    await check('marcar completo', ['.mark-dialog button', '.mark-who span', '.mark-who b', '.mark-help'])
    await page.locator('.mark-dialog .ok').tap()
    await page.locator('.mark-dialog').waitFor({ state: 'detached' })
    assert.equal(await left(0), '360')
    await check('tras marcar', BOARD)
    // Cancelar no deja rastro
    await page.tap('.mark')
    await key('20').tap()
    await page.tap('.cancel')
    assert.equal(await left(1), '501')

    // Por voz, y Deshacer a cada lado
    await say('triple 20 triple 19 doble 12', true)
    assert.equal(await left(1), '360')
    await check('deshacer a la derecha', BOARD)
    await shot('5-partido')
    await page.locator('.undo:visible').tap()
    assert.equal(await left(1), '501')
    assert.equal(await page.locator('.mark-dialog').count(), 0)
    // Dos dardos entendidos: se abre la ventana para completar
    await say('20 5')
    await page.locator('.mark-dialog').waitFor()
    assert.equal(await page.locator('.mark-dialog .slot').nth(1).innerText(), '5')
    await key('1').tap()
    await page.locator('.mark-dialog .ok').tap()
    await page.locator('.mark-dialog').waitFor({ state: 'detached' })
    assert.equal(await left(1), '475')
    await say('180') // 360 - 180 = 180
    await say('fallo fallo fallo')
    await say('20 20 1') // 139
    await say('1 1 1')
    await page.locator('.finish').waitFor()
    await check('con cierre sugerido', BOARD)
    await shot('6-cierre')
    // Girar el móvil a mitad de partido
    await page.setViewportSize({ width: height, height: width })
    await page.locator('.mark').waitFor()
    assert.equal(await left(0), '139')
    await page.setViewportSize({ width, height })
    await page.tap('.exit')
    await page.locator('.resume').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await shot('7-inicio-a-medias')
    await check('inicio con partido a medias', ['.setup h1', '.chip', '.resume', '.stepper button', '.setup h2', '.primary'], height < 300)
  } catch (e) {
    bad(String(e.message).split('\n').slice(0, 4).join(' '))
    await shot('ERROR')
  } finally {
    await ctx.close()
  }
}

await Promise.all(PHONES.map(phone))
await browser.close()
await server.close()
if (problems.length) {
  console.error(problems.sort().join('\n'))
  process.exitCode = 1
} else console.log('e2e móvil OK')
