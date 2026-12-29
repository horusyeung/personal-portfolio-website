import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  expectAtRest,
  expectMoving,
  expectShortBreeze,
  paints,
  slowDown,
  trackPaints,
} from './helpers/paints'
import { scrollEnds, swipe } from './helpers/scroll'
import { readQr } from './helpers/qr'
import { button, openPanel, outside } from './helpers/sheet'

const EMAIL = 'horusyeungg@gmail.com'
const CARD = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'N:Yeung;Horus;;;',
  'FN:Horus Yeung',
  'TITLE:Senior Full Stack Developer',
  `EMAIL:${EMAIL}`,
  'URL:https://www.horusyeung.com',
  'END:VCARD',
  '',
].join('\r\n')
const TAB = 'Take an email tab'
const DETAILS = 'Save my details'

type Copy = { text: string; during?: string }
type CopyWindow = Window & { copies: Copy[] }

/** Stands in for the clipboard, so no test touches the real one. */
const replaceClipboard = (page: Page, allowed = true) =>
  page.addInitScript((works) => {
    const view = window as unknown as CopyWindow
    view.copies = []
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          if (!works) throw new DOMException('Not allowed', 'NotAllowedError')
          view.copies.push({ text, during: window.event?.type })
        },
      },
    })
  }, allowed)
const copies = (page: Page) => page.evaluate(() => (window as unknown as CopyWindow).copies)

const extras = (page: Page) => page.getByTestId('email-extras')
const message = (page: Page) => extras(page).getByRole('status')

async function openExtra(page: Page, name: string) {
  await page.goto('/contact')
  await openPanel(extras(page), name)
}

/** The middle of a whole tab, in the viewport. The fourth of seven hangs in the middle. */
async function middleTab(page: Page) {
  const notice = page.getByTestId('notice')
  await notice.scrollIntoViewIfNeeded()
  const box = (await notice.boundingBox())!
  return { x: box.x + box.width / 2 + 2, y: box.y + 225 }
}

test.beforeEach(async ({ page }) => {
  // Nothing on this page may send anything during a test.
  await page.route('**/api/contact', (route) => route.abort())
})

test.describe('Beside the email address', () => {
  test('two buttons follow the email row and open in place', async ({ page }) => {
    await page.goto('/contact')
    const info = page.getByTestId('contact-info')
    await expect(info.locator(':scope > div').nth(0)).toContainText(EMAIL)
    await expect(info.locator(':scope > div').nth(1).getByTestId('email-extras')).toBeVisible()
    await expect(info.locator(':scope > div').nth(2)).toContainText('LinkedIn')
    await expect(extras(page).getByRole('button')).toHaveText([TAB, DETAILS])

    await openPanel(extras(page), TAB)
    await expect(button(extras(page), 'Email')).toBeFocused()
    await openPanel(extras(page), 'Contact card')
    await expect(page.getByRole('heading', { name: 'Keep my details.' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Take a tab.' })).toHaveCount(0)
    await expect(info.getByRole('link', { name: EMAIL })).toHaveAttribute('href', `mailto:${EMAIL}`)
    await button(extras(page), 'Close').click()
    await expect(button(extras(page), DETAILS)).toBeFocused()
  })

  test('both panels fit a 320px screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await openExtra(page, TAB)
    expect(await outside(extras(page))).toEqual([])
    await openPanel(extras(page), 'Contact card')
    await button(extras(page), 'Show QR code').click()
    expect(await outside(extras(page))).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  })

  test('a panel that fails to load leaves the email link and the form', async ({ page }) => {
    await page.goto('/contact')
    await expect(button(extras(page), TAB)).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.route('**/_next/static/**', (route) => route.abort())
    await button(extras(page), TAB).click()
    await expect(extras(page).getByRole('alert')).toContainText('didn’t load')
    await expect(page.getByRole('link', { name: EMAIL })).toBeVisible()
    await expect(page.getByLabel(/^Name/)).toBeEditable()
    await page.unroute('**/_next/static/**')
    await button(extras(page), 'Close').click()
    await expect(button(extras(page), TAB)).toBeFocused()
  })

  test('without JavaScript there are no dead buttons, and the jump link works', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
      viewport: { width: 390, height: 700 },
    })
    const page = await context.newPage()
    await page.goto('/contact')
    await expect(page.getByRole('link', { name: EMAIL })).toBeVisible()
    for (const name of [TAB, DETAILS]) await expect(button(page, name)).toHaveCount(0)
    await page.getByRole('link', { name: 'Jump to the message form' }).click()
    await expect(page).toHaveURL(/#message-form$/)
    await expect(page.getByRole('heading', { name: 'Send a Message' })).toBeInViewport()
    await context.close()
  })
})

test.describe('Take an email tab', () => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`the button copies the address with ${reducedMotion} motion`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion })
      await replaceClipboard(page)
      await openExtra(page, TAB)
      const copy = button(extras(page), 'Copy email')
      const putBack = button(extras(page), 'Put the tabs back')
      await expect(putBack).toHaveAttribute('aria-disabled', 'true')
      expect(await copies(page)).toEqual([])

      await copy.focus()
      await page.keyboard.press('Enter')
      await expect(message(page)).toHaveText('Copied. It’s ready to paste.')
      expect(await copies(page)).toEqual([{ text: EMAIL, during: 'click' }])
      await expect(copy).toBeFocused()
      await expect(page.getByTestId('notice')).toHaveAttribute('data-torn')

      await putBack.focus()
      await page.keyboard.press('Enter')
      await expect(putBack).toBeFocused()
      await expect(putBack).toHaveAttribute('aria-disabled', 'true')
      await expect(message(page)).toBeEmpty()
      await expect(page.getByTestId('notice')).not.toHaveAttribute('data-torn')
      expect(await copies(page)).toHaveLength(1)
    })
  }

  test('it still copies after the last tab is gone', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await replaceClipboard(page)
    await openExtra(page, TAB)
    for (let count = 1; count <= 13; count++) {
      await button(extras(page), 'Copy email').click()
      await expect.poll(async () => (await copies(page)).length).toBe(count)
      await expect(message(page)).toHaveText('Copied. It’s ready to paste.')
    }
    await expect(page.getByTestId('notice')).toHaveAttribute('data-torn')
  })

  test('a narrower notice can lose the only torn tab', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await replaceClipboard(page)
    await openExtra(page, TAB)
    const notice = page.getByTestId('notice')
    const putBack = button(extras(page), 'Put the tabs back')
    const resize = (width: number) =>
      notice.evaluate((node, pixels) => {
        node.style.width = `${pixels}px`
        window.dispatchEvent(new Event('resize'))
      }, width)
    // Tear off the last of nine 40px tabs, then shrink the notice to seven.
    await resize(440)
    const { x, y } = await middleTab(page)
    await page.mouse.move(x + 160, y)
    await page.mouse.down()
    await page.mouse.move(x + 160, y + 95)
    await expect(notice).toHaveAttribute('data-torn')
    await page.mouse.up()
    await expect(message(page)).toHaveText('Copied. It’s ready to paste.')
    await resize(390)
    await expect(putBack).toHaveAttribute('aria-disabled', 'true')
    await expect(notice).not.toHaveAttribute('data-torn')
    expect(await copies(page)).toHaveLength(1)
  })

  test('a tab copies once it is torn off and let go, not before', async ({ page }) => {
    await replaceClipboard(page)
    await openExtra(page, TAB)
    const notice = page.getByTestId('notice')
    const { x, y } = await middleTab(page)

    // A short pull springs back.
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 25, { steps: 4 })
    await page.waitForTimeout(150)
    await page.mouse.up()
    await expect(notice).not.toHaveAttribute('data-torn')

    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 10, y + 95, { steps: 8 })
    await expect(notice).toHaveAttribute('data-torn')
    expect(await copies(page)).toEqual([])
    await page.mouse.up()
    await expect(message(page)).toHaveText('Copied. It’s ready to paste.')
    // Safari refuses a copy outside the press or the release itself.
    expect(await copies(page)).toEqual([{ text: EMAIL, during: 'pointerup' }])

    // Moving the torn piece around is not another copy.
    const box = (await notice.boundingBox())!
    await expect
      .poll(async () => {
        await page.mouse.move(box.x + box.width / 2 - 42, box.y + 305)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width / 2 - 20, box.y + 290, { steps: 3 })
        await page.mouse.up()
        return (await copies(page)).length
      })
      .toBe(1)
  })

  test('a blocked copy says so and selects the address', async ({ page }) => {
    await replaceClipboard(page, false)
    await openExtra(page, TAB)
    await button(extras(page), 'Copy email').click()
    await expect(message(page)).toContainText('I selected the address for you')
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(EMAIL)
  })

  test('a finger scrolls past the notice, pulls a tab down, or changes its mind', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'touch through the DevTools protocol')
    await page.setViewportSize({ width: 390, height: 640 })
    await replaceClipboard(page)
    await openExtra(page, TAB)
    const client = await page.context().newCDPSession(page)
    const notice = page.getByTestId('notice')
    const scroll = () => page.evaluate(() => Math.round(scrollY))
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', y?: number) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x, y }] : [] })
    const pull = async (from: number) => {
      await touch('touchStart', from)
      // A finger that pulls takes hold first. One that scrolls is already moving.
      await page.waitForTimeout(180)
      for (let step = 1; step <= 10; step++) {
        await touch('touchMove', from + step * 10)
        await page.waitForTimeout(16)
      }
      await expect(notice).toHaveAttribute('data-torn')
    }

    let { x, y } = await middleTab(page)
    const before = await scroll()
    await swipe(client, x, y, -150)
    await expect.poll(scroll).toBeGreaterThan(before + 60)
    await expect(notice).not.toHaveAttribute('data-torn')
    await scrollEnds(page)

    await notice.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    ;({ x, y } = await middleTab(page))
    const below = await scroll()
    await swipe(client, x, y, 150)
    await expect.poll(scroll).toBeLessThan(below - 60)
    await expect(notice).not.toHaveAttribute('data-torn')
    expect(await copies(page)).toEqual([])
    await scrollEnds(page)

    await notice.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    ;({ x, y } = await middleTab(page))
    const held = await scroll()
    await pull(y)
    await touch('touchCancel')
    await expect(notice).not.toHaveAttribute('data-torn')
    expect(await copies(page)).toEqual([])

    await pull(y)
    expect(await copies(page)).toEqual([])
    await touch('touchEnd')
    await expect(message(page)).toHaveText('Copied. It’s ready to paste.')
    expect(await copies(page)).toEqual([{ text: EMAIL, during: 'pointerup' }])
    expect(await scroll()).toBe(held)
  })
})

/** Reads the code from the pixels on the canvas, or nothing while it is not finished. */
async function scan(code: Locator) {
  const rows = await code.evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const { width } = canvas
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, width)
    const size = 53 + 8
    const unit = Math.floor(width / size)
    const inset = Math.round((width - unit * size) / 2)
    const dark = (row: number, column: number) => {
      const x = inset + Math.floor((column + 4.5) * unit)
      const y = inset + Math.floor((row + 4.5) * unit)
      const [red, , , alpha] = data.slice((y * width + x) * 4)
      return alpha === 255 && red < 40 ? true : alpha === 255 && red > 215 ? false : null
    }
    // One extra module all round: the quiet zone has to be white.
    return Array.from({ length: 55 }, (_, y) =>
      Array.from({ length: 55 }, (_, x) => dark(y - 1, x - 1)),
    )
  })
  if (rows.flat().includes(null)) return ''
  const border = [...rows[0], ...rows[54], ...rows.map((row) => row[0]), ...rows.map((r) => r[54])]
  if (border.includes(true)) return ''
  return readQr(rows.slice(1, 54).map((row) => row.slice(1, 54) as boolean[]))
}

test.describe('Save my details', () => {
  test('the file and the code hold the same public details', async ({ page }) => {
    await openExtra(page, DETAILS)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button(extras(page), 'Save contact').click(),
    ])
    expect(download.suggestedFilename()).toBe('horus-yeung.vcf')
    const file = await readFile(await download.path(), 'utf8')
    expect(file).toBe(CARD)
    await expect(message(page)).toHaveText('Open the file to add me to your contacts.')

    const code = extras(page).getByRole('img', { name: 'QR code with my contact details' })
    await expect(code).toHaveCount(0)
    await button(extras(page), 'Show QR code').click()
    await expect(button(extras(page), 'Hide QR code')).toHaveAttribute('aria-expanded', 'true')
    await expect(message(page)).toBeEmpty()
    await expect.poll(() => scan(code)).toBe(file)

    await button(extras(page), 'Hide QR code').click()
    await expect(code).toHaveCount(0)
    await expect(button(extras(page), 'Show QR code')).toHaveAttribute('aria-expanded', 'false')
  })

  test('with less motion the code is there at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await trackPaints(page)
    await openExtra(page, DETAILS)
    await expectAtRest(page, 1500)
    await button(extras(page), 'Show QR code').click()
    expect(await scan(extras(page).getByRole('img', { name: /^QR code/ }))).toBe(CARD)
  })

  test('the card leans towards a mouse and lies flat for a camera', async ({ page }) => {
    await openExtra(page, DETAILS)
    const card = page.getByTestId('contact-card')
    const turn = () =>
      card.evaluate((node) => (node as HTMLElement).style.getPropertyValue('--turn-y'))
    await card.scrollIntoViewIfNeeded()
    await scrollEnds(page)
    await card.hover({ position: { x: 30, y: 60 } })
    await expect.poll(turn).toMatch(/^-\d/)
    await button(extras(page), 'Show QR code').click()
    expect(await turn()).toBe('')
    await card.hover({ position: { x: 40, y: 70 } })
    expect(await turn()).toBe('')
  })
})

test.describe('Their movement', () => {
  for (const [name, start] of [
    [TAB, 'Copy email'],
    [DETAILS, 'Show QR code'],
  ]) {
    test(`${name}: it comes to rest, and closing halfway leaves nothing running`, async ({
      page,
    }) => {
      await replaceClipboard(page)
      await trackPaints(page)
      await openExtra(page, name)
      await expect.poll(() => paints(page)).toBeGreaterThan(0)
      await expectAtRest(page)
      await button(extras(page), start).click()
      await expectMoving(page)
      await button(extras(page), 'Close').click()
      await expectAtRest(page, 1500)
    })

    test(`${name}: it stops within five seconds on a slow computer too`, async ({ page }) => {
      await trackPaints(page)
      await slowDown(page)
      await openExtra(page, name)
      await expectShortBreeze(page)
    })

    test(`${name}: asking for less motion finishes it at once`, async ({ page }) => {
      await replaceClipboard(page)
      await trackPaints(page)
      await openExtra(page, name)
      await button(extras(page), start).click()
      await expectMoving(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expectAtRest(page, 1500)
      if (name === TAB) await expect(page.getByTestId('notice')).toHaveAttribute('data-torn')
      else expect(await scan(extras(page).getByRole('img', { name: /^QR code/ }))).toBe(CARD)
    })
  }

  test('leaving the page halfway leaves nothing running', async ({ page }) => {
    await trackPaints(page)
    await page.goto('/experience')
    await page.evaluate(() => Object.assign(window, { sameDocument: true }))
    await page.getByRole('link', { name: 'Contact' }).last().click()
    await expect(page).toHaveURL(/\/contact$/)
    await openPanel(extras(page), DETAILS)
    await button(extras(page), 'Show QR code').click()
    await page.goBack()
    await expect(page).toHaveURL(/\/experience$/)
    await expectAtRest(page, 1500)
    expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true)
  })
})

test.describe('The message form', () => {
  test('keeps its draft and its own status beside the extras', async ({ page }) => {
    const sent: unknown[] = []
    await page.route('**/api/contact', (route) => {
      sent.push(route.request().postDataJSON())
      return route.fulfill({ json: { success: true } })
    })
    await replaceClipboard(page)
    await page.goto('/contact')
    const form = page.getByTestId('contact-form')
    await form.getByLabel(/^Name/).fill('Ada')
    await form.getByLabel(/^Email/).fill('ada@example.com')
    await form.getByLabel(/^Message/).fill('A draft that has to survive.')

    await openPanel(extras(page), TAB)
    await button(extras(page), 'Copy email').click()
    await expect(message(page)).toHaveText('Copied. It’s ready to paste.')
    const formStatus = page.locator('[role=status][aria-atomic=true]')
    await expect(formStatus).toBeEmpty()
    await openPanel(extras(page), 'Contact card')
    await button(extras(page), 'Close').click()
    await expect(form.getByLabel(/^Message/)).toHaveValue('A draft that has to survive.')
    expect(sent).toEqual([])

    await openPanel(extras(page), TAB)
    await form.getByRole('button', { name: 'Send Message' }).click()
    await expect(formStatus).toContainText('Message sent')
    await expect(message(page)).toBeEmpty()
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      name: 'Ada',
      email: 'ada@example.com',
      message: 'A draft that has to survive.',
    })
  })

  test('a phone can jump straight to it', async ({ page, isMobile }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/contact')
    await expect(button(extras(page), TAB)).toBeVisible()
    await page.getByLabel(/^Name/).fill('Ada')
    const jump = page.getByRole('link', { name: 'Jump to the message form' })
    await jump.focus()
    await page.keyboard.press('Enter')
    const title = page.getByRole('heading', { name: 'Send a Message' })
    await expect(title).toBeFocused()
    await expect(title).toHaveCSS('opacity', '1')
    const expectBelowMenuBar = async () => {
      await scrollEnds(page)
      const top = await page
        .locator('#message-form')
        .evaluate((node) => node.getBoundingClientRect().top)
      expect(Math.abs(top - 70)).toBeLessThan(1.5)
    }
    await expectBelowMenuBar()
    await expect(page).toHaveURL(/\/contact$/)
    await expect(page.getByLabel(/^Name/)).toHaveValue('Ada')
    if (!isMobile) {
      await page.keyboard.press('Tab')
      await expect(page.getByLabel(/^Name/)).toBeFocused()
    }

    // Pressed while the page is still scrolling, it ends at the same place.
    for (const wait of [80, 200]) {
      await page.evaluate(async (ms) => {
        scrollTo({ top: 0, behavior: 'instant' })
        await new Promise((done) => requestAnimationFrame(done))
        scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
        await new Promise((done) => setTimeout(done, ms))
        document.querySelector<HTMLElement>('a[href="#message-form"]')!.click()
      }, wait)
      await expectBelowMenuBar()
    }

    // For as long as the form comes after the contact rows, not beside them.
    await page.setViewportSize({ width: 1024, height: 700 })
    await expect(jump).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 700 })
    await expect(jump).toBeHidden()
  })
})
