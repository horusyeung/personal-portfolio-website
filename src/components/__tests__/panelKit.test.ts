import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLoop, createSpring, tween } from '../panelKit'

/** A screen that shows a new picture every so many milliseconds. */
function screen(milliseconds: number) {
  let now = 5000
  let waiting: FrameRequestCallback[] = []
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => waiting.push(run))
  vi.stubGlobal('cancelAnimationFrame', () => (waiting = []))
  return {
    /** Shows pictures until nothing asks for one. Returns how long that took. */
    play() {
      const start = now
      while (waiting.length) {
        now += milliseconds
        const runs = waiting
        waiting = []
        runs.forEach((run) => run(now))
      }
      return now - start
    },
  }
}

describe('panelKit', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each([1000 / 120, 1000 / 60, 200, 500, 1000])(
    'a tween takes as long as it says with a picture every %d ms',
    (milliseconds) => {
      const steps: number[] = []
      const onDone = vi.fn()
      const { play } = screen(milliseconds)
      tween(1500, (progress) => steps.push(progress), onDone)
      const took = play()
      expect(took).toBeGreaterThanOrEqual(1500 - 0.001)
      expect(took).toBeLessThan(1500 + milliseconds)
      expect(steps.at(-1)).toBe(1)
      expect(onDone).toHaveBeenCalledTimes(1)
    },
  )

  it('a tween that is stopped never finishes', () => {
    const onDone = vi.fn()
    const { play } = screen(16)
    tween(1500, () => {}, onDone)()
    expect(play()).toBe(0)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('a spring gets no more than a quarter of a second at once, after a long break too', () => {
    const spring = createSpring(0, 15, 6.8)
    spring.to(1)
    const parts: number[] = []
    const { play } = screen(4000)
    createLoop((seconds) => {
      parts.push(seconds)
      return spring.step(seconds)
    }).start()
    play()
    expect(Math.max(...parts)).toBeLessThanOrEqual(0.25)
    expect(spring.value).toBe(1)
  })
})
