'use client'

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import ui from '@/components/examples/exampleUi'
import { focusInView } from '@/components/examples/focusInView'
import { letGoElsewhere, lostChildCapture } from '@/components/panelKit'
import { createDesk, type DeskStop, type DeskView } from './deskView'
import { useGraphics } from './useGraphics'
import styles from './Desk.module.css'

const STORIES: { name: string; ring: string; title: string; text: string; view: DeskStop }[] = [
  {
    name: 'Screen',
    ring: 'The screen',
    title: '3.5 seconds to 0.7.',
    text: 'I moved Phrase translations for 12 languages into the build. Pages no longer had to fetch them when someone opened the app.',
    view: { at: [0, 0.34, -0.16], yaw: -4, pitch: 9, distance: 1.34 },
  },
  {
    name: 'Notebook',
    ring: 'The notebook',
    title: '1.5 weeks to 3–4 days.',
    text: 'I brought four admin portals into one Turborepo with shared packages. New developers got up to speed faster, and duplicate code fell from about 60% to 15%.',
    view: { at: [0.46, 0.03, 0.12], yaw: -34, pitch: 36, distance: 1.18 },
  },
  {
    name: 'Phones',
    ring: 'The two phones',
    title: 'Two mobile apps. Ten web apps.',
    text: 'My team and I maintained apps used by over 50,000 people in 15 markets. I owned the App Store and Google Play releases.',
    view: { at: [-0.44, 0.1, 0.1], yaw: 32, pitch: 17, distance: 1.12 },
  },
]

type Drag = {
  pointer: number
  x: number
  y: number
  moved: boolean
  last: { x: number; y: number; time: number }
  speed: { x: number; y: number }
}

/** An illustrated desk. The three stories are also plain buttons, with or without the picture. */
export default function Desk() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ringRefs = useRef<(HTMLButtonElement | null)[]>([])
  const storyButtons = useRef<(HTMLButtonElement | null)[]>([])
  const desk = useRef<DeskView | null>(null)
  const drag = useRef<Drag | null>(null)
  const [explored, setExplored] = useState(false)
  const [chosen, setChosen] = useState(-1)
  const [graphics, loseGraphics] = useGraphics(() => storyButtons.current[Math.max(0, chosen)])
  const entered = explored || !graphics
  const story = STORIES[chosen]

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const stop = () => {
      desk.current?.destroy()
      desk.current = null
    }
    desk.current = createDesk(
      canvas,
      STORIES.map(({ view: stop }) => stop),
      ringRefs.current.filter((ring) => ring !== null),
      () => {
        loseGraphics()
        stop()
      },
    )
    return stop
  }, [loseGraphics])

  const enter = () => {
    desk.current?.enter()
    setExplored(true)
  }
  const visit = (index: number) => {
    enter()
    desk.current?.visit(index)
    setChosen(index)
  }
  /** Rings can overlap as the desk turns. A press counts for the one with the closest middle. */
  const pressRing = (event: ReactMouseEvent, index: number) => {
    const distances = ringRefs.current.map((ring) => {
      if (!ring || ring.hidden) return Infinity
      const { left, top, width, height } = ring.getBoundingClientRect()
      return Math.hypot(left + width / 2 - event.clientX, top + height / 2 - event.clientY)
    })
    // The keyboard presses exactly the ring that has the focus.
    const pressed = event.detail ? distances.indexOf(Math.min(...distances)) : index
    if (chosen === pressed) leave()
    else visit(pressed)
  }
  const leave = () => {
    const button = storyButtons.current[chosen]
    desk.current?.leave()
    flushSync(() => setChosen(-1))
    focusInView(button)
  }

  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.button > 0 || drag.current || (event.target as Element).closest('button')) return
    const { clientX: x, clientY: y, timeStamp: time } = event
    drag.current = {
      pointer: event.pointerId,
      x,
      y,
      moved: false,
      last: { x, y, time },
      speed: { x: 0, y: 0 },
    }
  }
  const onPointerMove = (event: ReactPointerEvent) => {
    const held = drag.current
    if (!held || held.pointer !== event.pointerId) return
    const { clientX: x, clientY: y, timeStamp: time } = event
    if (!held.moved) {
      if (letGoElsewhere(event)) {
        drag.current = null
        return
      }
      const [across, down] = [Math.abs(x - held.x), Math.abs(y - held.y)]
      if (Math.hypot(across, down) < 5) return
      // A finger that moves up or down is scrolling the sheet.
      if (event.pointerType !== 'mouse' && down >= across) return
      held.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      enter()
      desk.current?.grab()
    }
    const seconds = Math.max(1, time - held.last.time) / 1000
    held.speed = { x: (x - held.last.x) / seconds, y: (y - held.last.y) / seconds }
    held.last = { x, y, time }
    desk.current?.drag(x - held.x, y - held.y)
  }
  const onPointerEnd = (event: ReactPointerEvent) => {
    if (lostChildCapture(event)) return
    const held = drag.current
    if (!held || held.pointer !== event.pointerId) return
    drag.current = null
    if (!held.moved) {
      const tapped = Math.hypot(event.clientX - held.x, event.clientY - held.y) < 5
      if (tapped && event.type === 'pointerup') enter()
      return
    }
    // A hand that rested before it let go does not throw the desk.
    const resting = event.timeStamp - held.last.time > 80
    desk.current?.release(resting ? 0 : held.speed.x, resting ? 0 : held.speed.y)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const turn = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, 7], ArrowDown: [0, -7] }[
      event.key
    ]
    if (!turn || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    enter()
    desk.current?.turn(turn[0], turn[1])
  }

  return (
    <div className={styles.desk}>
      {graphics && (
        <div
          className={styles.room}
          role='group'
          aria-label='The desk. The arrow keys turn it.'
          // The arrow keys need somewhere to land.
          tabIndex={0}
          data-entered={entered || undefined}
          data-testid='desk-room'
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          onKeyDown={onKeyDown}
        >
          <canvas
            ref={canvasRef}
            role='img'
            aria-label='A drawing of a wooden desk with a screen, a keyboard, a notebook, two phones, a lamp, a mug and a plant'
          />
          <div className={styles.photo}>
            <span>An illustrated desk</span>
          </div>
          {STORIES.map(({ ring }, index) => {
            const available = entered && (chosen < 0 || chosen === index)
            return (
              <button
                key={ring}
                ref={(node) => {
                  ringRefs.current[index] = node
                }}
                type='button'
                className={styles.ring}
                aria-pressed={chosen === index}
                hidden={!available}
                onClick={(event) => pressRing(event, index)}
              >
                <span>{ring}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className={styles.story} aria-live='polite' data-testid='desk-story'>
        <p className={styles.place}>
          Juno Markets{story && ` · ${story.name} · ${chosen + 1} of ${STORIES.length}`}
        </p>
        <h3>
          {story?.title ??
            (entered && graphics ? 'Take a look around.' : 'One desk, three stories.')}
        </h3>
        <p>
          {story?.text ??
            (entered && graphics
              ? 'Drag to turn the desk or use the arrow keys. Choose a blue ring to get closer.'
              : 'Explore how I sped up page loads, helped new teammates get started and shipped mobile apps.')}
        </p>
      </div>

      <div className={styles.foot}>
        {entered ? (
          STORIES.map(({ name }, index) => (
            <button
              key={name}
              ref={(node) => {
                storyButtons.current[index] = node
              }}
              type='button'
              className={chosen === index ? `${ui.button} ${ui.primary}` : ui.button}
              aria-pressed={chosen === index}
              onClick={() => (chosen === index ? leave() : visit(index))}
            >
              {name}
            </button>
          ))
        ) : (
          <button
            type='button'
            className={`${ui.button} ${ui.primary}`}
            onClick={() => {
              flushSync(enter)
              focusInView(storyButtons.current[0])
            }}
          >
            Explore the desk
          </button>
        )}
        {story && (
          <button
            type='button'
            className={`${ui.button} ${ui.plain} ${styles.back}`}
            onClick={leave}
          >
            Step back
          </button>
        )}
        <button
          type='button'
          className={`${ui.button} ${ui.plain} ${styles.tour}`}
          onClick={() => visit((chosen + 1) % STORIES.length)}
        >
          {chosen < 0 ? 'Take a tour' : chosen === STORIES.length - 1 ? 'Tour again' : 'Next story'}
        </button>
      </div>
    </div>
  )
}
