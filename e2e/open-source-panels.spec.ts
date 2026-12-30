import { expect, test, type Locator, type Page } from '@playwright/test'
import { sourceExcerpts } from '../src/app/open-source/sourceExcerpts'
import { repositoryTrees, TREE_SIZES } from '../src/app/open-source/treeData'
import { githubProjects } from '../src/content/projects'
import {
  expectAtRest,
  expectMoving,
  expectShortBreeze,
  paints,
  slowDown,
  trackPaints,
} from './helpers/paints'
import { scrollEnds, swipe } from './helpers/scroll'
import {
  SITE,
  button,
  cutOff,
  enlargeText,
  openPanel,
  openSheet,
  outside,
  sheet,
  tabKey,
} from './helpers/sheet'

const FILES = 'Explore the files'
const TREES = 'Explore the trees'

const gallery = (page: Page) => page.getByTestId('gallery-trees')
const plant = (within: Page | Locator, label: string) =>
  within.getByRole('group', { name: 'Repositories' }).getByRole('button', { name: label })

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test.describe('trees', () => {
  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('touches on neighboring crowns select the right project in a sheet', async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'touch input')
      const dialog = await openSheet(page)
      await openPanel(dialog, TREES)
      for (const label of ['This site', 'Mobile', 'Full-stack']) {
        await plant(dialog, label).tap()
        await button(dialog, 'Tree').tap()
      }
      const canvas = dialog.locator('canvas')
      await canvas.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const box = (await canvas.boundingBox())!
      for (const [i, x] of [0.21, 0.44, 0.64, 0.86].entries()) {
        await page.touchscreen.tap(box.x + box.width * x, box.y + box.height - 210)
        await expect(plant(dialog, repositoryTrees[i].label)).toHaveAttribute(
          'aria-pressed',
          'true',
        )
      }
    })

    test('every plant and size opens its own example at a fixed commit', async ({ page }) => {
      await page.goto('/open-source')
      await openPanel(page, TREES)
      const example = gallery(page).getByTestId('tree-example')
      const links = new Set<string>()
      for (const tree of repositoryTrees) {
        await plant(gallery(page), tree.label).click()
        await expect(example.getByRole('heading', { name: tree.slug })).toBeVisible()
        for (const [size, name] of TREE_SIZES.entries()) {
          await button(gallery(page), name).click()
          await expect(example).toContainText(tree.examples[size].summary)
          const link = gallery(page).getByRole('link', { name: /^Open / })
          const href = (await link.getAttribute('href'))!
          expect(href).toMatch(
            new RegExp(`^https://github\\.com/horusyeung/${tree.slug}/blob/[0-9a-f]{40}/.+#`),
          )
          await expect(link).toHaveAttribute('rel', /noopener/)
          links.add(href)
        }
      }
      expect(links.size).toBe(12)
    })

    test('nothing moves by itself', async ({ page }) => {
      await trackPaints(page)
      await page.goto('/open-source')
      await openPanel(page, TREES)
      await expect.poll(() => paints(page)).toBeGreaterThan(0)
      await button(gallery(page), 'Seed').click()
      await expectAtRest(page, 3000)
    })
  })

  test('the list has the same twelve links and works without the picture', async ({ page }) => {
    await page.goto('/open-source')
    await openPanel(page, TREES)
    // By keyboard, because Safari does not focus a button when it is clicked
    await button(gallery(page), 'Show as a list').focus()
    await page.keyboard.press('Enter')
    await expect(gallery(page).locator('canvas')).toHaveCount(0)
    const links = gallery(page).getByRole('table').getByRole('link')
    await expect(links).toHaveCount(12)
    const hrefs = await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')))
    expect(new Set(hrefs).size).toBe(12)
    expect(hrefs).toContain(
      'https://github.com/horusyeung/react-native-starter/blob/f21cd8176eff4f85069ffba3f9638c1b80649965/src/components/Button.tsx#L33-L52',
    )
    await expect(button(gallery(page), 'Show the garden')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(gallery(page).locator('canvas')).toBeVisible()
  })

  test('a finger grows a seed, shrinks the tree and scrolls through the gap', async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(!isMobile || browserName !== 'chromium', 'touch swipes use the DevTools protocol')
    await page.goto('/open-source')
    await openPanel(page, TREES)
    const canvas = gallery(page).locator('canvas')
    await expect(canvas).toBeVisible()
    await scrollEnds(page)
    const client = await page.context().newCDPSession(page)
    const scroll = () => page.evaluate(() => scrollY)
    const before = await scroll()
    const box = (await canvas.boundingBox())!
    const x = box.x + box.width * 0.64
    const soil = box.y + box.height - 104
    const mobile = plant(gallery(page), 'Mobile')

    await swipe(client, x, soil + 24, -190)
    await expect(mobile).toHaveAccessibleName('Mobile, Spacing')
    await expect(mobile).toHaveAttribute('aria-pressed', 'true')
    expect(await scroll()).toBe(before)

    await swipe(client, x, soil - 100, 110)
    await expect(mobile).toHaveAccessibleName('Mobile, Button')
    expect(await scroll()).toBe(before)

    // The same upward swipe between trunks still moves the page.
    await swipe(client, box.x + box.width * 0.54, soil - 12, -150)
    await expect.poll(scroll).toBeGreaterThan(before + 60)
    await expect(mobile).toHaveAccessibleName('Mobile, Button')
  })

  test('dragging a name grows its plant to the nearest size', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse only')
    await page.goto('/open-source')
    await openPanel(page, TREES)
    const mobile = plant(gallery(page), 'Mobile')
    await expect(mobile).toHaveAccessibleName('Mobile, Tabs')
    const box = (await mobile.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 60, { steps: 4 })
    await expect(mobile).toHaveAccessibleName('Mobile, Button')
    await page.mouse.move(x, y - 190, { steps: 6 })
    await expect(mobile).toHaveAccessibleName('Mobile, Spacing')
    await page.mouse.up()
    await expect(mobile).toHaveAttribute('aria-pressed', 'true')
    await expect(button(gallery(page), 'Tree')).toHaveAttribute('aria-pressed', 'true')
    await expect(gallery(page).getByTestId('tree-example')).toContainText(
      'The layout draws from six spacing values',
    )
  })

  test('choosing a size with the keyboard takes over a drag', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse only')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await trackPaints(page)
    await page.goto('/open-source')
    await openPanel(page, TREES)
    const mobile = plant(gallery(page), 'Mobile')
    await mobile.hover()
    const box = (await mobile.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.down()
    await page.mouse.move(x, y - 70, { steps: 5 })
    await expect(mobile).toHaveAccessibleName('Mobile, Button')
    const seed = button(gallery(page), 'Seed')
    await seed.focus()
    await page.keyboard.press('Enter')
    await expect(mobile).toHaveAccessibleName('Mobile, Tabs')
    await page.mouse.move(x, y - 180, { steps: 4 })
    await page.mouse.up()
    await expect(seed).toHaveAttribute('aria-pressed', 'true')
    await expect(mobile).toHaveAccessibleName('Mobile, Tabs')

    // The next drag starts at the drawn height, which should also be Seed.
    await expectAtRest(page)
    await mobile.hover()
    await page.mouse.down()
    await page.mouse.move(x, y - 12, { steps: 3 })
    await page.mouse.up()
    await expect(mobile).toHaveAccessibleName('Mobile, Tabs')
  })

  test('a press let go somewhere else does not hold on to the plant', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'mouse only')
    await page.goto('/open-source')
    await openPanel(page, TREES)
    const mobile = plant(gallery(page), 'Mobile')
    const box = (await mobile.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 150)
    await page.mouse.up()
    await page.mouse.move(x, y)
    await page.mouse.move(x, y - 70, { steps: 6 })
    await expect(mobile).toHaveAccessibleName('Mobile, Tabs')
    await mobile.click()
    await expect(mobile).toHaveAttribute('aria-pressed', 'true')
  })

  test('showing the list during a drag leaves no plant in the hand', async ({ page }) => {
    await page.goto('/open-source')
    await openPanel(page, TREES)
    const mobile = plant(gallery(page), 'Mobile')
    const guides = plant(gallery(page), 'Guides')
    for (const reach of [60, 2]) {
      await guides.hover()
      const box = (await guides.boundingBox())!
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      await page.mouse.down()
      await page.mouse.move(x, y - reach, { steps: 4 })
      await button(gallery(page), 'Show as a list').focus()
      await page.keyboard.press('Enter')
      await expect(gallery(page).getByRole('table')).toBeVisible()
      await page.mouse.up()
      await button(gallery(page), 'Show the garden').focus()
      await page.keyboard.press('Enter')
      await mobile.focus()
      await page.keyboard.press('Enter')
      await expect(mobile).toHaveAttribute('aria-pressed', 'true')
      await guides.focus()
      await page.keyboard.press('Enter')
      await expect(guides).toHaveAttribute('aria-pressed', 'true')
    }
  })

  test('the garden comes to rest and stops for good when it closes', async ({ page }) => {
    await trackPaints(page)
    await page.goto('/open-source')
    await openPanel(page, TREES)
    await expectMoving(page)
    await expectAtRest(page)
    await button(gallery(page), 'Sapling').click()
    await expectMoving(page)
    await button(gallery(page), 'Close').click()
    await expect(button(gallery(page), TREES)).toBeFocused()
    await expectAtRest(page, 2000)
  })

  test('the garden stops within five seconds on a slow computer too', async ({ page }) => {
    await trackPaints(page)
    await slowDown(page)
    await page.goto('/open-source')
    await openPanel(page, TREES)
    await expectShortBreeze(page)
  })

  test('asking for less motion settles a garden that is still moving', async ({ page }) => {
    await trackPaints(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/open-source')
    await openPanel(page, TREES)
    await button(gallery(page), 'Seed').click()
    await expectMoving(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expectAtRest(page, 1500)
  })
})

test.describe('project sheets', () => {
  test('only this site explains how it works, the others have just their tree', async ({
    page,
  }) => {
    for (const { name } of githubProjects) {
      const dialog = await openSheet(page, name)
      const own = name === SITE
      await expect(button(dialog, TREES)).toHaveCount(1)
      await expect(button(dialog, FILES)).toHaveCount(own ? 1 : 0)
      await expect(dialog.getByText('How this site works')).toHaveCount(own ? 1 : 0)
      await openPanel(dialog, TREES)
      await expect(dialog.getByTestId('tree-example').getByRole('heading')).toHaveText(name)
    }
  })

  test('an open panel keeps GitHub and Close at hand, and leaves the history alone', async ({
    page,
  }) => {
    await page.goto('/open-source')
    await button(page, `Details for ${SITE}`).click()
    const dialog = sheet(page)
    await expect(dialog).toBeVisible()
    const state = () => page.evaluate(() => [location.href, history.length, scrollY].join(' '))
    const before = await state()
    for (const [open, tab] of [
      [FILES, 'Files'],
      ['Trees', 'Trees'],
      ['Desk', 'Desk'],
      ['Folds', 'Folds'],
      ['Tests', 'Tests'],
      ['Files', 'Files'],
    ]) {
      await openPanel(dialog, open)
      await expect(button(dialog, tab)).toHaveAttribute('aria-expanded', 'true')
      await expect(dialog.locator('[aria-expanded=true]')).toHaveCount(1)
      const repository = dialog.getByRole('link', { name: 'GitHub', exact: true })
      await expect(repository).toHaveAttribute('href', `https://github.com/horusyeung/${SITE}`)
      await expect(repository).toBeInViewport({ ratio: 1 })
      await expect(dialog.locator(`a[href="https://github.com/horusyeung/${SITE}"]`)).toHaveCount(1)
      await expect(button(dialog, 'Close')).toBeInViewport({ ratio: 1 })
      expect(await state()).toBe(before)
    }

    await button(dialog, 'Details').click()
    await expect(button(dialog, FILES)).toBeFocused()
    await expect(dialog).toContainText(githubProjects[1].description)
    await expect(dialog.getByRole('link', { name: 'View on GitHub' })).toBeVisible()

    await openPanel(dialog, TREES)
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(button(page, `Details for ${SITE}`)).toBeFocused()
    await page.goForward()
    await expect(sheet(page)).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'View on GitHub' })).toBeVisible()
  })

  test('the keyboard stays in the sheet, and Escape closes an excerpt before the sheet', async ({
    page,
    browserName,
  }) => {
    const tab = tabKey(browserName)
    const dialog = await openSheet(page)
    await button(dialog, FILES).focus()
    await page.keyboard.press('Enter')
    await expect(button(dialog, 'Files')).toBeFocused()
    await button(dialog, 'Show source excerpt').focus()
    await page.keyboard.press('Enter')
    await expect(button(dialog, 'Close the excerpt')).toBeFocused()
    // All the way round, in both directions
    for (const key of [tab, `Shift+${tab}`]) {
      const visited = new Set<string>()
      for (let i = 0; i < 26; i++) {
        await page.keyboard.press(key)
        const at = await page.evaluate(() => {
          const { activeElement } = document
          if (!activeElement?.closest('[role=dialog]'))
            return `outside: ${activeElement?.outerHTML}`
          return activeElement.getAttribute('aria-label') ?? activeElement.textContent
        })
        expect(at).not.toContain('outside: ')
        visited.add(at)
      }
      for (const name of ['Close', 'Files', 'Details', 'Next file', 'Hide source excerpt'])
        expect(visited, key).toContain(name)
    }
    await button(dialog, 'Next file').focus()
    await page.keyboard.press('Escape')
    await expect(dialog.getByRole('region', { name: 'Code' })).toHaveCount(0)
    await expect(button(dialog, 'Show source excerpt')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(button(page, `Details for ${SITE}`)).toBeFocused()
  })

  test('closing the sheet while a plant grows leaves nothing running', async ({ page }) => {
    await trackPaints(page)
    const dialog = await openSheet(page)
    await openPanel(dialog, TREES)
    await button(dialog, 'Tree').click()
    await expectMoving(page)
    await button(dialog, 'Close').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expectAtRest(page, 2500)
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  })
})

test('an excerpt that is still growing already shows its line and its Close button', async ({
  page,
}) => {
  test.slow()
  await page.setViewportSize({ width: 320, height: 420 })
  const dialog = await openSheet(page)
  await openPanel(dialog, FILES)
  const close = button(dialog, 'Close the excerpt')
  for (const { topic, files } of sourceExcerpts) {
    await button(dialog, topic).click()
    for (const { role } of files) {
      await button(dialog, role).click()
      await button(dialog, 'Show source excerpt').click()
      const [top, bottom, height] = await dialog
        .getByRole('region', { name: 'Code' })
        .evaluate(async (code) => {
          const card = code.parentElement!
          await Promise.allSettled(card.getAnimations().map(({ finished }) => finished))
          const edge = code.getBoundingClientRect().top
          const line = code.querySelector('mark')!.getBoundingClientRect()
          return [line.top - edge, line.bottom - edge, code.clientHeight]
        })
      expect(top, `${topic}, ${role}`).toBeGreaterThanOrEqual(0)
      expect(bottom, `${topic}, ${role}`).toBeLessThanOrEqual(height)
      await expect(close).toBeFocused()
      await expect(close).toBeInViewport({ ratio: 1 })
      await button(dialog, 'Hide source excerpt').click()
    }
  }
})

test.describe('files', () => {
  test.use({ reducedMotion: 'reduce' })

  test('all fifteen files show their own excerpt and highlight', async ({ page }) => {
    const dialog = await openSheet(page)
    await openPanel(dialog, FILES)
    await button(dialog, 'Show source excerpt').click()
    const code = dialog.getByRole('region', { name: 'Code' })
    for (const { topic, files } of sourceExcerpts) {
      await button(dialog, topic).click()
      for (const file of files) {
        await button(dialog, file.role).click()
        const folder = file.file.slice(0, file.file.lastIndexOf('/') + 1)
        await expect(dialog.getByTestId('source-file').locator('small')).toHaveText(folder)
        await expect(dialog.getByTestId('source-file')).toContainText(file.summary)
        await expect(dialog.getByText(`Source snapshot · Line ${file.highlight}`)).toBeVisible()
        await expect(code.locator('code')).toHaveCount(12)
        const mark = file.lines[file.highlight - file.start].trim()
        await expect(code.locator('mark')).toHaveText(mark)
        await expect(code.locator('mark')).toBeInViewport()
      }
    }
  })

  test('a press let go outside the fan does not hold on to the papers', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'mouse only')
    const dialog = await openSheet(page)
    await openPanel(dialog, FILES)
    const front = dialog.locator('[data-front]')
    const fan = (await front.locator('..').boundingBox())!
    const box = (await front.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, fan.y - 12, { steps: 5 })
    await page.mouse.up()
    await page.mouse.move(x, y)
    await page.mouse.move(x + 90, y, { steps: 5 })
    await expect(dialog.locator('[data-dragging]')).toHaveCount(0)
    await page.mouse.click(x, y)
    await expect(button(dialog, 'Hide source excerpt')).toBeVisible()
    await expect(dialog.getByTestId('source-file').locator('strong')).toHaveText('route.ts')
  })

  test('another feature or an excerpt during a drag leaves no paper in the hand', async ({
    page,
  }) => {
    const dialog = await openSheet(page)
    await openPanel(dialog, FILES)
    const front = dialog.locator('[data-front]')
    const code = dialog.getByRole('region', { name: 'Code' })
    const topics = dialog.getByRole('group', { name: 'Feature' }).getByRole('button')
    const dragAnd = async (control: Locator) => {
      await front.hover()
      const box = (await front.boundingBox())!
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      await page.mouse.down()
      await page.mouse.move(x - 40, y, { steps: 4 })
      await control.focus()
      await page.keyboard.press('Enter')
      // Let go somewhere else, where the fan does not see it
      const title = (await dialog
        .getByRole('heading', { name: 'The living repository' })
        .boundingBox())!
      await page.mouse.move(title.x + title.width / 2, title.y + title.height / 2)
      await page.mouse.up()
    }
    await dragAnd(topics.nth(1))
    await expect(topics.nth(1)).toHaveAttribute('aria-pressed', 'true')
    await front.click()
    await expect(code).toBeVisible()
    await button(dialog, 'Hide source excerpt').click()

    await dragAnd(button(dialog, 'Show source excerpt'))
    await expect(code).toBeVisible()
    await button(dialog, 'Hide source excerpt').click()
    await expect(dialog.locator('[data-dragging]')).toHaveCount(0)
    await front.click()
    await expect(code).toBeVisible()
  })

  test('previous and next go round, and the paper itself opens the excerpt', async ({ page }) => {
    const dialog = await openSheet(page)
    await openPanel(dialog, FILES)
    const name = dialog.getByTestId('source-file').locator('strong')
    await expect(name).toHaveText('route.ts')
    for (const next of ['site.ts', 'contact.spec.ts', 'page.tsx', 'contact.ts', 'route.ts']) {
      await button(dialog, 'Next file').click()
      await expect(name).toHaveText(next)
    }
    await button(dialog, 'Previous file').click()
    await expect(name).toHaveText('contact.ts')
    await dialog.locator('[data-front]').click()
    await expect(button(dialog, 'Close the excerpt')).toBeFocused()
    await button(dialog, 'Hide source excerpt').click()
    await expect(button(dialog, 'Show source excerpt')).toBeFocused()
  })

  test('dragging the papers sideways changes the file without opening it', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'mouse only')
    const dialog = await openSheet(page)
    await openPanel(dialog, FILES)
    const front = (await dialog.locator('[data-front]').boundingBox())!
    const [x, y] = [front.x + front.width / 2, front.y + front.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 180, y, { steps: 6 })
    await page.mouse.up()
    await expect(dialog.getByTestId('source-file').locator('strong')).toHaveText('site.ts')
    await expect(dialog.getByRole('region', { name: 'Code' })).toHaveCount(0)
  })
})

test('every panel fits a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/open-source')
  await openPanel(page, TREES)
  expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(await outside(gallery(page))).toEqual([])
  await button(gallery(page), 'Show as a list').click()
  expect(await outside(gallery(page))).toEqual([])

  const dialog = await openSheet(page)
  for (const name of [
    FILES,
    TREES,
    'Explore my desk',
    'Six design choices',
    'Test a sample page',
  ]) {
    await openPanel(dialog, name)
    expect(await outside(dialog), name).toEqual([])
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth), name).toBe(0)
    await button(dialog, 'Details').click()
  }
})

for (const width of [477, 390, 320]) {
  test(`text at twice its size cuts nothing off at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    const dialog = await openSheet(page)
    for (const name of [
      FILES,
      TREES,
      'Explore my desk',
      'Six design choices',
      'Test a sample page',
    ]) {
      await openPanel(dialog, name)
      if (name === FILES) await button(dialog, 'Show source excerpt').click()
      const panels = dialog.locator('[data-open]')
      // At its normal size, the tabs stay in one row.
      const rows = () =>
        panels.evaluate(
          (node) =>
            new Set(
              [...node.firstElementChild!.children].map((tab) => tab.getBoundingClientRect().top),
            ).size,
        )
      expect(await rows(), name).toBe(1)
      // Makes the browser draw focus rings
      await page.keyboard.press('Shift')
      await enlargeText(panels)
      await page.waitForTimeout(100)
      expect(await cutOff(panels), name).toEqual([])
      await page.reload()
      await expect(sheet(page)).toBeVisible({ timeout: 15000 })
    }
  })
}

test('a panel that fails to load leaves the sheet working', async ({ page }) => {
  const dialog = await openSheet(page)
  await page.waitForLoadState('networkidle')
  let blocked = true
  await page.route(/\/_next\/static\/chunks\//, (route) =>
    blocked ? route.abort() : route.continue(),
  )
  await button(dialog, FILES).click()
  await expect(dialog.getByRole('alert')).toContainText('didn’t load')
  await expect(dialog.getByRole('link', { name: 'GitHub', exact: true })).toBeVisible()
  blocked = false
  await button(dialog, 'Try again').click()
  await expect(dialog.getByRole('heading', { name: 'The living repository' })).toBeVisible()
  await button(dialog, 'Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('without JavaScript the gallery reads, with no dead button for the trees', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/open-source')
  await expect(page.getByTestId('project-gallery').locator('article')).toHaveCount(4)
  await expect(button(page, TREES)).toBeHidden()
  await context.close()
})
