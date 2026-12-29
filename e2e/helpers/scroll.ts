import { expect, type CDPSession, type Page } from '@playwright/test'

/**
 * Moves a finger up (negative) or down the screen, so the browser itself decides whether it scrolls.
 * Chrome's own `Input.synthesizeScrollGesture` would be shorter, but it does nothing in the Linux
 * image that CI uses.
 */
export async function swipe(client: CDPSession, x: number, y: number, distance: number) {
  const touch = (type: 'touchStart' | 'touchMove', part: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [{ x, y: y + distance * part, id: 1 }],
    })
  // Already moving when it lands, unlike a finger that takes hold of something
  await Promise.all([touch('touchStart', 0), touch('touchMove', 0.15)])
  for (let step = 1; step <= 10; step++) {
    await touch('touchMove', 0.15 + step * 0.085)
    await new Promise((done) => setTimeout(done, 16))
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** Waits until the page stands still. Until then, things move away from under the mouse. */
export async function scrollEnds(page: Page) {
  let last = -1
  await expect
    .poll(
      async () => {
        const before = last
        last = await page.evaluate(() => scrollY)
        return last === before
      },
      { intervals: [150] },
    )
    .toBe(true)
}
