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

  test('leaving each example mid-animation leaves nothing behind', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/')
    for (const [id, action] of Object.entries(START)) {
      await openExample(page, id as ExampleId)
      await button(page, action).click()
      await page.getByTestId('example-next').click()
      await expect(page.getByTestId(`${id}-example`)).toHaveCount(0)
    }
    await expect(page.getByTestId('receipt-total')).toHaveText('€150.00')
    expect(errors).toEqual([])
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

  test('a finger that scrolls over the tower lights nothing', async ({ page }) => {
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
    // The browser cancels the pointer as soon as it takes the gesture over for scrolling.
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

  test('the longer walkthrough reaches both decisions and leads back', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await button(page, 'Follow the fix from Slack to code').click()
    const walkthrough = page.getByTestId('fix-walkthrough')
    await walkthrough.getByRole('button', { name: 'Review the fix' }).click()
    await expect(walkthrough).toHaveAttribute('data-phase', 'decide')
    await expect(walkthrough).toContainText('€150.00')
    await walkthrough.getByRole('button', { name: 'Ship it' }).click()
    await expect(walkthrough.getByRole('status')).toContainText('A €1.50 order would cost €150.00.')
    await walkthrough.getByRole('button', { name: 'Send it back' }).click()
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
    await demo.getByRole('button', { name: 'Turn off the window that is flickering red' }).click()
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

  test('drawing an H by hand restyles the name', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Draw an H' }).click()
    const pad = page.getByTestId('signature-pad')
    const canvas = pad.getByRole('img', { name: /^Drawing area/ })
    await canvas.scrollIntoViewIfNeeded()
    const { x, y, width, height } = (await canvas.boundingBox())!
    const at = (u: number, v: number) => [x + width * u, y + height * v] as const
    for (const [from, to] of [
      [at(0.4, 0.15), at(0.4, 0.8)],
      [at(0.6, 0.15), at(0.6, 0.8)],
      [at(0.4, 0.5), at(0.6, 0.5)],
    ]) {
      await page.mouse.move(...from)
      await page.mouse.down()
      await page.mouse.move(...to, { steps: 12 })
      await page.mouse.up()
    }
    await expect(pad).toHaveAttribute('data-strokes', '3')
    await expect(pad.getByRole('status')).toContainText('Upright')
  })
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
