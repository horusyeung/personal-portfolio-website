import { expect, type Locator, type Page } from '@playwright/test'

/** The one project whose sheet explains how it works. */
export const SITE = 'personal-portfolio-website'

export const button = (within: Page | Locator, name: string) =>
  within.getByRole('button', { name, exact: true })
export const sheet = (page: Page, name = SITE) => page.getByRole('dialog', { name, exact: true })

export async function openSheet(page: Page, name = SITE) {
  await page.goto(`/open-source?project=${name}`)
  // Only the way in: it needs the page's scripts, which a crowded machine is slow to run.
  await expect(sheet(page, name)).toBeVisible({ timeout: 15000 })
  return sheet(page, name)
}

export async function openPanel(within: Page | Locator, name: string) {
  await button(within, name).click()
  await expect(within.locator('[aria-busy]')).toHaveCount(0)
}

/**
 * The key that reaches every control. Safari on a Mac needs Option for that, unless "Press Tab to
 * highlight each item" is turned on.
 */
export const tabKey = (browserName: string) =>
  browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'

/** Doubles the text, as a browser set to larger text does. */
export const enlargeText = (area: Locator) =>
  area.evaluate((node) => {
    const parts = [node, ...node.querySelectorAll<HTMLElement>('*')] as HTMLElement[]
    const sizes = parts.map((part) => {
      const { fontSize, lineHeight } = getComputedStyle(part)
      return [parseFloat(fontSize), parseFloat(lineHeight)]
    })
    parts.forEach((part, index) => {
      if (!part.style) return
      const [size, line] = sizes[index]
      part.style.fontSize = `${size * 2}px`
      if (line) part.style.lineHeight = `${line * 2}px`
    })
  })

/** Controls that a box around them cuts off, or whose focus ring it cuts off. */
export const cutOff = (area: Locator) =>
  area.evaluate((node) =>
    [...node.querySelectorAll<HTMLElement>('button, a, input')]
      .filter((control) => {
        if (!control.offsetWidth || control.closest('[inert]')) return false
        control.focus({ preventScroll: true })
        const { outlineWidth, outlineOffset, outlineStyle } = getComputedStyle(control)
        const ring =
          outlineStyle === 'none'
            ? 0
            : Math.max(0, parseFloat(outlineWidth) + parseFloat(outlineOffset))
        const box = control.getBoundingClientRect()
        for (let at = control.parentElement; at; at = at.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(at)
          const edge = at.getBoundingClientRect()
          const outX = box.left - ring < edge.left - 0.6 || box.right + ring > edge.right + 0.6
          const outY = box.top - ring < edge.top - 0.6 || box.bottom + ring > edge.bottom + 0.6
          // What scrolls can be brought into view.
          if (/auto|scroll/.test(overflowX + overflowY)) return outX && overflowX !== 'visible'
          if ((overflowX !== 'visible' && outX) || (overflowY !== 'visible' && outY)) return true
        }
        return box.left - ring < 0 || box.right + ring > innerWidth
      })
      .map((control) => control.getAttribute('aria-label') ?? control.textContent),
  )

/** Anything a visitor uses or reads that sticks out of the screen. */
export const outside = (area: Locator) =>
  area.evaluate((node) =>
    [...node.querySelectorAll('button, a, p, h2, h3, h4, input, label')]
      .filter((child) => {
        const { left, right, width } = child.getBoundingClientRect()
        return width > 0 && (left < 0 || right > innerWidth)
      })
      .map((child) => child.textContent),
  )
