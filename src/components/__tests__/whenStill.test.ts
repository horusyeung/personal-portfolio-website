import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { whenStill } from '../whenStill'

describe('whenStill', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs once, soon after nothing moves', () => {
    const run = vi.fn()
    whenStill(run)
    vi.advanceTimersByTime(150)
    expect(run).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(run).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(1000)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it.each(['keydown', 'scroll', 'wheel', 'touchmove', 'pointerdown'])(
    'waits for the end of what a %s starts',
    (sign) => {
      const run = vi.fn()
      whenStill(run)
      for (let i = 0; i < 6; i++) {
        vi.advanceTimersByTime(190)
        window.dispatchEvent(new Event(sign))
      }
      expect(run).not.toHaveBeenCalled()
      vi.advanceTimersByTime(250)
      expect(run).toHaveBeenCalledTimes(1)
    },
  )

  it('sees a scroll that is reported with the very next picture', () => {
    const run = vi.fn()
    whenStill(run)
    vi.advanceTimersByTime(200)
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(100)
    expect(run).not.toHaveBeenCalled()
    vi.advanceTimersByTime(150)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('can be called off', () => {
    const run = vi.fn()
    whenStill(run)()
    vi.advanceTimersByTime(1000)
    expect(run).not.toHaveBeenCalled()
  })
})
