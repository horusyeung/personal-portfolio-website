import { prefersReducedMotion } from './examples/demoKit'

/** How long a drawing may move on its own after it opens or is touched. */
export const AMBIENT_SECONDS = 4.5

/**
 * Times that movement by the clock. Adding up frames instead would stretch it to many times the
 * limit on a computer that draws only a few of them per second.
 */
export function createBreeze() {
  let since = performance.now()
  return {
    /** Seconds since it began, up to AMBIENT_SECONDS. */
    get age() {
      return Math.min(AMBIENT_SECONDS, (performance.now() - since) / 1000)
    },
    get over() {
      return this.age >= AMBIENT_SECONDS
    },
    begin() {
      since = performance.now()
    },
    end() {
      since = -Infinity
    },
  }
}

export type Spring = {
  readonly value: number
  readonly target: number
  /** Heads for a new value and keeps the current speed, unless given another one. */
  to: (target: number, velocity?: number) => void
  /** Stays exactly here: a hand is holding it. */
  hold: (value: number) => void
  /** Moves on by some seconds. Returns false once it rests at its target. */
  step: (seconds: number) => boolean
}

export function createSpring(start: number, stiffness: number, damping: number): Spring {
  let value = start
  let target = start
  let velocity = 0
  return {
    get value() {
      return value
    },
    get target() {
      return target
    },
    to(next, speed) {
      target = next
      if (speed !== undefined) velocity = speed
    },
    hold(next) {
      value = target = next
      velocity = 0
    },
    step(seconds) {
      const steps = Math.max(1, Math.ceil(seconds / 0.004))
      const part = seconds / steps
      for (let i = 0; i < steps; i++) {
        velocity += (-stiffness * (value - target) - damping * velocity) * part
        value += velocity * part
      }
      const span = Math.max(1, Math.abs(target))
      if (Math.abs(velocity) >= 0.002 * span || Math.abs(value - target) >= 0.0008 * span)
        return true
      value = target
      velocity = 0
      return false
    },
  }
}

/**
 * A press that ended where the panel could not see it: outside, before it became a drag and was
 * captured. Without this check the drawing would follow a mouse with no button held.
 */
export const letGoElsewhere = (event: { pointerType: string; buttons: number }) =>
  event.pointerType !== 'touch' && event.buttons === 0

/** A touch starts on a child. Its loss of capture bubbles when the parent takes over the drag. */
export const lostChildCapture = (event: Pick<Event, 'type' | 'target' | 'currentTarget'>) =>
  event.type === 'lostpointercapture' && event.target !== event.currentTarget

/**
 * A frame loop that sleeps as soon as `step` returns false, until it is started again. A slow
 * computer shows fewer pictures, not slower movement: `step` gets the time since the last one. For
 * springs and other physics that is at most a quarter of a second, because a longer leap would
 * throw them off. Whatever has a fixed duration adds up `passed`, which is never cut short.
 */
export function createLoop(step: (seconds: number, passed: number) => boolean) {
  let frame = 0
  let last = 0
  let first = true
  const tick = (now: number) => {
    // The first picture may carry a time from just before the start.
    const passed = Math.max(0, now - last) / 1000
    const seconds = first ? 1 / 60 : Math.min(0.25, passed)
    last = Math.max(last, now)
    first = false
    frame = step(seconds, passed) ? requestAnimationFrame(tick) : 0
  }
  return {
    start() {
      if (frame) return
      first = true
      last = performance.now()
      frame = requestAnimationFrame(tick)
    },
    stop() {
      cancelAnimationFrame(frame)
      frame = 0
    },
  }
}

/**
 * Drives `step` from 0 to 1 and returns a way to stop it. Home's `tween` slows down together with
 * the computer; this one takes as long as it says. Reduced motion goes straight to the end, even
 * mid-way.
 */
export function tween(milliseconds: number, step: (progress: number) => void, onDone?: () => void) {
  let elapsed = 0
  const advance = (_: number, passed: number) => {
    elapsed += passed * 1000
    const progress = prefersReducedMotion() ? 1 : Math.min(1, elapsed / milliseconds)
    step(progress)
    if (progress < 1) return true
    onDone?.()
    return false
  }
  const loop = createLoop(advance)
  if (prefersReducedMotion() || milliseconds <= 0) advance(0, Infinity)
  else loop.start()
  return loop.stop
}
