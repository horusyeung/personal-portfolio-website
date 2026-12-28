'use client'

import { useEffect, useRef } from 'react'
import styles from './HyGreeting.module.css'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const STRETCH_MS = 520
const WAVE_MS = 560
const RETURN_AT_MS = 1500
const TOTAL_MS = 1900
/** How long the still "hey" stays on screen when motion is reduced */
const STILL_MS = 1300

/** One automatic greeting per page load; returning to Home does not repeat it. */
let greeted = false

type GreetingParts = {
  button: HTMLButtonElement
  group: SVGGElement
  e: SVGPathElement
  y: SVGPathElement
}

/** Stretches "hy" into "hey". Everything is drawn inside a fixed box, so the name never moves. */
function attachGreeting({ button, group, e, y }: GreetingParts) {
  const reduced = window.matchMedia(REDUCED_MOTION)
  const listeners = new AbortController()
  const { signal } = listeners
  let frame = 0
  let timer = 0
  let amount = 0
  let press: { id: number; x: number; y: number; from: number; dragging: boolean } | null = null

  const draw = (open: number, wave = 0) => {
    amount = open
    group.setAttribute('transform', `translate(${-12.5 * open} 0)`)
    y.setAttribute('transform', `translate(${25 * open} 0) rotate(${wave} 46 42)`)
    e.setAttribute('transform', `translate(${32.5 + 12.5 * open} 36.2) scale(${0.4 + open * 0.6})`)
    e.style.opacity = String(Math.min(1, Math.max(0, (open - 0.35) * 3)))
    e.style.strokeDashoffset = String(Math.max(0, 1 - open))
  }
  const pause = () => {
    cancelAnimationFrame(frame)
    window.clearTimeout(timer)
  }
  const rest = () => {
    pause()
    amount = 0
    group.removeAttribute('transform')
    y.removeAttribute('transform')
    e.removeAttribute('transform')
    e.style.opacity = '0'
    button.dataset.greeting = 'rest'
  }
  const replay = () => {
    if (press?.dragging) return
    pause()
    button.dataset.greeting = 'playing'
    if (reduced.matches) {
      draw(1)
      timer = window.setTimeout(rest, STILL_MS)
      return
    }
    const from = amount
    const start = performance.now()
    const tick = (now: number) => {
      greeted = true
      const ms = Math.max(0, now - start)
      if (ms >= TOTAL_MS) return rest()
      if (ms < STRETCH_MS) {
        const t = ms / STRETCH_MS
        draw(1 - (1 - from) * Math.exp(-6.5 * t) * Math.cos(9 * t))
      } else if (ms < RETURN_AT_MS) {
        const t = Math.min(1, (ms - STRETCH_MS) / WAVE_MS)
        draw(1, 10 * Math.sin(4 * Math.PI * t) * (1 - t))
      } else {
        const t = (ms - RETURN_AT_MS) / (TOTAL_MS - RETURN_AT_MS)
        draw(1 - t * t * (3 - 2 * t))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  button.addEventListener('click', replay, { signal })
  button.addEventListener(
    'pointerenter',
    (event) => {
      if (event.pointerType === 'mouse' && !event.buttons) replay()
    },
    { signal },
  )
  button.addEventListener(
    'focus',
    () => {
      if (button.matches(':focus-visible')) replay()
    },
    { signal },
  )
  reduced.addEventListener('change', rest, { signal })

  // Leave taps, keyboard activation, modified clicks and vertical scrolling alone.
  button.addEventListener(
    'pointerdown',
    (event) => {
      const modified = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
      if (!event.isPrimary || event.button || modified || reduced.matches) return
      press = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        from: amount,
        dragging: false,
      }
      button.setPointerCapture(event.pointerId)
    },
    { signal },
  )
  button.addEventListener(
    'pointermove',
    (event) => {
      if (!press || press.id !== event.pointerId || reduced.matches) return
      const dx = event.clientX - press.x
      if (!press.dragging) {
        const dy = Math.abs(event.clientY - press.y)
        if (dy > 5 && dy > Math.abs(dx)) {
          press = null
          button.releasePointerCapture(event.pointerId)
          return
        }
        if (Math.abs(dx) < 5) return
      }
      press.dragging = true
      pause()
      button.dataset.greeting = 'dragging'
      draw(Math.max(0, Math.min(1.12, press.from + dx / (button.offsetHeight * 0.42))))
    },
    { signal },
  )
  const release = (event: PointerEvent) => {
    if (!press || press.id !== event.pointerId) return
    const { dragging } = press
    press = null
    if (!dragging) return
    if (event.type !== 'pointerup') return rest()
    // The browser sends a click after a drag; it must not greet a second time.
    const ignoreDragClick = (click: MouseEvent) => {
      if (!click.detail) return
      click.preventDefault()
      click.stopImmediatePropagation()
    }
    button.addEventListener('click', ignoreDragClick, { capture: true, once: true, signal })
    window.setTimeout(() => button.removeEventListener('click', ignoreDragClick, true), 0)
    replay()
  }
  button.addEventListener('pointerup', release, { signal })
  button.addEventListener('pointercancel', release, { signal })
  button.addEventListener('lostpointercapture', release, { signal })

  // A slow page that already revealed itself stays still (see src/lib/intro.ts).
  const settled = document.documentElement.classList.contains('intro-skip')
  if (!greeted && !reduced.matches && !settled) replay()

  return () => {
    listeners.abort()
    rest()
  }
}

/** The site's mark as a small hello: pull the blue y, tap, hover or focus to spell "hey". */
export default function HyGreeting() {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const groupRef = useRef<SVGGElement>(null)
  const eRef = useRef<SVGPathElement>(null)
  const yRef = useRef<SVGPathElement>(null)

  useEffect(() => {
    const button = buttonRef.current
    const group = groupRef.current
    const e = eRef.current
    const y = yRef.current
    if (!button || !group || !e || !y) return
    return attachGreeting({ button, group, e, y })
  }, [])

  return (
    <button
      ref={buttonRef}
      type='button'
      className={styles.greeting}
      aria-label='Turn hy into hey'
      title='Pull the blue y or tap to say hey'
      data-testid='hero-greeting'
      data-greeting='rest'
    >
      <svg viewBox='-12 6 88 52' aria-hidden='true' focusable='false'>
        <g ref={groupRef}>
          <path d='M12 15v32m0-13c0-14 16-14 16 0v13' />
          <path
            ref={eRef}
            className={styles.e}
            d='M-7.5 .6H7.5C7.5 -13.6 -7.5 -13.6 -7.5 .6C-7.5 12 3.2 13.2 7.2 7.3'
            pathLength={1}
            style={{ opacity: 0 }}
          />
          <path ref={yRef} className={styles.y} d='m37 26 9 16 9-16M46 42l-4 8c-2 4-6 5-10 3' />
        </g>
      </svg>
    </button>
  )
}
