'use client'

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { clamp, mix, prefersReducedMotion, tween } from './demoKit'
import { focusInView } from './focusInView'
import ui from './exampleUi'
import styles from './AlarmExample.module.css'

const LIMIT = 0.6
const HEIGHT = 194
const BASE = HEIGHT * 0.78
const LIFT = HEIGHT * 0.66
const LIMIT_Y = BASE - LIMIT * LIFT
const BANNER_MS = 8000

const noise = (i: number) =>
  Math.sin(i * 1.7) * 3 + Math.sin(i * 0.63 + 2) * 5 + Math.sin(i * 3.1) * 2

/** An uneven line with one peak under the handle; the noise flattens out where the peak is. */
function trace(level: number, width: number, center: number) {
  const spread = 16 + width * 0.03
  const points = Math.max(1, Math.round(width / 14))
  return Array.from({ length: points + 1 }, (_, i) => {
    const x = (i / points) * width
    const bell = Math.exp(-(((x - center) / spread) ** 2) / 2)
    const y = BASE - level * LIFT * bell + noise(i) * (1 - bell)
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join('')
}

/** Push sample errors over the threshold and a practice alert goes off. */
export default function AlarmExample() {
  const [level, setLevel] = useState(0)
  const [peak, setPeak] = useState(0)
  const [width, setWidth] = useState(0)
  const [alerting, setAlerting] = useState(false)
  const graphRef = useRef<HTMLDivElement>(null)
  const gripRef = useRef<HTMLDivElement>(null)
  const bannerRef = useRef<HTMLDivElement>(null)
  const levelRef = useRef(0)
  // One alert per spike: it re-arms once the errors are clearly back under the line.
  const armed = useRef(true)
  const drag = useRef<{ id: number; y: number; level: number } | null>(null)
  const stopMove = useRef<(() => void) | null>(null)
  const alertTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const leaving = useRef<Animation | null>(null)
  const clipId = useId()
  const helpId = useId()

  useLayoutEffect(() => {
    const graph = graphRef.current
    if (!graph) return
    const measure = () => setWidth(graph.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(graph)
    return () => observer.disconnect()
  }, [])

  useEffect(
    () => () => {
      stopMove.current?.()
      clearTimeout(alertTimer.current)
      clearTimeout(hideTimer.current)
      leaving.current?.cancel()
    },
    [],
  )

  const hideAlert = () => {
    clearTimeout(hideTimer.current)
    const banner = bannerRef.current
    if (!banner) return
    if (banner.contains(document.activeElement)) focusInView(gripRef.current)
    if (prefersReducedMotion()) return setAlerting(false)
    leaving.current = banner.animate(
      [{ opacity: 1 }, { opacity: 0, transform: 'translateX(24px)' }],
      { duration: 200, fill: 'forwards' },
    )
    leaving.current.onfinish = () => setAlerting(false)
  }

  const closeAlert = () => {
    // A close by the visitor also drops an alert that is still on its way.
    clearTimeout(alertTimer.current)
    hideAlert()
  }

  const showAlert = () => {
    // The last alert may be on its way out. This one takes its place.
    leaving.current?.cancel()
    setAlerting(true)
    const hideLater = (wait: number) => {
      clearTimeout(hideTimer.current)
      hideTimer.current = setTimeout(() => {
        // Never take the alert away while someone is reading or about to close it.
        if (bannerRef.current?.matches(':hover, :focus-within')) hideLater(2000)
        else hideAlert()
      }, wait)
    }
    hideLater(BANNER_MS)
  }

  const moveTo = (value: number) => {
    const next = clamp(value)
    levelRef.current = next
    setLevel(next)
    if (next > LIMIT) {
      setPeak((highest) => Math.max(highest, next))
      if (armed.current) {
        armed.current = false
        clearTimeout(alertTimer.current)
        alertTimer.current = setTimeout(showAlert, 350)
      }
    } else if (next < LIMIT - 0.05) armed.current = true
  }

  const glideTo = (target: number, milliseconds: number, curve = (t: number) => t) => {
    stopMove.current?.()
    const from = levelRef.current
    stopMove.current = tween(milliseconds, (t) => moveTo(mix(from, target, curve(t))))
  }

  const over = level > LIMIT

  const onAction = () => {
    if (alerting) closeAlert()
    if (over) return glideTo(0, 480)
    stopMove.current?.()
    armed.current = true
    setPeak(0)
    moveTo(0)
    glideTo(0.9, 430)
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (drag.current || event.button > 0) return
    stopMove.current?.()
    drag.current = { id: event.pointerId, y: event.clientY, level: levelRef.current }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent) => {
    const start = drag.current
    if (start?.id === event.pointerId) moveTo(start.level + (start.y - event.clientY) / LIFT)
  }
  const onPointerEnd = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    glideTo(0, 900, (t) => 1 - (1 - t) ** 4)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const change = {
      ArrowUp: 0.1,
      ArrowRight: 0.1,
      ArrowDown: -0.1,
      ArrowLeft: -0.1,
      Home: -1,
      End: 1,
    }[event.key]
    if (change === undefined) return
    event.preventDefault()
    stopMove.current?.()
    // Whole steps, so ten presses reach the top exactly.
    moveTo(Math.round((levelRef.current + change) * 100) / 100)
  }

  const center = width * 0.62
  const line = trace(level, width, center)
  let state = 'idle'
  let reading = 'Below threshold'
  let action = 'Trigger spike'
  let help = 'Drag the handle above the line or trigger a spike. No message leaves this page.'
  if (over) {
    state = 'alarm'
    reading = 'Above threshold'
    action = 'Recover'
    help = 'The spike crossed the line. Watch for the practice alert, then lower the handle.'
  } else if (peak) {
    state = 'clear'
    reading = 'Back to normal'
    action = 'Test again'
    help =
      'The dashed line shows the peak that triggered the alert. The solid line shows the current level.'
  }

  return (
    <div className={styles.alarm} data-testid='alarm-example' data-state={state}>
      <p className={styles.lead}>
        I built and ran the AWS deployment pipeline, with CloudWatch alerts going to Slack. Try
        setting one off.
      </p>
      <div className={styles.graph} ref={graphRef}>
        <svg width='100%' height={HEIGHT} aria-hidden='true'>
          <clipPath id={clipId}>
            <rect width='100%' height={LIMIT_Y} />
          </clipPath>
          <line className={styles.limit} x2='100%' y1={LIMIT_Y} y2={LIMIT_Y} />
          {peak > 0 && <path className={styles.peak} d={trace(peak, width, center)} />}
          <path d={line} />
          <path className={styles.high} d={line} clipPath={`url(#${clipId})`} />
        </svg>
        <span className={styles.label} style={{ top: LIMIT_Y - 26 }} aria-hidden='true'>
          Alarm threshold
        </span>
        <div
          ref={gripRef}
          className={styles.grip}
          style={{ left: '62%', top: BASE - level * LIFT }}
          data-over={over || undefined}
          role='slider'
          tabIndex={0}
          aria-label='Simulated errors'
          aria-describedby={helpId}
          aria-orientation='vertical'
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(level * 100)}
          aria-valuetext={`${Math.round(level * 100)}, ${over ? 'over' : 'under'} the threshold`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className={styles.controls}>
        <div>
          <p className={styles.reading} role='status'>
            {reading}
          </p>
          <p className={styles.small}>Simulated errors</p>
        </div>
        <button type='button' className={`${ui.button} ${ui.primary}`} onClick={onAction}>
          {action}
        </button>
      </div>
      <p className={`${styles.small} ${styles.help}`} id={helpId}>
        {help}
      </p>
      <div role='status'>
        {alerting && (
          <div className={styles.banner} ref={bannerRef} data-testid='practice-alert'>
            <p>
              <strong>CloudWatch · Practice alert</strong>
              Errors crossed the threshold. No Slack message was sent.
            </p>
            <button type='button' aria-label='Close the practice alert' onClick={closeAlert}>
              <svg viewBox='0 0 20 20' aria-hidden='true'>
                <path d='M5.5 5.5l9 9m0-9l-9 9' />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
