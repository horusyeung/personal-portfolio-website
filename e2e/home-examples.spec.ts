import { expect, test, type Page } from '@playwright/test'
import {
  exampleOrder,
  examples,
  EXAMPLES_ID,
  type ExampleId,
} from '../src/components/examples/exampleList'

const section = (page: Page) => page.getByTestId('examples-section')
const button = (page: Page, name: string | RegExp) =>
  section(page).getByRole('button', { name, exact: typeof name === 'string' })

async function openExample(page: Page, id: ExampleId) {
  await button(page, 'All 8 examples').click()
  await page.getByTestId('example-menu').getByRole('button', { name: examples[id].action }).click()
  await expect(section(page)).toHaveAttribute('data-example', id)
  await expect(section(page).locator('[aria-busy]')).toHaveCount(0)
  // While the entrance moves the buttons, Playwright would start to scroll the page itself.
  await page
    .getByTestId('example-stage')
    .evaluate((stage) => Promise.all(stage.getAnimations().map(({ finished }) => finished)))
}

/** The opened question has the focus and is not hidden behind the fixed navbar. */
async function expectQuestionInView(page: Page, id: ExampleId) {
  const heading = section(page).getByRole('heading', { name: examples[id].question, exact: true })
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport({ ratio: 1 })
  const navbar = (await page.getByTestId('navbar').boundingBox())!
  expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(navbar.y + navbar.height)
}

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

type DemoWindow = Window & {
  /** Everything started from here on by a chunk Home did not load by itself. */
  watchDemos: () => void
  demoWork: () => string[]
  draws: number
}

/** Tracks what the demos leave running: frames, timers, observers and animation callbacks. */
async function trackDemoWork(page: Page) {
  await page.addInitScript(() => {
    const view = window as unknown as DemoWindow
    const chunk = /\/_next\/static\/chunks\/[^\s:?)]+\.js/
    const live = new Map<unknown, string>()
    let home: Set<string> | null = null
    view.watchDemos = () => {
      const urls = performance.getEntriesByType('resource').map(({ name }) => name)
      home = new Set(urls.flatMap((url) => url.match(chunk) ?? []))
    }
    /** The nearest site script on the stack is the one that asked. */
    const fromDemo = () => {
      const caller = new Error().stack?.match(chunk)?.[0]
      return Boolean(home && caller && !home.has(caller))
    }

    const { requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout } = window
    window.requestAnimationFrame = (callback) => {
      const demo = fromDemo()
      const id = requestAnimationFrame((now) => {
        live.delete(`frame ${id}`)
        callback(now)
      })
      if (demo) live.set(`frame ${id}`, 'frame')
      return id
    }
    window.cancelAnimationFrame = (id) => {
      live.delete(`frame ${id}`)
      cancelAnimationFrame(id)
    }
    window.setTimeout = ((callback: () => void, wait?: number) => {
      const demo = fromDemo()
      const id = setTimeout(() => {
        live.delete(`timer ${id}`)
        callback()
      }, wait)
      if (demo) live.set(`timer ${id}`, 'timer')
      return id
    }) as typeof window.setTimeout
    window.clearTimeout = (id) => {
      live.delete(`timer ${id}`)
      clearTimeout(id)
    }

    for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver'] as const) {
      const Native = window[name] as unknown as new (...args: unknown[]) => {
        disconnect(): void
      }
      Object.assign(window, {
        [name]: class extends Native {
          constructor(...args: unknown[]) {
            super(...args)
            if (fromDemo()) live.set(this, name)
          }
          disconnect() {
            live.delete(this)
            super.disconnect()
          }
        },
      })
    }

    const animations: Animation[] = []
    const { animate } = Element.prototype
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args)
      if (fromDemo()) animations.push(animation)
      return animation
    }
    view.demoWork = () => [
      ...live.values(),
      ...animations
        .filter(({ onfinish, playState }) => onfinish && playState === 'running')
        .map(() => 'animation callback'),
    ]

    // fitCanvas clears its canvas once for every frame it draws.
    view.draws = 0
    const { clearRect } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      view.draws++
      clearRect.apply(this, args)
    }
  })
}

/** Presses `start`, or resizes the example, then `leave` before anything finishes by itself. */
const startAndLeave = (page: Page, start: string | { width: string }, leave: string) =>
  page.evaluate(
    async ([start, leave]) => {
      const { demoWork } = window as unknown as DemoWindow
      const press = (name: string) => {
        const button = [...document.querySelectorAll<HTMLElement>('main button')].find((node) =>
          (node.getAttribute('aria-label') ?? node.textContent)?.startsWith(name),
        )
        if (!button) throw new Error(`There is no "${name}" button`)
        button.click()
      }
      const stage = document.querySelector<HTMLElement>('[data-testid=example-stage]')!
      if (typeof start === 'string') {
        press(start)
        // React renders a click right after it, which starts the CSS animations.
        await Promise.resolve()
      } else {
        stage.style.width = start.width
        // The newest observer hears last, so the example has just answered its new size.
        await new Promise<unknown>((resolve) => new ResizeObserver(resolve).observe(stage))
      }
      const moving = stage
        .getAnimations({ subtree: true })
        .filter(({ playState }) => playState === 'running')
      const during = [...demoWork(), ...moving.map(() => 'animation')]
      press(leave)
      // At once, because a forgotten frame is over in a moment. Then again for a late start.
      await Promise.resolve()
      const after = demoWork()
      stage.style.width = ''
      await new Promise((resolve) => setTimeout(resolve, 60))
      return { during, after: [...after, ...demoWork()] }
    },
    [start, leave] as const,
  )

/** A real finger, so the browser decides whether it scrolls. */
async function swipeUp(page: Page, x: number, y: number, distance: number) {
  const session = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove', dy: number) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: y - dy, id: 1 }] })
  await send('touchStart', 0)
  for (let part = 1; part <= 12; part++) {
    await send('touchMove', (distance * part) / 12)
    await page.waitForTimeout(16)
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
}

const scrollTop = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

test.describe('one example at a time', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the hero link goes straight to the checkout and starts it over', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('cta-ship-it').click()
    await expectQuestionInView(page, 'checkout')
    await button(page, 'Ship it').click()
    await expect(page.getByTestId('example-verdict')).toContainText('100 times too much')

    await page.getByTestId('hero-section').scrollIntoViewIfNeeded()
    await page.getByTestId('cta-ship-it').click()
    await expectQuestionInView(page, 'checkout')
    await expect(page.getByTestId('example-verdict')).toBeEmpty()
  })

  test('every menu choice opens alone and "Next" returns to the first', async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('request', (request) => {
      if (request.method() !== 'GET') problems.push(`${request.method()} ${request.url()}`)
    })
    await page.goto('/')
    for (const id of exampleOrder) {
      await openExample(page, id)
      await expectQuestionInView(page, id)
      await expect(page.getByTestId('example-menu')).toBeHidden()
      await expect(page.getByTestId('example-stage')).toHaveCount(1)
      await expect(page.getByTestId('receipt')).toHaveCount(id === 'checkout' ? 1 : 0)
      const scenes = section(page).locator('[data-testid$=-example]')
      await expect(scenes).toHaveCount(id === 'checkout' ? 0 : 1)
      expect(await sidewaysScroll(page), id).toBeLessThanOrEqual(0)
    }
    await page.getByTestId('example-next').click()
    await expectQuestionInView(page, 'checkout')
    expect(problems).toEqual([])
  })

  test('the menu closes with Escape and gives the focus back', async ({ page }) => {
    await page.goto('/')
    const menuButton = button(page, 'All 8 examples')
    await menuButton.focus()
    await page.keyboard.press('Enter')
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    await button(page, 'Trigger an alert').focus()
    await page.keyboard.press('Escape')
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
    await expect(menuButton).toBeFocused()

    // The same after a pointer, which leaves buttons unfocused in Safari
    await menuButton.click()
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    await page.getByTestId('example-menu').getByText('Everyday bugs').click()
    await page.keyboard.press('Escape')
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  })

  test('every question stays in view when the window is short', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 360 })
    await page.goto('/')
    for (const id of exampleOrder) {
      await openExample(page, id)
      await expectQuestionInView(page, id)
    }
  })

  test('nothing is cut off on a 320px screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/')
    for (const id of exampleOrder) {
      await openExample(page, id)
      expect(await sidewaysScroll(page), id).toBeLessThanOrEqual(0)
      const outside = await page.getByTestId('example-stage').evaluate((stage) =>
        [...stage.querySelectorAll('button, input, select, p')]
          .filter((node) => {
            const { left, right, width } = node.getBoundingClientRect()
            return width > 0 && (left < 0 || right > innerWidth)
          })
          .map((node) => node.textContent),
      )
      // The film's neighbouring frames are the only parts meant to run off the edge.
      if (id !== 'forecast') expect(outside, id).toEqual([])
    }
  })

  test('an example that fails to load can be loaded again', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await button(page, 'All 8 examples').click()
    let blocked = true
    await page.route(/\/_next\/static\/chunks\//, (route) =>
      blocked ? route.abort() : route.continue(),
    )
    await button(page, 'Move the cutoff').click()
    await expect(section(page).getByRole('alert')).toContainText('This example didn’t load.')
    blocked = false
    await button(page, 'Try loading it again').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('cutoff-example')).toBeVisible()
    // The retry button is gone, but its focus is still in the example.
    expect(
      await page
        .getByTestId('example-stage')
        .evaluate((stage) => stage.contains(document.activeElement)),
    ).toBe(true)
  })
})

test.describe('interrupted while something plays', () => {
  test.use({ reducedMotion: 'no-preference' })

  const START: Record<Exclude<ExampleId, 'checkout'>, string> = {
    reviewer: 'Quieter',
    reports: 'Align on Pay',
    rollout: 'Light all 100',
    alarm: 'Trigger spike',
    release: 'Start release',
    forecast: 'Rewind timeline',
    cutoff: 'Try 5:00 PM',
  }

  test.describe('leaving stops everything an example started', () => {
    const { checkout } = examples
    let errors: string[]

    test.beforeEach(async ({ page }) => {
      errors = []
      page.on('pageerror', ({ message }) => {
        // A harmless notice in Safari, because the resize test leaves in the middle of a resize.
        if (!message.startsWith('ResizeObserver loop')) errors.push(message)
      })
      await trackDemoWork(page)
      await page.goto('/')
      // The diagram loads its motion late as well. It has to be there before the demos are tracked.
      const diagram = page.getByTestId('system-story')
      await diagram.scrollIntoViewIfNeeded()
      await expect(diagram).toHaveAttribute('data-ready', 'true', { timeout: 15_000 })
      await page.evaluate(() => (window as unknown as DemoWindow).watchDemos())
    })
    test.afterEach(() => expect(errors).toEqual([]))

    for (const [id, action] of Object.entries(START))
      test(`${id}, just after "${action}"`, async ({ page }) => {
        await openExample(page, id as ExampleId)
        await button(page, 'All 8 examples').click()
        const { during, after } = await startAndLeave(page, action, checkout.action)
        expect(during).not.toEqual([])
        expect(after).toEqual([])
        await expect(page.getByTestId(`${id}-example`)).toHaveCount(0)
        await expect(page.getByTestId('receipt-total')).toHaveText('€150.00')
      })

    test('rollout, while the red ring follows a new size', async ({ page }) => {
      await openExample(page, 'rollout')
      await button(page, 'Start with one').click()
      await button(page, 'Light nine for me').click()
      await expect(page.getByTestId('rollout-example')).toHaveAttribute('data-phase', 'fault')
      await button(page, 'All 8 examples').click()
      const { during, after } = await startAndLeave(page, { width: '90%' }, checkout.action)
      expect(during).toContain('frame')
      expect(after).toEqual([])
    })

    test('alarm, while the practice alert fades out', async ({ page }) => {
      await openExample(page, 'alarm')
      await button(page, 'Trigger spike').click()
      await expect(page.getByTestId('practice-alert')).toBeVisible()
      await button(page, 'All 8 examples').click()
      const close = 'Close the practice alert'
      const { during, after } = await startAndLeave(page, close, checkout.action)
      expect(during).toContain('animation callback')
      expect(after).toEqual([])
    })

    test('the walkthrough, between two steps', async ({ page }) => {
      await button(page, 'Follow the fix from Slack to code').click()
      await expect(page.getByTestId('fix-walkthrough')).toBeVisible()
      const { during, after } = await startAndLeave(page, 'Review the fix', 'Back to the receipt')
      expect(during).toContain('timer')
      expect(after).toEqual([])
    })

    test('the signature, while a letter draws itself', async ({ page }) => {
      await page.getByRole('button', { name: 'Draw an H' }).click()
      await expect(page.getByTestId('signature-pad')).toBeVisible()
      const { during, after } = await startAndLeave(page, 'Bold', 'Close')
      expect(during).toContain('frame')
      expect(after).toEqual([])
    })
  })

  test('the tower stops drawing once its story rests', async ({ page }) => {
    await page.clock.install()
    await trackDemoWork(page)
    await page.goto('/')
    await openExample(page, 'rollout')
    const demo = page.getByTestId('rollout-example')
    const drawsDuring = async (milliseconds: number) => {
      const before = await page.evaluate(() => (window as unknown as DemoWindow).draws)
      await page.clock.runFor(milliseconds)
      return (await page.evaluate(() => (window as unknown as DemoWindow).draws)) - before
    }
    /** Five seconds in all. Most of them pass at once, because drawing them is slow in CI. */
    const fiveSeconds = async (elapsed = 0) => {
      await page.clock.fastForward(4_500 - elapsed)
      await page.clock.runFor(500)
    }
    const waitForPhase = (phase: string) =>
      expect(async () => {
        await page.clock.fastForward(500)
        await expect(demo).toHaveAttribute('data-phase', phase, { timeout: 100 })
      }).toPass()
    // The cars pull up.
    await expect.poll(() => drawsDuring(200)).toBeGreaterThan(0)
    await fiveSeconds()
    expect(await drawsDuring(1_000)).toBe(0)

    // An action starts the drawing again. Then the fault settles into a steady red.
    await button(page, 'Start with one').click()
    expect(await drawsDuring(200)).toBeGreaterThan(0)
    await waitForPhase('group')
    await button(page, 'Light nine for me').click()
    // Run the nine lights at normal speed, then jump past the wait for the fault.
    await page.clock.runFor(800)
    await page.clock.fastForward(1_500)
    await expect(demo).toHaveAttribute('data-phase', 'fault')
    expect(await drawsDuring(200)).toBeGreaterThan(0)
    await fiveSeconds(2_500)
    expect(await drawsDuring(1_000)).toBe(0)
    const red = demo.getByRole('button', { name: 'Turn off the window that is glowing red' })
    const attention = await red.evaluate((node) =>
      node
        .getAnimations({ subtree: true })
        .map((animation) => Number(animation.effect!.getComputedTiming().endTime)),
    )
    expect(2_220 + Math.max(0, ...attention)).toBeLessThanOrEqual(5_000)

    await red.click()
    expect(await drawsDuring(200)).toBeGreaterThan(0)
    const lit = page.getByTestId('windows-lit')
    await expect(lit).toHaveText('9')

    // The last wave completes even while the tower's frames are paused.
    await button(page, 'Light the rest').click()
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(demo).not.toBeInViewport()
    await page.clock.fastForward(1_900)
    await expect(demo).toHaveAttribute('data-phase', 'isolated')
    await expect(lit).toHaveText('99')

    // The two automatic changes of phase share the original five seconds.
    await button(page, 'Run it again').click()
    await button(page, 'Light all 100').click()
    await page.clock.fastForward(1_500)
    await expect(demo).toHaveAttribute('data-phase', 'spreading')
    await page.clock.fastForward(2_200)
    await expect(demo).toHaveAttribute('data-phase', 'blackout')
    await fiveSeconds(3_700)
    await expect(lit).toHaveText('0')
    expect(await drawsDuring(1_000)).toBe(0)
  })

  test('turning on reduced motion mid-run goes straight to the result', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'release')
    const demo = page.getByTestId('release-example')
    await button(page, 'Start release').click()
    await expect(demo).toHaveAttribute('data-phase', 'running')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(demo).toHaveAttribute('data-phase', 'review', { timeout: 1_000 })
  })

  test('turning on reduced motion settles the forecast', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'forecast')
    const demo = page.getByTestId('forecast-example')
    await button(page, 'Rewind timeline').click()
    await expect(button(page, 'Pause playback')).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(button(page, 'Play timeline')).toBeVisible({ timeout: 1_000 })
    await expect(demo).toHaveAttribute('data-step', '0')
    // From now on the playhead jumps: it never passes the steps in between.
    await button(page, 'Play timeline').click()
    await expect(button(page, 'Rewind timeline')).toBeVisible({ timeout: 1_000 })
    await expect(demo).toHaveAttribute('data-step', '3')
  })

  test('torn calendar pages do not come back after a change of preference', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'cutoff')
    const pages = page.getByTestId('promised-date').locator('> div')
    await button(page, 'Try 5:00 PM').click()
    await expect(pages).toHaveCount(4)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(pages).toHaveCount(1)
    await button(page, 'Try 4:59 PM').click()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(page.getByTestId('promised-date')).toContainText('Friday')
    await expect(pages).toHaveCount(1)
  })

  test('a swipe over the tower or the chart scrolls the page', async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName !== 'chromium' || !isMobile, 'real touches come from Chromium CDP')
    await page.goto('/')
    await openExample(page, 'rollout')
    const demo = page.getByTestId('rollout-example')
    const swipe = async (x: number, y: number) => {
      const before = await scrollTop(page)
      await swipeUp(page, x, y, 160)
      // Let the page finish gliding before the next measurement.
      await page.waitForTimeout(500)
      return (await scrollTop(page)) - before
    }
    const middle = async (target: ReturnType<Page['locator']>) => {
      const { x, y, width, height } = (await target.boundingBox())!
      return { x: x + width / 2, y: y + height / 2 }
    }
    const tower = demo.getByRole('img', { name: /tower/ })
    const windows = await middle(tower)
    expect(await swipe(windows.x, windows.y)).toBeGreaterThan(80)
    await expect(page.getByTestId('windows-lit')).toHaveText('0')
    await expect(demo).toHaveAttribute('data-phase', 'dark')

    // Also while a sideways drag would light windows
    await button(page, 'Start with one').click()
    await expect(demo).toHaveAttribute('data-phase', 'group')
    await tower.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const group = await middle(tower)
    expect(await swipe(group.x, group.y)).toBeGreaterThan(80)
    await expect(page.getByTestId('windows-lit')).toHaveText('1')

    // The line only takes a finger on its percentage.
    await openExample(page, 'reviewer')
    const line = page.getByRole('slider', { name: 'Minimum AI confidence' })
    const sea = await middle(page.getByTestId('reviewer-sea'))
    const handle = await middle(line)
    expect(await swipe(sea.x, handle.y)).toBeGreaterThan(80)
    await expect(line).toHaveAttribute('aria-valuenow', '65')
    const again = await middle(line)
    expect(await swipe(again.x, again.y)).toBe(0)
    expect(Number(await line.getAttribute('aria-valuenow'))).toBeGreaterThan(80)
  })

  test('a touch the browser takes over lights nothing, and a tap does', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'rollout')
    const demo = page.getByTestId('rollout-example')
    const tower = demo.getByRole('img', { name: /tower/ })
    const { x, y, width } = (await tower.boundingBox())!
    const at = (dy: number) => ({
      pointerId: 7,
      pointerType: 'touch',
      isPrimary: true,
      bubbles: true,
      clientX: x + width / 2,
      clientY: y + 450 - dy,
    })
    // Synthetic events, for the browsers without real touches here (see the swipe test above)
    await tower.dispatchEvent('pointerdown', at(0))
    await tower.dispatchEvent('pointermove', at(20))
    await tower.dispatchEvent('pointercancel', at(20))
    await expect(demo).toHaveAttribute('data-phase', 'dark')

    // A tap still starts with that window.
    await tower.dispatchEvent('pointerdown', at(0))
    await tower.dispatchEvent('pointerup', at(0))
    await expect(demo).toHaveAttribute('data-phase', 'first')
    await expect(page.getByTestId('windows-lit')).toHaveText('1')
  })
})

test.describe('checkout', () => {
  test('sending the fix back corrects the receipt, with motion allowed', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await page.getByTestId('cta-ship-it').click()
    await expect(page.getByTestId('receipt-total')).toHaveText('€150.00')
    await button(page, 'Send it back').click()
    await expect(page.getByTestId('receipt-total')).toHaveText('€1.50')
    await expect(page.getByTestId('receipt-check')).toHaveText('Decimal test passed')
    await expect(button(page, 'Try again')).toBeFocused()
    await expect(section(page).getByRole('link', { name: /Juno/ })).toHaveAttribute(
      'href',
      '/experience',
    )
    await button(page, 'Try again').click()
    await expect(page.getByTestId('receipt-total')).toHaveText('€150.00')
  })

  test('Tab continues with the walkthrough, even while it loads', async ({ page, browserName }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(/\/_next\/static\/chunks\//, async (route) => {
      await held
      await route.continue()
    })
    const stage = page.getByTestId('example-stage')
    await button(page, 'Follow the fix from Slack to code').focus()
    await page.keyboard.press('Enter')
    await expect(stage).toBeFocused()
    await expect(stage).toHaveAccessibleName('The fix, from Slack to code')
    await expect(page.getByTestId('fix-walkthrough')).toHaveCount(0)
    release()
    const walkthrough = page.getByTestId('fix-walkthrough')
    await expect(walkthrough).toBeVisible()
    await expect(stage).toBeFocused()
    // Safari on a Mac leaves buttons out of the Tab order unless the visitor changes a setting.
    if (browserName !== 'webkit' || process.platform !== 'darwin') {
      await page.keyboard.press('Tab')
      await expect(walkthrough.getByRole('button', { name: 'Slack' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(walkthrough.getByRole('button', { name: 'Review the fix' })).toBeFocused()
    }
    await button(page, 'Back to the receipt').focus()
    await page.keyboard.press('Enter')
    await expect(button(page, 'Follow the fix from Slack to code')).toBeFocused()
  })

  test('the walkthrough plays by itself with motion allowed', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.clock.install()
    await page.goto('/')
    await button(page, 'Follow the fix from Slack to code').click()
    const walkthrough = page.getByTestId('fix-walkthrough')
    await walkthrough.getByRole('button', { name: 'Review the fix' }).click()
    await expect(walkthrough).toHaveAttribute('data-phase', 'running')
    await expect(async () => {
      await page.clock.runFor(1_500)
      await expect(walkthrough).toHaveAttribute('data-phase', 'decide', { timeout: 50 })
    }).toPass({ timeout: 10_000 })
  })

  test('looking back while the corrected round plays does not end it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.clock.install()
    await page.goto('/')
    await button(page, 'Follow the fix from Slack to code').click()
    const walkthrough = page.getByTestId('fix-walkthrough')
    const playUntil = (phase: string) =>
      expect(async () => {
        await page.clock.runFor(1_500)
        await expect(walkthrough).toHaveAttribute('data-phase', phase, { timeout: 50 })
      }).toPass({ timeout: 10_000 })
    await walkthrough.getByRole('button', { name: 'Review the fix' }).click()
    await playUntil('decide')
    await walkthrough.getByRole('button', { name: 'Send it back' }).click()
    await walkthrough.getByRole('button', { name: 'Slack' }).click()
    await expect(walkthrough.getByRole('button', { name: 'Start over' })).toHaveCount(0)
    await walkthrough.getByRole('button', { name: 'Review the fix' }).click()
    await playUntil('end')
    await expect(walkthrough).toContainText('€1.50')
  })

  test('the longer walkthrough reaches both decisions and leads back', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await button(page, 'Follow the fix from Slack to code').click()
    const walkthrough = page.getByTestId('fix-walkthrough')
    const current = walkthrough.locator('[aria-current=step]')
    const next = walkthrough.getByRole('button', { name: 'Next step' })
    await walkthrough.getByRole('button', { name: 'Review the fix' }).click()
    // With motion reduced each step waits for the reader.
    await expect(current).toHaveText('Jira ticket')
    await page.waitForTimeout(300)
    await expect(current).toHaveText('Jira ticket')
    await next.click()
    await expect(current).toHaveText('AI review')
    await walkthrough.getByRole('button', { name: 'Slack' }).click()
    await next.click()
    await expect(current).toHaveText('Jira ticket')
    for (const step of ['AI review', 'AI writes it', 'Checks', 'Pull request']) {
      await next.click()
      await expect(current).toHaveText(step)
    }
    await expect(walkthrough).toHaveAttribute('data-phase', 'decide')
    await expect(walkthrough).toContainText('€150.00')
    await walkthrough.getByRole('button', { name: 'Ship it' }).click()
    await expect(walkthrough.getByRole('status')).toContainText('A €1.50 order would cost €150.00.')
    await walkthrough.getByRole('button', { name: 'Send it back' }).click()
    await expect(current).toHaveText('AI writes it')

    // The corrected round has its own progress, also after a look back at an earlier step.
    await expect(walkthrough.getByRole('button', { name: 'Checks' })).toBeDisabled()
    await expect(walkthrough.getByRole('button', { name: 'Pull request' })).toBeDisabled()
    await walkthrough.getByRole('button', { name: 'Slack' }).click()
    await expect(current).toHaveText('Slack')
    for (const step of ['Jira ticket', 'AI review', 'AI writes it', 'Checks']) {
      await next.click()
      await expect(current).toHaveText(step)
    }
    await expect(walkthrough).toContainText('1,000 in the US')
    await next.click()
    await expect(walkthrough).toHaveAttribute('data-phase', 'end')
    await expect(walkthrough).toContainText('€1.50')
    await walkthrough.getByRole('button', { name: 'Checks' }).click()
    await expect(walkthrough).toContainText('Passed, 1.5')
    await walkthrough.getByRole('button', { name: 'Start over' }).click()
    await expect(walkthrough).toHaveAttribute('data-phase', 'start')
    await button(page, 'Back to the receipt').click()
    await expect(page.getByTestId('receipt')).toBeVisible()
  })
})

const correctedRound = [
  'Follow the fix from Slack to code',
  'Review the fix',
  ...Array<string>(4).fill('Next step'),
  'Send it back',
  ...Array<string>(2).fill('Next step'),
]

/** Each last button moves the focus or pushes itself away, by changing what is above it. */
const focusMoves: { id: ExampleId; steps: string[]; focused: string }[] = [
  { id: 'checkout', steps: ['Ship it'], focused: 'Try again' },
  { id: 'checkout', steps: ['Send it back'], focused: 'Try again' },
  { id: 'checkout', steps: ['Send it back', 'Try again'], focused: 'Send it back' },
  {
    id: 'checkout',
    steps: ['Follow the fix from Slack to code', 'Back to the receipt'],
    focused: 'Follow the fix from Slack to code',
  },
  { id: 'checkout', steps: correctedRound, focused: 'Start over' },
  { id: 'checkout', steps: [...correctedRound, 'Start over'], focused: 'Review the fix' },
  { id: 'reports', steps: ['Align on Pay'], focused: 'iOS, payment unavailable 503' },
  { id: 'release', steps: ['Fail a test'], focused: 'Restore guard and retry' },
  {
    id: 'rollout',
    steps: ['Start with one', 'Light nine for me', 'Turn off the window that is glowing red'],
    focused: 'Light the rest',
  },
  {
    id: 'alarm',
    steps: ['Trigger spike', 'Close the practice alert'],
    focused: 'Simulated errors',
  },
]

for (const [width, height] of [
  [390, 360],
  [390, 667],
])
  test.describe(`focus in a ${width} × ${height} window`, () => {
    test.use({ viewport: { width, height }, reducedMotion: 'reduce' })

    for (const { id, steps, focused } of focusMoves)
      test(`${id}: ${steps.at(-1)} keeps it in view`, async ({ page }) => {
        // The pressed button starts at the bottom edge, in the middle, or below the navbar.
        for (const place of ['end', 'center', 'start'] as const) {
          await page.goto('/')
          await openExample(page, id)
          for (const step of steps) {
            const control = button(page, step)
            await control.evaluate((node, block) => {
              node.focus({ preventScroll: true })
              node.scrollIntoView({ block, behavior: 'instant' })
              if (block === 'start') scrollBy({ top: -62, behavior: 'instant' })
            }, place)
            await page.keyboard.press('Enter')
          }
          const control = section(page)
            .getByRole(id === 'alarm' ? 'slider' : 'button', { name: focused, exact: true })
            .first()
          await expect(control).toBeFocused()
          await expect(control, `pressed at the ${place}`).toBeInViewport({ ratio: 1 })
          const navbar = (await page.getByTestId('navbar').boundingBox())!
          expect((await control.boundingBox())!.y).toBeGreaterThanOrEqual(navbar.height)
        }
      })
  })

test.describe('the other seven examples', () => {
  test.use({ reducedMotion: 'reduce' })

  test('AI reviewer: moving the line past 65% loses the checkout bug', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'reviewer')
    const line = page.getByRole('slider', { name: 'Minimum AI confidence' })
    const outcome = page.getByTestId('finding-outcome')
    await expect(outcome).toContainText('Bug flagged.')
    await line.focus()
    await page.keyboard.press('ArrowUp')
    await expect(line).toHaveAttribute('aria-valuenow', '66')
    await expect(outcome).toContainText('Bug missed. 65% confidence, below your 66% cutoff.')
    await expect(page.getByTestId('bugs-missed')).toHaveText('3')

    await button(page, 'Louder').click()
    await expect(page.getByTestId('bugs-missed')).toHaveText('0')
    await expect(button(page, 'Show a missed bug')).toBeDisabled()
    await button(page, 'Quieter').click()
    await expect(page.getByTestId('false-alarms')).toHaveText('0')
    await button(page, 'Show a missed bug').click()
    await expect(outcome).toContainText('Bug missed.')

    // Tapping the water away from every number moves the line there.
    const sea = page.getByTestId('reviewer-sea')
    const { height } = (await sea.boundingBox())!
    await sea.click({ position: { x: 30, y: height - 4 } })
    await expect(line).toHaveAttribute('aria-valuenow', '0')
  })

  test('bug reports: only the Android report splits out', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'reports')
    const demo = page.getByTestId('reports-example')
    await demo.getByRole('button', { name: 'Align on Pay' }).click()
    await expect(demo).toHaveAttribute('data-stage', 'aligned')
    await demo.getByRole('button', { name: /^iOS/ }).click()
    await demo.getByRole('button', { name: 'Split iOS out' }).click()
    await expect(demo.getByRole('status')).toContainText('share the same payment outage')
    await demo.getByRole('button', { name: /^Android/ }).click()
    await demo.getByRole('button', { name: 'Split Android out' }).click()
    await expect(demo).toHaveAttribute('data-stage', 'split')
    await expect(demo).toContainText('Stock conflict')
    await expect(demo.getByRole('button', { name: 'Try again' })).toBeFocused()
    await demo.getByRole('button', { name: 'Try again' }).click()
    await expect(demo).toHaveAttribute('data-stage', 'clock')
  })

  test('rollout: one careful window protects the other 99', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'rollout')
    const demo = page.getByTestId('rollout-example')
    const lit = page.getByTestId('windows-lit')
    await demo.getByRole('button', { name: 'Start with one' }).click()
    await demo.getByRole('button', { name: 'Light nine for me' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'fault')
    await demo.getByRole('button', { name: 'Turn off the window that is glowing red' }).click()
    await expect(lit).toHaveText('9')
    await demo.getByRole('button', { name: 'Light the rest' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'isolated')
    await expect(lit).toHaveText('99')
    await demo.getByRole('button', { name: 'Verify repair' }).click()
    await expect(lit).toHaveText('100')
    await demo.getByRole('button', { name: 'Run it again' }).click()
    await expect(lit).toHaveText('0')

    await demo.getByRole('button', { name: 'Light all 100' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'blackout')
    await expect(lit).toHaveText('0')
    await demo.getByRole('button', { name: 'Start again' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'dark')
  })

  test('alarm: a spike sends one practice alert and recovers', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'alarm')
    const demo = page.getByTestId('alarm-example')
    await demo.getByRole('button', { name: 'Trigger spike' }).click()
    await expect(demo).toHaveAttribute('data-state', 'alarm')
    const alert = page.getByTestId('practice-alert')
    await expect(alert).toContainText('No Slack message was sent.')
    await alert.getByRole('button', { name: 'Close the practice alert' }).click()
    await expect(alert).toHaveCount(0)
    await demo.getByRole('button', { name: 'Recover' }).click()
    await expect(demo).toHaveAttribute('data-state', 'clear')

    const errors = demo.getByRole('slider', { name: 'Simulated errors' })
    await errors.focus()
    for (let press = 0; press < 7; press++) await page.keyboard.press('ArrowUp')
    await expect(errors).toHaveAttribute('aria-valuetext', '70, over the threshold')
    await expect(alert).toBeVisible()
  })

  for (const colorScheme of ['light', 'dark'] as const)
    test(`alarm: the ${colorScheme} alert is solid with reduced transparency`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'preference emulated through Chromium CDP')
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-color-scheme', value: colorScheme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
          { name: 'prefers-reduced-transparency', value: 'reduce' },
        ],
      })
      await page.goto('/')
      await openExample(page, 'alarm')
      await button(page, 'Trigger spike').click()
      const surface = await page.getByTestId('practice-alert').evaluate((node) => {
        const { backgroundColor, backdropFilter } = getComputedStyle(node)
        return { backgroundColor, backdropFilter }
      })
      expect(surface).toEqual({
        backgroundColor: colorScheme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(29, 29, 31)',
        backdropFilter: 'none',
      })
    })

  test('release: a failed test blocks it until the guard is back', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'release')
    const demo = page.getByTestId('release-example')
    await demo.getByRole('button', { name: 'Fail a test' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'failed')
    await expect(demo).toContainText('2 requests')
    await demo.getByRole('button', { name: 'Restore guard and retry' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'review')
    await expect(demo).toContainText('1 request')
    await demo.getByRole('button', { name: 'Approve release' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'done')
    await demo.getByRole('button', { name: 'Reset' }).click()
    await expect(demo).toHaveAttribute('data-phase', 'idle')
  })

  test('forecast: the late reply loses once the app checks the request', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'forecast')
    const demo = page.getByTestId('forecast-example')
    await expect(demo).toHaveAttribute('data-step', '3')
    await demo.getByRole('button', { name: 'Send B' }).click()
    await expect(demo).toContainText('The city changes')
    await demo.getByRole('slider', { name: 'Request timeline' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(demo).toHaveAttribute('data-step', '2')
    await demo.getByRole('button', { name: 'Wrong city sent' }).click()
    await expect(demo).toContainText('The request was correct.')
    await demo.getByRole('button', { name: 'Late reply' }).click()
    await expect(demo.getByRole('button', { name: 'Replay with fix' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(demo).toContainText('The latest selection wins.')
    await demo.getByRole('button', { name: 'Compare with the bug · 27°' }).click()
    await expect(demo).toContainText('The late reply wins.')
    await demo.getByRole('button', { name: 'Reset' }).click()
    await expect(demo.getByRole('button', { name: 'Wrong city sent' })).toBeFocused()
  })

  test('cutoff: one minute moves Friday’s delivery to Monday', async ({ page }) => {
    await page.goto('/')
    await openExample(page, 'cutoff')
    const demo = page.getByTestId('cutoff-example')
    const promised = page.getByTestId('promised-date')
    await expect(promised).toContainText('Friday')
    await demo.getByRole('button', { name: 'One minute later' }).click()
    await expect(promised).toContainText('Monday')
    await expect(demo.getByRole('status')).toContainText('Monday the 11th')
    const time = demo.getByRole('slider', { name: 'Local release time' })
    await time.focus()
    await page.keyboard.press('ArrowLeft')
    await expect(time).toHaveAttribute('aria-valuetext', '16:59 Friday')
    await expect(promised).toContainText('Friday')
  })
})

test.describe('signature', () => {
  test('a ready-made letter needs no drawing, and closing returns the focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const signature = page.getByTestId('signature')
    await signature.getByRole('button', { name: 'Draw an H' }).click()
    await expect(signature.getByRole('heading', { name: 'Draw one letter.' })).toBeFocused()
    const pad = page.getByTestId('signature-pad')
    await pad.getByRole('button', { name: 'Bold' }).click()
    await expect(pad).toHaveAttribute('data-strokes', '3')
    await expect(pad.getByRole('status')).toContainText('heavy')
    await pad.getByRole('button', { name: 'Undo' }).click()
    await expect(pad).toHaveAttribute('data-strokes', '2')
    await pad.getByRole('button', { name: 'Clear' }).click()
    await expect(pad).toHaveAttribute('data-strokes', '0')
    await page.keyboard.press('Escape')
    await expect(pad).toHaveCount(0)
    await expect(signature.getByRole('button', { name: 'Draw an H' })).toBeFocused()
  })

  test('a preset stays centered when the pad resizes mid-stroke', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await page.getByRole('button', { name: 'Draw an H' }).click()
    const pad = page.getByTestId('signature-pad')
    const canvas = pad.getByRole('img', { name: /^Drawing area/ })
    await canvas.evaluate((node) => {
      window.addEventListener(
        'click',
        () =>
          requestAnimationFrame(() => {
            node.style.width = '50%'
          }),
        { once: true },
      )
    })
    await pad.getByRole('button', { name: 'Bold' }).click()
    await expect(pad.getByRole('status')).toContainText('heavy')
    // The middle of the H's crossbar should still have ink on it.
    const ink = await canvas.evaluate(
      (node: HTMLCanvasElement) =>
        node.getContext('2d')!.getImageData(node.width / 2, node.height * 0.48, 1, 1).data[3],
    )
    expect(ink).toBeGreaterThan(0)
  })

  test('drawing an H by hand restyles the name', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Draw an H' }).click()
    const pad = page.getByTestId('signature-pad')
    const canvas = pad.getByRole('img', { name: /^Drawing area/ })
    await canvas.scrollIntoViewIfNeeded()
    const { x, y, width, height } = (await canvas.boundingBox())!
    const at = (u: number, v: number) => [x + width * u, y + height * v] as const
    await page.mouse.click(...at(0.5, 0.5))
    await expect(pad).toHaveAttribute('data-strokes', '0')
    for (const [from, to, steps] of [
      [at(0.4, 0.15), at(0.4, 0.8), 12],
      [at(0.6, 0.15), at(0.6, 0.8), 12],
      // A quick crossbar has just two points.
      [at(0.4, 0.5), at(0.6, 0.5), 1],
    ] as const) {
      await page.mouse.move(...from)
      await page.mouse.down()
      await page.mouse.move(...to, { steps })
      await page.mouse.up()
    }
    await expect(pad).toHaveAttribute('data-strokes', '3')
    await expect(pad.getByRole('status')).toContainText('Upright')
  })
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`the hero link reads on the ${colorScheme} gradient, also under the pointer`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'one engine is enough to measure the gradient')
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('/')
    const link = page.getByTestId('cta-ship-it')
    for (const state of ['at rest', 'hovered']) {
      if (state === 'hovered') await link.hover()
      const color = await link.evaluate((node) => getComputedStyle(node).color)
      // The same pixels without the letters
      await link.evaluate((node) =>
        node.style.setProperty('-webkit-text-fill-color', 'transparent'),
      )
      const picture = (await link.screenshot({ animations: 'disabled' })).toString('base64')
      await link.evaluate((node) => node.style.removeProperty('-webkit-text-fill-color'))
      const lowest = await page.evaluate(
        async ([picture, color]) => {
          const image = new Image()
          image.src = `data:image/png;base64,${picture}`
          await image.decode()
          const canvas = Object.assign(document.createElement('canvas'), {
            width: image.width,
            height: image.height,
          })
          const context = canvas.getContext('2d')!
          context.drawImage(image, 0, 0)
          const luminance = (rgb: ArrayLike<number>) =>
            [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
              const value = rgb[i] / 255
              return (
                sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
              )
            }, 0)
          const ink = luminance(color.match(/[\d.]+/g)!.map(Number))
          // Inside the rounded ends, where the letters are
          const { data } = context.getImageData(20, 12, image.width - 40, image.height - 24)
          let lowest = Infinity
          for (let i = 0; i < data.length; i += 4) {
            const back = luminance(data.subarray(i, i + 3))
            lowest = Math.min(lowest, (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05))
          }
          return lowest
        },
        [picture, color],
      )
      expect(lowest, state).toBeGreaterThanOrEqual(4.5)
    }
  })

test('without JavaScript the section still reads and the hero link still jumps', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  const page = await context.newPage()
  try {
    await page.goto('/')
    await expect(page.getByTestId('receipt-total')).toHaveText('€150.00')
    await expect(page.getByTestId('signature')).toContainText('Horus Yeung')
    await page.getByTestId('cta-ship-it').click()
    await expect(page).toHaveURL(new RegExp(`#${EXAMPLES_ID}$`))
    await expect(
      section(page).getByRole('heading', { name: 'Would you ship it?' }),
    ).toBeInViewport()
  } finally {
    await context.close()
  }
})

test('the greeting plays once, answers a tap and never moves the name', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const greeting = page.getByTestId('hero-greeting')
  const name = page.getByTestId('hero-name')
  await expect(greeting).toHaveAttribute('data-greeting', 'rest')
  const before = await name.boundingBox()
  await greeting.click()
  await expect(greeting).toHaveAttribute('data-greeting', 'playing')
  expect(await name.boundingBox()).toEqual(before)
  await expect(greeting).toHaveAttribute('data-greeting', 'rest')
})
