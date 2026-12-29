'use client'

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { clamp, ease, fitCanvas, mix, useReducedMotion } from '@/components/examples/demoKit'
import ui from '@/components/examples/exampleUi'
import PanelHead from '@/components/PanelHead'
import { tween } from '@/components/panelKit'
import { createZoomDrawing } from './zoomDrawing'
import styles from './ZoomStory.module.css'

const STOPS = [
  ['One pixel', 'Three tiny lights make every color on this screen.'],
  ['One letter', 'In-between blues soften its edges.'],
  ['One button', 'It is 44 pixels tall, so a thumb can hit it.'],
  ['One form', 'Three fields and a clear next step.'],
  ['One page', 'A sketch of the contact page on this site.'],
  [
    'Nine services',
    'At Juno Markets I designed the architecture for nine services and built one of them.',
  ],
  ['Twelve apps', 'With my team I maintained 10 web apps and 2 mobile apps.'],
  ['Five people', 'I led a five-person frontend team and wrote code every day.'],
  [
    'More than 20 people',
    'I ran sprint planning and delivery across product, design, backend and frontend.',
  ],
  ['15 markets', 'More than 50,000 people used those apps. One dot is about 50 of them.'],
]
const LAST = STOPS.length - 1
const SHORTCUTS = [
  { label: 'Button', stop: 2 },
  { label: 'System', stop: 5 },
  { label: 'Team', stop: 7 },
]

/** Ten stops from one pixel to 15 markets. The captions tell the story without the drawing too. */
export default function ZoomStory() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sliderRef = useRef<HTMLInputElement>(null)
  const paint = useRef<(() => void) | null>(null)
  const zoom = useRef(0)
  const goal = useRef(0)
  const dragging = useRef(false)
  const stopMoving = useRef<(() => void) | null>(null)
  const [stop, setStop] = useState(0)
  // Where it is heading. Screen readers hear this, not every stop on the way.
  const [aim, setAim] = useState(0)
  const [touched, setTouched] = useState(false)
  const reduced = useReducedMotion()

  const show = useCallback((value: number) => {
    zoom.current = clamp(value, 0, LAST)
    const slider = sliderRef.current
    if (slider) {
      slider.valueAsNumber = zoom.current
      slider.style.setProperty('--at', `${(zoom.current / LAST) * 100}%`)
    }
    setStop(Math.round(zoom.current))
    paint.current?.()
  }, [])

  const fly = useCallback(
    (to: number) => {
      const slider = sliderRef.current
      const from = zoom.current
      const distance = Math.abs(to - from)
      stopMoving.current?.()
      goal.current = to
      setAim(to)
      // Whole steps at rest, so assistive tech moves one stop at a time. Any value on the way.
      if (slider) slider.step = 'any'
      stopMoving.current = tween(
        distance && (420 + 520 * Math.sqrt(distance)) * (distance > 3 ? 1.35 : 1),
        (progress) => show(mix(from, to, ease.inOut(progress))),
        () => {
          if (slider) slider.step = '1'
        },
      )
    },
    [show],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const draw = createZoomDrawing()
    const surface = fitCanvas(canvas, (context, size) => draw(canvas, context, size, zoom.current))
    paint.current = surface.redraw
    return () => {
      paint.current = null
      stopMoving.current?.()
      surface.destroy()
    }
  }, [])

  // Shows what the drawing does, unless the visitor got there first.
  useEffect(() => {
    if (reduced || touched) return
    const timer = window.setTimeout(() => fly(2), 700)
    return () => window.clearTimeout(timer)
  }, [fly, reduced, touched])

  // The release may happen outside the slider, where only `change` reports it.
  useEffect(() => {
    const slider = sliderRef.current
    const release = () => {
      if (!dragging.current) return
      dragging.current = false
      fly(Math.round(zoom.current))
    }
    const events = ['pointerup', 'pointercancel', 'change']
    events.forEach((name) => slider?.addEventListener(name, release))
    return () => events.forEach((name) => slider?.removeEventListener(name, release))
  }, [fly])

  const go = (to: number) => {
    setTouched(true)
    fly(clamp(to, 0, LAST))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const to = {
      ArrowRight: goal.current + 1,
      ArrowUp: goal.current + 1,
      ArrowLeft: goal.current - 1,
      ArrowDown: goal.current - 1,
      PageUp: goal.current + 3,
      PageDown: goal.current - 3,
      Home: 0,
      End: LAST,
    }[event.key]
    if (to === undefined || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    go(to)
  }

  return (
    <>
      <PanelHead level='h3' title='Start at one pixel.'>
        Zoom out until you reach the people.
      </PanelHead>
      <canvas
        ref={canvasRef}
        className={styles.view}
        role='img'
        aria-label='A drawing that zooms out from one pixel to 15 markets'
      />
      <div className={styles.caption} data-testid='zoom-stop'>
        <strong>{STOPS[stop][0]}</strong>
        <span>{STOPS[stop][1]}</span>
      </div>
      <p className={styles.spoken} role='status'>
        {touched && STOPS[aim].join('. ')}
      </p>
      <input
        ref={sliderRef}
        type='range'
        className={styles.range}
        min={0}
        max={LAST}
        step={1}
        defaultValue={0}
        aria-label='Zoom, from one pixel to 15 markets'
        aria-valuetext={STOPS[aim][0]}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (event.button > 0) return
          setTouched(true)
          stopMoving.current?.()
          dragging.current = true
          event.currentTarget.step = 'any'
        }}
        onChange={(event) => {
          const value = event.currentTarget.valueAsNumber
          if (dragging.current) {
            show(value)
            setAim(Math.round(value))
          } else go(Math.round(value))
        }}
      />
      <div className={`${ui.bar} ${styles.actions}`}>
        <button
          type='button'
          className={`${ui.button} ${ui.primary}`}
          // Does what the label says, also while it is still on its way.
          onClick={() => go(stop === LAST ? 0 : goal.current + 1)}
        >
          {stop === LAST ? 'Back to the pixel' : 'Zoom out'}
        </button>
        {SHORTCUTS.map(({ label, stop: to }) => (
          <button key={label} type='button' className={ui.button} onClick={() => go(to)}>
            {label}
          </button>
        ))}
      </div>
      <p className={ui.note}>
        The service map is a drawing. The button, the services and the 12 apps are separate pieces
        of work.
      </p>
    </>
  )
}
