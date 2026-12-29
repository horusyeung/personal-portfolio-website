import { expect, type Page } from '@playwright/test'

type PaintWindow = Window & {
  paints: number
  firstPaint: number
  lastPaint: number
  detachedWebGL: number
}

/** Counts every picture a canvas draws, in 2D or WebGL. Call it before the page opens. */
export async function trackPaints(page: Page) {
  await page.addInitScript(() => {
    const view = window as unknown as PaintWindow
    view.paints = 0
    view.detachedWebGL = 0
    const count = (owner: { prototype: object } | undefined, names: string[]) => {
      const methods = owner?.prototype as Record<string, (...args: unknown[]) => unknown>
      for (const name of owner ? names : []) {
        const native = methods[name]
        methods[name] = function (this: unknown, ...args: unknown[]) {
          if (owner !== CanvasRenderingContext2D) {
            const canvas = (this as WebGLRenderingContext).canvas
            if (canvas instanceof HTMLCanvasElement && !canvas.isConnected) view.detachedWebGL++
          }
          view.lastPaint = performance.now()
          if (view.paints === 0) view.firstPaint = view.lastPaint
          view.paints++
          return native.apply(this, args)
        }
      }
    }
    count(CanvasRenderingContext2D, ['clearRect', 'drawImage', 'fill', 'stroke'])
    count(window.WebGLRenderingContext, ['drawArrays', 'drawElements'])
    count(window.WebGL2RenderingContext, ['drawArrays', 'drawElements'])
  })
}

export const paints = (page: Page) => page.evaluate(() => (window as unknown as PaintWindow).paints)

export const detachedDraws = (page: Page) =>
  page.evaluate(() => (window as unknown as PaintWindow).detachedWebGL)

/** Waits for two more pictures, which a slow machine takes longer to draw. */
export async function expectMoving(page: Page) {
  const before = await paints(page)
  await expect.poll(() => paints(page), { intervals: [30] }).toBeGreaterThan(before + 1)
}

/** Paints within the next moment. */
async function paintsDuring(page: Page, milliseconds: number) {
  const before = await paints(page)
  await page.waitForTimeout(milliseconds)
  return (await paints(page)) - before
}

/** Five frames a second or fewer, like a very slow computer. Call it before the page opens. */
export async function slowDown(page: Page, milliseconds = 200) {
  await page.addInitScript((wait) => {
    window.requestAnimationFrame = (run) => window.setTimeout(() => run(performance.now()), wait)
    window.cancelAnimationFrame = (id) => window.clearTimeout(id)
  }, milliseconds)
}

/** What moves by itself must stop within five seconds. Watch a little longer to catch late frames. */
export async function expectShortBreeze(page: Page) {
  await expect.poll(() => paints(page)).toBeGreaterThan(0)
  await page.waitForTimeout(6000)
  expect(await paintsDuring(page, 1000)).toBe(0)
  const duration = await page.evaluate(() => {
    const view = window as unknown as PaintWindow
    return view.lastPaint - view.firstPaint
  })
  expect(duration).toBeLessThanOrEqual(5000)
}

/** Waits until nothing has been drawn for a while. */
export async function expectAtRest(page: Page, timeout = 9000) {
  await expect.poll(() => paintsDuring(page, 400), { timeout }).toBe(0)
}
