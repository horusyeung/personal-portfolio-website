/** What moves the page, or is about to. A key comes before the first movement it causes. */
const SIGNS = ['scroll', 'wheel', 'touchmove', 'pointerdown', 'keydown'] as const
const STILL_MS = 200

/** Runs once, when nothing has moved the page for a moment. Returns a way to call it off. */
export function whenStill(run: () => void) {
  let timer = 0
  let frame = 0
  const stop = () => {
    window.clearTimeout(timer)
    window.cancelAnimationFrame(frame)
    SIGNS.forEach((sign) => window.removeEventListener(sign, wait, true))
  }
  const wait = () => {
    window.clearTimeout(timer)
    window.cancelAnimationFrame(frame)
    timer = window.setTimeout(() => {
      // A slow computer reports a scroll only with its next picture.
      frame = window.requestAnimationFrame(() => {
        stop()
        run()
      })
    }, STILL_MS)
  }
  SIGNS.forEach((sign) => window.addEventListener(sign, wait, { capture: true, passive: true }))
  wait()
  return stop
}
