import { expect, test, type Page } from '@playwright/test'
import { slowDown } from './helpers/paints'
import { cutOff, enlargeText, openPanel, tabKey } from './helpers/sheet'

test.describe('Experience Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/experience')
  })

  test('displays the page title and subtitle', async ({ page }) => {
    const hero = page.getByTestId('experience-hero')
    await expect(hero).toBeVisible()
    await expect(hero).toContainText('Experience')
    // The subtitle is typed in over ~1.5s; web-first assertions wait for it
    await expect(hero).toContainText('full stack development and team leadership')
  })

  test('shows all work experience entries', async ({ page }) => {
    const work = page.getByTestId('work-experience')
    for (const title of [
      'Frontend Developer Team Lead',
      'Senior Full Stack Developer',
      'Full Stack Developer & QA Engineer',
      'Software Development Engineer in Test',
    ]) {
      await expect(work).toContainText(title)
    }
  })

  test('shows companies with accent color', async ({ page }) => {
    const work = page.getByTestId('work-experience')
    for (const company of [
      'Juno Markets',
      'Beta Labs (Lane Crawford Joyce Group)',
      'The Hong Kong Jockey Club',
      'Pure Group',
    ]) {
      await expect(work).toContainText(company)
    }
  })

  test('displays education section with both degrees', async ({ page }) => {
    const education = page.getByTestId('education-section')
    for (const text of [
      'Education',
      'Bachelor of Business Administration (Hons), Business Analysis',
      'City University of Hong Kong',
      'Associate in Business, Hospitality Management (Distinction)',
      'PolyU Hong Kong Community College',
    ]) {
      await expect(education).toContainText(text)
    }
  })

  test('displays certifications section', async ({ page }) => {
    const certifications = page.getByTestId('certifications-section')
    for (const text of [
      'Certifications',
      'Meta React Native Specialization',
      'Automated Software Testing with Playwright',
      'Agile with Atlassian Jira',
    ]) {
      await expect(certifications).toContainText(text)
    }
  })

  test('shows updated resume content with detailed bullets', async ({ page }) => {
    const work = page.getByTestId('work-experience')
    await expect(work).toContainText('50K+ users')
    await expect(work).toContainText('page load from 3.5s to 0.7s')
    await expect(work).toContainText('9 microservices on AWS ECS')
  })
})

const HISTORY = ['work-experience', 'education-section', 'certifications-section']
const SUMMARY = 'Read the 10-second summary'
const ZOOM = 'Zoom from a pixel to the team'

const panel = (page: Page, id: 'reading-time' | 'zoom-story') => page.getByTestId(id)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

const belowNavbar = async (page: Page, id: 'reading-time' | 'zoom-story') => {
  const navbar = (await page.getByTestId('navbar').boundingBox())!
  const box = (await panel(page, id).boundingBox())!
  return box.y - (navbar.y + navbar.height)
}

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test.describe('the short résumé', () => {
  test('one click shows the main facts, and Full history brings everything back', async ({
    page,
  }) => {
    await page.goto('/experience')
    await button(page, SUMMARY).click()
    const summary = page.getByTestId('resume-summary')
    for (const fact of [
      'Led a 5-person frontend team.',
      'Introduced AI-assisted development and bug triage.',
      'Cut page load from 3.5s to 0.7s.',
      'Designed the architecture for 9 microservices and built one.',
    ]) {
      await expect(summary).toContainText(fact)
    }
    await expect(panel(page, 'reading-time')).toContainText('39 words, about 10 seconds to read')
    for (const id of HISTORY) await expect(page.getByTestId(id)).toBeHidden()

    await button(page, '30 seconds').click()
    await expect(summary).toContainText('January 2024 – December 2026')
    await expect(summary).toContainText('Automated about 80% of manual test cases.')
    // The words that leave, and the offsets of those that move, are gone once it settles
    await expect(summary.locator('[aria-hidden=true] > *')).toHaveCount(0)
    await expect
      .poll(() => summary.evaluate((node) => node.getAnimations({ subtree: true }).length))
      .toBe(0)

    await button(page, 'Full history').click()
    for (const id of HISTORY) await expect(page.getByTestId(id)).toBeVisible()
    await expect(
      page.getByTestId('work-experience').getByRole('heading', { level: 2 }),
    ).toHaveCount(5)
    await expect(
      page.getByTestId('education-section').getByRole('heading', { level: 3 }),
    ).toHaveCount(2)
    await expect(button(page, SUMMARY)).toBeFocused()
    await expect(button(page, SUMMARY)).toBeInViewport({ ratio: 1 })
  })

  test('changing the length mid-way ends on the last choice', async ({ page }) => {
    await page.goto('/experience')
    await button(page, SUMMARY).click()
    const summary = page.getByTestId('resume-summary')
    await expect(panel(page, 'reading-time')).toContainText('about 10 seconds to read')
    const short = await summary.innerText()
    const press = (name: string) =>
      button(page, name).evaluate((node: HTMLButtonElement) => node.click())
    for (const name of ['30 seconds', '10 seconds', '30 seconds', '10 seconds']) {
      await press(name)
      await page.waitForTimeout(90)
    }
    await expect(summary.locator('[aria-hidden=true] > *')).toHaveCount(0)
    await expect
      .poll(() => summary.evaluate((node) => node.getAnimations({ subtree: true }).length))
      .toBe(0)
    expect(await summary.innerText()).toBe(short)
    await expect(button(page, '10 seconds')).toHaveAttribute('aria-pressed', 'true')
  })

  test('leaving halfway stops every word that is still moving', async ({ page, isMobile }) => {
    const moving = () =>
      page.evaluate(() =>
        (window as unknown as { kept: Animation[] }).kept.map(({ playState }) => playState),
      )
    /** Keeps the animations themselves, because an element that is gone no longer lists them. */
    const start = () =>
      page.getByTestId('resume-summary').evaluate((node) => {
        const choice = [...document.querySelectorAll('button')].find(
          ({ textContent }) => textContent === '30 seconds',
        )
        choice!.click()
        const kept = node.getAnimations({ subtree: true })
        Object.assign(window, { kept })
        return kept.length
      })
    await page.goto('/experience')
    await button(page, SUMMARY).click()
    await expect(page.getByTestId('resume-summary')).toBeVisible()
    expect(await start()).toBeGreaterThan(10)
    await button(page, 'Close').evaluate((node: HTMLButtonElement) => node.click())
    await expect(page.getByTestId('resume-summary')).toHaveCount(0)
    expect(new Set(await moving())).toEqual(new Set(['idle']))

    if (isMobile) return
    await button(page, SUMMARY).click()
    await expect(page.getByTestId('resume-summary')).toBeVisible()
    expect(await start()).toBeGreaterThan(10)
    await page
      .getByRole('navigation')
      .getByRole('link', { name: 'Contact', exact: true })
      .first()
      .evaluate((node: HTMLAnchorElement) => node.click())
    await expect(page).toHaveURL(/\/contact$/)
    await expect(page.getByTestId('resume-summary')).toHaveCount(0)
    expect(new Set(await moving())).toEqual(new Set(['idle']))
  })

  test('the keyboard opens, changes and closes it', async ({ page, browserName }) => {
    const tab = tabKey(browserName)
    await page.goto('/experience')
    await button(page, SUMMARY).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('resume-summary')).toBeVisible()
    await expect(button(page, 'Résumé')).toBeFocused()
    await page.keyboard.press(tab)
    await expect(button(page, 'Close')).toBeFocused()
    await page.keyboard.press(tab)
    await page.keyboard.press(tab)
    await expect(button(page, '30 seconds')).toBeFocused()
    await page.keyboard.press(`Shift+${tab}`)
    await expect(button(page, '10 seconds')).toBeFocused()
    await page.keyboard.press(tab)
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('resume-summary')).toContainText('and coded daily')
    await button(page, 'Close').focus()
    await page.keyboard.press('Enter')
    await expect(button(page, SUMMARY)).toBeFocused()
    await expect(page.getByTestId('work-experience')).toBeVisible()
  })

  test('sections that come back can still be scrolled to and read', async ({ page }) => {
    await page.goto('/experience')
    await button(page, SUMMARY).click()
    await expect(page.getByTestId('resume-summary')).toBeVisible()
    await button(page, 'Close').click()
    const last = page.getByTestId('certifications-section').getByText('Agile with Atlassian Jira')
    await last.scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        last.evaluate((node) => {
          let opacity = 1
          for (let at: Element | null = node; at; at = at.parentElement)
            opacity *= Number(getComputedStyle(at).opacity)
          return opacity
        }),
      )
      .toBe(1)
  })
})

test.describe('from a pixel to the team', () => {
  const stop = (page: Page) => page.getByTestId('zoom-stop')
  const slider = (page: Page) => page.getByRole('slider')
  const STOPS = [
    'One pixel',
    'One letter',
    'One button',
    'One form',
    'One page',
    'Nine services',
    'Twelve apps',
    'Five people',
    'More than 20 people',
    '15 markets',
  ]

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('every stop is one key away and has its own caption', async ({ page }) => {
      await page.goto('/experience')
      await button(page, ZOOM).click()
      await expect(stop(page)).toContainText('One pixel')
      await slider(page).focus()
      for (const name of STOPS.slice(1)) {
        await page.keyboard.press('ArrowRight')
        await expect(stop(page)).toContainText(name)
        await expect(slider(page)).toHaveAttribute('aria-valuetext', name)
      }
      await page.keyboard.press('Home')
      await expect(stop(page)).toContainText('One pixel')
      await page.keyboard.press('End')
      await expect(stop(page)).toContainText('More than 50,000 people used those apps.')
      await button(page, 'Back to the pixel').click()
      await expect(stop(page)).toContainText('One pixel')
    })

    test('the shortcuts name what I designed, built and led', async ({ page }) => {
      await page.goto('/experience')
      await button(page, ZOOM).click()
      await button(page, 'System').click()
      await expect(stop(page)).toContainText(
        'I designed the architecture for nine services and built one of them.',
      )
      await button(page, 'Team').click()
      await expect(stop(page)).toContainText('I led a five-person frontend team')
      await button(page, 'Button').click()
      await expect(stop(page)).toContainText('One button')
      await expect(panel(page, 'zoom-story')).toContainText('The service map is a drawing.')
    })
  })

  test('dragging the slider rests on the nearest stop', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse only')
    await page.goto('/experience')
    await button(page, ZOOM).click()
    // Let the opening move finish first
    await expect(slider(page)).toHaveJSProperty('value', '2')
    const track = (await slider(page).boundingBox())!
    const x = (at: number) => track.x + 14 + (track.width - 28) * (at / 9)
    const y = track.y + track.height / 2
    await page.mouse.move(x(2), y)
    await page.mouse.down()
    await page.mouse.move(x(4), y, { steps: 4 })
    await page.mouse.move(x(6.3), y, { steps: 4 })
    await expect(stop(page)).toContainText('Twelve apps')
    await page.mouse.up()
    await expect(slider(page)).toHaveJSProperty('value', '6')
  })

  test('Zoom out never goes back to the start, however fast it is pressed', async ({ page }) => {
    await page.goto('/experience')
    await button(page, ZOOM).click()
    await button(page, 'Zoom out').evaluate((node: HTMLButtonElement) => {
      for (let i = 0; i < 12; i++) node.click()
    })
    await expect(stop(page)).toContainText('15 markets')
    await expect(slider(page)).toHaveJSProperty('value', '9')
    await expect(button(page, 'Back to the pixel')).toBeVisible()
  })

  test('a slow computer flies just as fast', async ({ page }) => {
    await slowDown(page)
    await page.goto('/experience')
    await button(page, ZOOM).click()
    await slider(page).focus()
    await page.keyboard.press('End')
    await expect(slider(page)).toHaveJSProperty('value', '9', { timeout: 5000 })
  })

  test('a long flight announces only the stop it ends at', async ({ page }) => {
    await page.goto('/experience')
    await button(page, ZOOM).click()
    await expect(slider(page)).toHaveJSProperty('value', '2')
    const heard = await panel(page, 'zoom-story').evaluateHandle((node) => {
      const said = { region: [] as string[], slider: [] as string[] }
      const add = (list: string[], text?: string | null) => {
        if (text && list.at(-1) !== text) list.push(text)
      }
      new MutationObserver(() => {
        add(said.region, node.querySelector('[role=status], [aria-live=polite]')?.textContent)
        add(said.slider, node.querySelector('[type=range]')?.getAttribute('aria-valuetext'))
      }).observe(node, { subtree: true, childList: true, characterData: true, attributes: true })
      return said
    })
    await slider(page).focus()
    await page.keyboard.press('End')
    await expect(slider(page)).toHaveJSProperty('value', '9')
    const { region, slider: values } = await heard.jsonValue()
    expect(region).toHaveLength(1)
    expect(region[0]).toMatch(/^15 markets.*More than 50,000 people used those apps/)
    expect(values).toEqual(['15 markets'])
  })

  test('it plays its first stops alone, unless the visitor takes over', async ({ page }) => {
    await page.goto('/experience')
    await button(page, ZOOM).click()
    await button(page, 'Team').click()
    await expect(stop(page)).toContainText('Five people')
    await page.waitForTimeout(1500)
    await expect(stop(page)).toContainText('Five people')
  })

  test('closing it leaves the list as it was', async ({ page }) => {
    await page.goto('/experience')
    await button(page, ZOOM).click()
    await expect(stop(page)).toBeVisible()
    expect(await belowNavbar(page, 'zoom-story')).toBeGreaterThanOrEqual(0)
    await button(page, 'Close').click()
    await expect(stop(page)).toHaveCount(0)
    await expect(button(page, ZOOM)).toBeFocused()
    await expect(button(page, ZOOM)).toBeInViewport({ ratio: 1 })
  })
})

for (const width of [477, 390, 320]) {
  test(`text at twice its size cuts nothing off at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const name of [SUMMARY, ZOOM]) {
      await page.goto('/experience')
      await openPanel(page, name)
      await page.keyboard.press('Shift')
      const panels = page.locator('[data-open]')
      await enlargeText(panels)
      await page.waitForTimeout(100)
      expect(await cutOff(panels), name).toEqual([])
    }
  })
}

test('both extras fit a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/experience')
  for (const [name, id] of [
    [ZOOM, 'zoom-story'],
    [SUMMARY, 'reading-time'],
  ] as const) {
    await button(page, name).click()
    await expect(panel(page, id).locator('[aria-busy]')).toHaveCount(0)
    expect(await sidewaysScroll(page), name).toBeLessThanOrEqual(0)
    const outside = await panel(page, id).evaluate((node) =>
      [...node.querySelectorAll('button, input, p, h2, h3')]
        .filter((child) => {
          const { left, right, width } = child.getBoundingClientRect()
          return width > 0 && (left < 0 || right > innerWidth)
        })
        .map((child) => child.textContent),
    )
    expect(outside, name).toEqual([])
    await button(page, 'Close').click()
  }
})

test('an extra that fails to load can be tried again or closed', async ({ page }) => {
  await page.goto('/experience')
  // The buttons are a download of their own
  await expect(button(page, SUMMARY)).toBeVisible()
  let blocked = true
  await page.route(/\/_next\/static\/chunks\//, (route) =>
    blocked ? route.abort() : route.continue(),
  )
  await button(page, SUMMARY).click()
  await expect(panel(page, 'reading-time').getByRole('alert')).toContainText('didn’t load')
  await button(page, 'Close').click()
  await expect(page.getByTestId('work-experience')).toBeVisible()
  await button(page, SUMMARY).click()
  await expect(button(page, 'Try again')).toBeVisible()
  blocked = false
  await button(page, 'Try again').click()
  await expect(page.getByTestId('resume-summary')).toBeVisible()
})

test('without JavaScript the whole history reads, with no dead buttons', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/experience')
  await expect(page.getByTestId('work-experience').getByRole('heading', { level: 2 })).toHaveCount(
    5,
  )
  await expect(page.getByText('Agile with Atlassian Jira')).toBeVisible()
  await expect(button(page, SUMMARY)).toBeHidden()
  await expect(button(page, ZOOM)).toBeHidden()
  await context.close()
})
