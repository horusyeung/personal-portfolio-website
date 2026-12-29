import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  detachedDraws,
  expectAtRest,
  expectMoving,
  expectShortBreeze,
  paints,
  slowDown,
  trackPaints,
} from './helpers/paints'
import { swipe } from './helpers/scroll'
import { button, cutOff, enlargeText, openPanel, openSheet } from './helpers/sheet'

const DESK = 'Explore my desk'
const FOLDS = 'Six design choices'
const TESTS = 'Test a sample page'

const STORIES = [
  ['Screen', '3.5 seconds to 0.7.', 'Phrase translations for 12 languages'],
  ['Notebook', '1.5 weeks to 3–4 days.', 'four admin portals into one Turborepo'],
  ['Phones', 'Two mobile apps. Ten web apps.', 'over 50,000 people in 15 markets'],
]
const CHOICES = [
  ['Layout', 'Why two widths?'],
  ['Workflows', 'Why start with AI?'],
  ['Motion', 'What if motion is distracting?'],
  ['Menu', 'Why share a menu?'],
  ['Contact', 'What happens after Send?'],
  ['Tests', 'How do I catch a broken menu?'],
]

/** A browser that cannot draw in 3D. */
const withoutWebGL = (page: Page) =>
  page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args) {
      return args[0].startsWith('webgl') ? null : native.apply(this, args)
    } as typeof native
  })

/** Firefox has no 3D in the Linux image that CI uses. There it gets the version without graphics. */
const needs3D = (page: Page) =>
  test.skip(
    process.platform === 'linux' && page.context().browser()!.browserType().name() === 'firefox',
    'no WebGL in this browser',
  )

/** The graphics process gives up, as it may on a phone that runs out of memory. */
const loseWebGL = (canvas: Locator) =>
  canvas.evaluate((node: HTMLCanvasElement) =>
    node.getContext('webgl')!.getExtension('WEBGL_lose_context')!.loseContext(),
  )

async function centerOf(target: Locator) {
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.describe('desk', () => {
  for (const graphics of [true, false]) {
    test(`the tour tells three stories ${graphics ? '' : 'without graphics'}`, async ({ page }) => {
      if (graphics) needs3D(page)
      else await withoutWebGL(page)
      const dialog = await openSheet(page)
      await openPanel(dialog, DESK)
      await expect(dialog.getByTestId('desk-room')).toHaveCount(graphics ? 1 : 0)
      const story = dialog.getByTestId('desk-story')
      await expect(story).toContainText('One desk, three stories.')
      for (const [index, [name, title, text]] of STORIES.entries()) {
        await button(dialog, index ? 'Next story' : 'Take a tour').click()
        await expect(story.getByRole('heading')).toHaveText(title)
        await expect(story).toContainText(`Juno Markets · ${name} · ${index + 1} of 3`)
        await expect(story).toContainText(text)
        await expect(button(dialog, name)).toHaveAttribute('aria-pressed', 'true')
      }
      await button(dialog, 'Tour again').click()
      await expect(story.getByRole('heading')).toHaveText(STORIES[0][1])
      await button(dialog, 'Step back').click()
      await expect(button(dialog, 'Screen')).toBeFocused()
      await expect(button(dialog, 'Screen')).toHaveAttribute('aria-pressed', 'false')
      await expect(button(dialog, 'Step back')).toHaveCount(0)
      await expect(button(dialog, 'Take a tour')).toBeVisible()
    })
  }

  test('exploring keeps the focus, turns with the arrow keys and visits a ring', async ({
    page,
  }) => {
    needs3D(page)
    await trackPaints(page)
    const dialog = await openSheet(page)
    await openPanel(dialog, DESK)
    await expect(button(dialog, 'The notebook')).toBeHidden()
    await button(dialog, 'Explore the desk').focus()
    await page.keyboard.press('Enter')
    await expect(button(dialog, 'Screen')).toBeFocused()
    await expect(dialog.getByTestId('desk-story')).toContainText('Take a look around.')
    await expectAtRest(page)

    const ring = button(dialog, 'The notebook')
    const before = await centerOf(ring)
    await dialog.getByTestId('desk-room').focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expectAtRest(page)
    expect(Math.abs((await centerOf(ring)).x - before.x)).toBeGreaterThan(8)

    await ring.focus()
    await page.keyboard.press('Enter')
    await expect(button(dialog, 'Notebook')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(dialog, 'The screen')).toBeHidden()
  })

  for (const width of [390, 477]) {
    test(`a ring opens its own story when another one is close at ${width}px`, async ({ page }) => {
      needs3D(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 844 })
      const dialog = await openSheet(page)
      const room = dialog.getByTestId('desk-room')
      const rings = { Screen: 'The screen', Notebook: 'The notebook', Phones: 'The two phones' }
      /** How far to turn the desk, and which rings to try there. */
      const views: [left: number, up: number, names: (keyof typeof rings)[]][] = [
        // The name of the phones lies across the ring of the screen.
        [1, 5, ['Screen', 'Phones']],
        // Two rings overlap.
        [7, 2, ['Screen', 'Phones']],
        [-11, 1, ['Screen', 'Notebook']],
      ]
      for (const [left, up, names] of views) {
        for (const name of names) {
          await openPanel(dialog, DESK)
          await button(dialog, 'Explore the desk').click()
          await room.focus()
          for (let i = 0; i < Math.abs(left); i++) {
            await page.keyboard.press(left > 0 ? 'ArrowLeft' : 'ArrowRight')
          }
          for (let i = 0; i < up; i++) await page.keyboard.press('ArrowUp')
          const ring = button(room, rings[name])
          await ring.scrollIntoViewIfNeeded()
          const box = (await ring.boundingBox())!
          await page.mouse.click(box.x + 22, box.y + 22)
          await expect(button(dialog, name)).toHaveAttribute('aria-pressed', 'true')
          expect([box.width, box.height].map(Math.round)).toEqual([44, 44])
          // Its name takes one line.
          expect((await ring.locator('span').boundingBox())!.height).toBeLessThan(36)
          await button(dialog, 'Details').click()
        }
      }
    })
  }

  test('a press let go outside the photo does not hold on to the desk', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'mouse only')
    needs3D(page)
    const dialog = await openSheet(page)
    await openPanel(dialog, DESK)
    const room = dialog.getByTestId('desk-room')
    const box = (await room.boundingBox())!
    const { x, y } = await centerOf(room)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, box.y - 20)
    await page.mouse.up()
    await page.mouse.move(x, y)
    await page.mouse.move(x + 120, y, { steps: 6 })
    await expect(room).not.toHaveAttribute('data-entered')
  })

  test('a mouse turns the desk, and a click opens the photo', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse only')
    needs3D(page)
    const dialog = await openSheet(page)
    await openPanel(dialog, DESK)
    const room = dialog.getByTestId('desk-room')
    await room.click()
    await expect(room).toHaveAttribute('data-entered')
    const ring = button(dialog, 'The screen')
    await page.waitForTimeout(1500)
    const before = await centerOf(ring)
    const { x, y } = await centerOf(room)
    await page.mouse.move(x, y + 120)
    await page.mouse.down()
    await page.mouse.move(x + 160, y + 120, { steps: 6 })
    await page.mouse.up()
    await expect.poll(async () => Math.abs((await centerOf(ring)).x - before.x)).toBeGreaterThan(20)
  })
})

test('switching and closing the 3D panels gives their graphics memory back', async ({ page }) => {
  needs3D(page)
  await page.addInitScript(() => {
    const view = window as unknown as { contexts: Set<WebGLRenderingContext> }
    view.contexts = new Set()
    const native = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args) {
      const context = native.apply(this, args)
      if (args[0].startsWith('webgl') && context) {
        view.contexts.add(context as unknown as WebGLRenderingContext)
      }
      return context
    } as typeof native
  })
  const live = () =>
    page.evaluate(() => {
      const { contexts } = window as unknown as { contexts: Set<WebGLRenderingContext> }
      return [...contexts].map((context) => !context.isContextLost())
    })
  const dialog = await openSheet(page)
  await openPanel(dialog, DESK)
  await expect.poll(live).toEqual([true])
  await openPanel(dialog, 'Folds')
  await expect.poll(live).toEqual([false, true])
  await button(dialog, 'Details').click()
  await expect.poll(live).toEqual([false, false])
})

test.describe('folds', () => {
  for (const graphics of [true, false]) {
    test(`all six choices are told ${graphics ? '' : 'without graphics'}`, async ({ page }) => {
      if (graphics) needs3D(page)
      else await withoutWebGL(page)
      const dialog = await openSheet(page)
      await openPanel(dialog, FOLDS)
      await expect(dialog.getByTestId('crane')).toHaveCount(graphics ? 1 : 0)
      await expect(dialog.getByTestId('flat-fold')).toHaveCount(graphics ? 0 : 1)
      await expect(button(dialog, 'Open the crane')).toHaveCount(graphics ? 1 : 0)
      const text = dialog.getByTestId('fold-text')
      const answers = new Set<string | null>()
      for (const [index, [name, question]] of CHOICES.entries()) {
        await button(dialog, index ? 'Next fold' : 'First fold').click()
        await expect(text.getByRole('heading')).toHaveText(question)
        await expect(text).toContainText(`Fold ${index + 1} of 6 · ${name}`)
        await expect(button(dialog, `${name}: ${question}`)).toHaveAttribute('aria-pressed', 'true')
        answers.add(await text.textContent())
      }
      expect(answers.size).toBe(6)
      await expect(dialog).toContainText('You’ve explored all six decisions.')
      await button(dialog, 'Back to first').click()
      await expect(text.getByRole('heading')).toHaveText(CHOICES[0][1])
      // Choosing the same pattern again puts it back.
      await button(dialog, CHOICES[0].join(': ')).click()
      await expect(text.getByRole('heading')).toHaveText('Pick a crease.')
    })
  }

  test('the ring opens the crane by hand, key and click', async ({ page, isMobile }) => {
    needs3D(page)
    const dialog = await openSheet(page)
    await openPanel(dialog, FOLDS)
    const crane = dialog.getByTestId('crane')
    const pull = button(dialog, 'Pull the wing to open the crane')
    const push = button(dialog, 'Push the corner in to fold the crane')
    await expect(crane).toHaveAttribute('data-folded')
    await pull.focus()
    await page.keyboard.press('Enter')
    await expect(push).toBeFocused()
    await expect(button(dialog, 'Fold it back up')).toBeVisible()
    // Ten steps from open to folded. Past the middle it counts as folded.
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown')
    await expect(pull).toBeFocused()
    await button(dialog, 'Open the crane').click()
    await expect(crane).not.toHaveAttribute('data-folded')
    await button(dialog, 'Fold it back up').click()
    await expect(crane).toHaveAttribute('data-folded')
    if (isMobile) return

    await page.waitForTimeout(1800)
    const { x, y } = await centerOf(pull)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 130, y - 210, { steps: 12 })
    await page.mouse.up()
    await expect(crane).not.toHaveAttribute('data-folded')
    // The blue sheet lies flat now, and its creases can be picked directly.
    await expect.poll(async () => (await centerOf(push)).y).toBeLessThan(y - 60)
    await page.waitForTimeout(1500)
    const middle = await centerOf(crane)
    await page.mouse.click(middle.x + 64, middle.y)
    await expect(dialog.getByTestId('fold-text')).toContainText('Fold 1 of 6')
  })
})

test('losing the graphics halfway keeps the stories and stops the drawing', async ({ page }) => {
  needs3D(page)
  await trackPaints(page)
  const dialog = await openSheet(page)
  await openPanel(dialog, DESK)
  await button(dialog, 'Take a tour').click()
  await loseWebGL(dialog.getByTestId('desk-room').locator('canvas'))
  await expect(dialog.getByTestId('desk-room')).toHaveCount(0)
  await expect(dialog.getByTestId('desk-story')).toContainText(STORIES[0][1])
  await button(dialog, 'Next story').click()
  await expect(dialog.getByTestId('desk-story')).toContainText(STORIES[1][1])
  await expectAtRest(page, 1500)

  await openPanel(dialog, 'Folds')
  await button(dialog, 'First fold').click()
  await loseWebGL(dialog.getByTestId('crane').locator('canvas'))
  await expect(dialog.getByTestId('flat-fold')).toBeVisible()
  await expect(dialog.getByTestId('fold-text')).toContainText(CHOICES[0][1])
  await expectAtRest(page, 1500)
})

test('losing the graphics hands the focus of a lost control to the story it was about', async ({
  page,
}) => {
  needs3D(page)
  const dialog = await openSheet(page)
  const lose = (picture: string) => loseWebGL(dialog.getByTestId(picture).locator('canvas'))
  const reopen = async (name: string) => {
    await button(dialog, 'Details').click()
    await openPanel(dialog, name)
  }

  await openPanel(dialog, FOLDS)
  await button(dialog, 'Pull the wing to open the crane').focus()
  await lose('crane')
  await expect(button(dialog, CHOICES[0].join(': '))).toBeFocused()

  await reopen(FOLDS)
  await button(dialog, CHOICES[2].join(': ')).click()
  await button(dialog, 'Fold it back up').focus()
  await lose('crane')
  await expect(button(dialog, CHOICES[2].join(': '))).toBeFocused()

  // A control that stays keeps its focus.
  await reopen(FOLDS)
  await button(dialog, 'First fold').focus()
  await lose('crane')
  await expect(dialog.getByTestId('flat-fold')).toBeVisible()
  await expect(button(dialog, 'First fold')).toBeFocused()

  await reopen(DESK)
  await button(dialog, 'Explore the desk').focus()
  await lose('desk-room')
  await expect(button(dialog, 'Screen')).toBeFocused()

  await reopen(DESK)
  await button(dialog, 'Phones').or(button(dialog, 'Explore the desk')).first().click()
  await button(dialog, 'Phones').click()
  await dialog.getByTestId('desk-room').focus()
  await lose('desk-room')
  await expect(button(dialog, 'Phones')).toBeFocused()
  await expect(button(dialog, 'Phones')).toBeInViewport({ ratio: 1 })
})

test.describe('motion', () => {
  for (const [panel, start] of [
    [DESK, 'Explore the desk'],
    [FOLDS, 'Open the crane'],
  ]) {
    test(`${panel}: it comes to rest, and closing halfway leaves nothing running`, async ({
      page,
    }) => {
      needs3D(page)
      await trackPaints(page)
      const dialog = await openSheet(page)
      await openPanel(dialog, panel)
      await expect.poll(() => paints(page)).toBeGreaterThan(0)
      await expectAtRest(page)
      await button(dialog, start).click()
      await expectMoving(page)
      await button(dialog, 'Close').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expectAtRest(page, 1500)
      expect(await detachedDraws(page)).toBe(0)
    })

    test(`${panel}: asking for less motion finishes it at once`, async ({ page }) => {
      needs3D(page)
      await trackPaints(page)
      const dialog = await openSheet(page)
      await openPanel(dialog, panel)
      await button(dialog, start).click()
      await expectMoving(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expectAtRest(page, 1500)
      // From here every change is one still picture.
      const before = await paints(page)
      await button(dialog, panel === DESK ? 'Phones' : 'Next fold')
        .or(button(dialog, 'First fold'))
        .first()
        .click()
      await expectAtRest(page, 1500)
      expect(await paints(page)).toBeGreaterThan(before)
    })
  }

  test('the crane stops within five seconds on a slow computer too', async ({ page }) => {
    needs3D(page)
    await trackPaints(page)
    await slowDown(page)
    const dialog = await openSheet(page)
    await openPanel(dialog, FOLDS)
    await expectShortBreeze(page)
  })

  test('a horizontal touch keeps turning the desk after the canvas gives up capture', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'touch through the DevTools protocol')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const dialog = await openSheet(page)
    await openPanel(dialog, DESK)
    const room = dialog.getByTestId('desk-room')
    await room.scrollIntoViewIfNeeded()
    const { x, y, width, height } = (await room.boundingBox())!
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove', part: number) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: [{ x: x + width * part, y: y + height / 2, id: 1 }],
      })
    await touch('touchStart', 0.1)
    await touch('touchMove', 0.2)
    await touch('touchMove', 0.3)
    const ring = button(room, 'The screen')
    const before = await centerOf(ring)
    await touch('touchMove', 0.8)
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(Math.abs((await centerOf(ring)).x - before.x)).toBeGreaterThan(10)
  })

  test('a finger scrolls past the desk without opening it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'touch through the DevTools protocol')
    await page.setViewportSize({ width: 390, height: 500 })
    const dialog = await openSheet(page)
    await openPanel(dialog, DESK)
    const room = dialog.getByTestId('desk-room')
    const { x } = await centerOf(room)
    const client = await page.context().newCDPSession(page)
    const top = () => dialog.evaluate((node) => node.getBoundingClientRect().top)
    const before = await top()
    await swipe(client, x, 380, -160)
    await expect.poll(top).toBeLessThan(before - 60)
    await expect(room).not.toHaveAttribute('data-entered')
  })
})

test.describe('sample tests', () => {
  const SWITCHES = ['Shrink the button', 'Fade the text', 'Remove the label']
  const PASSED = [
    'Text stands out, 7.4 to 1',
    'The box is called “Your email”',
    'Button fits a thumb, 44 tall',
  ]
  const FAILED = [
    'Text is too pale, 2.0 to 1',
    'The box has no name',
    'Button is too small, 24 tall',
  ]
  /** Which check each switch breaks. */
  const BREAKS = [2, 0, 1]

  const results = (dialog: Locator) => dialog.getByRole('list', { name: 'Results' })
  const run = async (dialog: Locator) => {
    await dialog.getByRole('button', { name: /^Run (the checks|them again)$/ }).click()
    await expect(results(dialog).getByRole('listitem')).toHaveCount(3)
  }

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('every mistake is measured, alone and combined', async ({ page }) => {
      const dialog = await openSheet(page)
      await openPanel(dialog, TESTS)
      const sample = dialog.getByTestId('sample-page')
      for (let mistakes = 0; mistakes < 8; mistakes++) {
        const expected = [...PASSED]
        for (const [index, name] of SWITCHES.entries()) {
          const on = Boolean(mistakes & (1 << index))
          const control = dialog.getByRole('switch', { name })
          if ((await control.getAttribute('aria-checked')) !== String(on)) {
            await control.click()
            // Old results would describe another page.
            await expect(results(dialog)).toHaveCount(0)
          }
          await expect(control).toHaveAttribute('aria-checked', String(on))
          if (on) expected[BREAKS[index]] = FAILED[BREAKS[index]]
        }
        await run(dialog)
        for (const [index, text] of expected.entries()) {
          await expect(results(dialog).getByRole('listitem').nth(index)).toContainText(text)
        }
        await expect(sample.locator('[data-result=failed]')).toHaveCount(mistakes ? 1 : 0)
        await expect(dialog.getByRole('status')).toContainText(
          mistakes ? 'checks passed. ' : 'All 3 checks passed.',
        )
      }
      // Any result can be shown on the page.
      await results(dialog).getByRole('button', { name: FAILED[2] }).click()
      await expect(sample.locator('[data-result=failed]')).toContainText('24')
    })
  })

  test('the scan reports as it goes, and a change or closing stops it', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const dialog = await openSheet(page)
    await openPanel(dialog, TESTS)
    await button(dialog, 'Run the checks').click()
    await expect(results(dialog).getByRole('listitem').first()).toBeVisible()
    await dialog.getByRole('switch', { name: SWITCHES[1] }).click()
    await expect(results(dialog)).toHaveCount(0)
    await page.waitForTimeout(1700)
    await expect(results(dialog)).toHaveCount(0)
    await run(dialog)
    await expect(results(dialog)).toContainText(FAILED[0])

    await button(dialog, 'Run them again').click()
    await button(dialog, 'Details').click()
    await expect(button(dialog, TESTS)).toBeFocused()
    await page.waitForTimeout(1700)
    expect(errors).toEqual([])
  })

  test('a slow computer scans just as fast', async ({ page }) => {
    await slowDown(page, 500)
    const dialog = await openSheet(page)
    await openPanel(dialog, TESTS)
    // Timed inside the page: 1.5 seconds, plus at most one picture
    const milliseconds = await button(dialog, 'Run the checks').evaluate(
      (node: HTMLButtonElement) =>
        new Promise<number>((done) => {
          const start = performance.now()
          node.click()
          const look = window.setInterval(() => {
            if (node.hasAttribute('aria-disabled')) return
            window.clearInterval(look)
            done(performance.now() - start)
          }, 20)
        }),
    )
    expect(milliseconds).toBeGreaterThan(1400)
    expect(milliseconds).toBeLessThan(2500)
    await expect(results(dialog).getByRole('listitem')).toHaveCount(3)
  })

  for (const width of [477, 390, 320]) {
    test(`twice the text still fits the sample and gets three results at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      const dialog = await openSheet(page)
      await openPanel(dialog, TESTS)
      const panels = dialog.locator('[data-open]')
      const sample = dialog.getByTestId('sample-page')
      const { height } = (await sample.boundingBox())!
      expect(Math.round(height)).toBe(278)
      await page.keyboard.press('Shift')
      await enlargeText(panels)
      /** How far the lowest and the widest thing in the sample stick out of it. */
      const sticksOut = () =>
        sample.evaluate((node) => {
          const edge = node.getBoundingClientRect()
          const parts = [...node.querySelectorAll('p, label, input, span, b')].map((part) =>
            part.getBoundingClientRect(),
          )
          return [
            Math.max(0, ...parts.map(({ bottom }) => bottom - edge.bottom)),
            Math.max(0, ...parts.map(({ right }) => right - edge.right)),
          ]
        })
      expect(await sticksOut()).toEqual([0, 0])
      await run(dialog)
      await expect(dialog.getByRole('status')).toContainText('3 checks passed')
      for (const result of await results(dialog).getByRole('button').all()) {
        await result.click()
        expect(await sticksOut()).toEqual([0, 0])
      }
      expect(await cutOff(panels)).toEqual([])
    })
  }

  test('the sample stays out of reach and sends nothing', async ({ page }) => {
    const requests: string[] = []
    const dialog = await openSheet(page)
    await openPanel(dialog, TESTS)
    page.on('request', (request) => requests.push(request.url()))
    const sample = dialog.getByTestId('sample-page')
    await expect(sample).toHaveAttribute('inert')
    const focused = await sample.locator('input').evaluate((box: HTMLInputElement) => {
      box.focus()
      return document.activeElement === box
    })
    expect(focused).toBe(false)
    await sample.getByText('Send', { exact: true }).click({ force: true })
    await run(dialog)
    expect(requests.filter((url) => url.includes('/api/'))).toEqual([])
  })
})
