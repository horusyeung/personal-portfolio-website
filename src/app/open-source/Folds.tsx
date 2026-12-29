'use client'

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import ui from '@/components/examples/exampleUi'
import { letGoElsewhere, lostChildCapture } from '@/components/panelKit'
import { CREASES } from './craneGeometry'
import { createCrane, type CraneView } from './craneView'
import { useGraphics } from './useGraphics'
import styles from './Folds.module.css'

const FOLDS = [
  {
    name: 'Layout',
    question: 'Why two widths?',
    answer:
      'I keep the Home story within 780 pixels for reading. The technology grid gets up to 1,200 so you can scan more tools at once.',
  },
  {
    name: 'Workflows',
    question: 'Why start with AI?',
    answer:
      'I open the diagram on AI development. You can compare it with bug triage or switch to the architecture behind a product.',
  },
  {
    name: 'Motion',
    question: 'What if motion is distracting?',
    answer:
      'The architecture diagram checks your motion preference. You can still follow each step without watching it play out.',
  },
  {
    name: 'Menu',
    question: 'Why share a menu?',
    answer:
      'Desktop and mobile read the same four links. If I rename a page, I only need to change it once.',
  },
  {
    name: 'Contact',
    question: 'What happens after Send?',
    answer:
      'While the message is on its way, the button stays in the keyboard tab order. You keep your place and a second press won’t send another copy.',
  },
  {
    name: 'Tests',
    question: 'How do I catch a broken menu?',
    answer:
      'A browser test opens the mobile menu with the keyboard. It checks that Escape and tapping outside both close it.',
  },
]

const round = (value: number) => value.toFixed(3)
const PATTERNS = CREASES.map((creases) =>
  creases
    .map(([a, b]) => `M${round(a[0])} ${round(-a[1])}L${round(b[0])} ${round(-b[1])}`)
    .join(''),
)

function FoldPattern({ index }: { index: number }) {
  return (
    <svg viewBox='-1.12 -1.12 2.24 2.24' aria-hidden='true'>
      <rect x='-1' y='-1' width='2' height='2' rx='.06' fill='#0b63c4' />
      <path d={PATTERNS[index]} stroke='#fff' strokeWidth='.1' strokeLinecap='round' fill='none' />
    </svg>
  )
}

type Drag = {
  pointer: number
  x: number
  y: number
  onGrip: boolean
  moved: boolean
  last: { x: number; y: number; time: number }
  speed: { x: number; y: number }
}

/** Six design choices, each behind a fold of a paper crane or its plain button. */
export default function Folds() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gripRef = useRef<HTMLButtonElement>(null)
  const shadowRef = useRef<HTMLDivElement>(null)
  const crane = useRef<CraneView | null>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(-1)
  const [explored, setExplored] = useState<ReadonlySet<number>>(new Set())
  const patterns = useRef<(HTMLButtonElement | null)[]>([])
  const [graphics, loseGraphics] = useGraphics(() => patterns.current[Math.max(0, picked)])
  const fold = FOLDS[picked]

  useEffect(() => {
    if (!canvasRef.current || !gripRef.current || !shadowRef.current) return
    const stop = () => {
      crane.current?.destroy()
      crane.current = null
    }
    crane.current = createCrane(canvasRef.current, gripRef.current, shadowRef.current, () => {
      loseGraphics()
      stop()
    })
    return stop
  }, [loseGraphics])

  const foldTo = (opens: boolean) => {
    crane.current?.fold(opens ? 1 : 0)
    setOpen(opens)
  }
  const pick = (index: number) => {
    const next = picked === index ? -1 : index
    crane.current?.pick(next)
    setPicked(next)
    if (next < 0) return
    setExplored(new Set(explored).add(next))
    if (!open) foldTo(true)
  }

  const placeOf = (event: { clientX: number; clientY: number }) => {
    const box = canvasRef.current!.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top] as const
  }
  const onPointerDown = (event: ReactPointerEvent) => {
    dragged.current = false
    if (event.button > 0 || drag.current) return
    const { clientX: x, clientY: y, timeStamp: time } = event
    drag.current = {
      pointer: event.pointerId,
      x,
      y,
      onGrip: gripRef.current!.contains(event.target as Node),
      moved: false,
      last: { x, y, time },
      speed: { x: 0, y: 0 },
    }
  }
  const onPointerMove = (event: ReactPointerEvent) => {
    const held = drag.current
    if (!held) {
      if (event.pointerType === 'mouse') {
        const near = crane.current?.creaseAt(...placeOf(event)) ?? -1
        crane.current?.point(near)
        event.currentTarget.toggleAttribute('data-crease', near >= 0)
      }
      return
    }
    // A finger pulls the ring. Anywhere else it scrolls the sheet.
    if (held.pointer !== event.pointerId || (event.pointerType !== 'mouse' && !held.onGrip)) return
    const { clientX: x, clientY: y, timeStamp: time } = event
    if (!held.moved) {
      if (letGoElsewhere(event)) {
        drag.current = null
        return
      }
      if (Math.hypot(x - held.x, y - held.y) < 5) return
      held.moved = dragged.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      crane.current?.grab()
    }
    const seconds = Math.max(1, time - held.last.time) / 1000
    held.speed = { x: (x - held.last.x) / seconds, y: (y - held.last.y) / seconds }
    held.last = { x, y, time }
    crane.current?.drag(x - held.x, y - held.y)
  }
  const onPointerEnd = (event: ReactPointerEvent) => {
    if (lostChildCapture(event)) return
    const held = drag.current
    if (!held || held.pointer !== event.pointerId) return
    drag.current = null
    if (held.moved) {
      const resting = event.timeStamp - held.last.time > 80
      const { x, y } = resting ? { x: 0, y: 0 } : held.speed
      setOpen(crane.current?.release(x, y) ?? false)
      return
    }
    if (event.type !== 'pointerup' || held.onGrip) return
    const crease = crane.current?.creaseAt(...placeOf(event)) ?? -1
    if (crease >= 0) pick(crease)
  }
  const onGripClick = (event: MouseEvent) => {
    // Letting go after a pull also counts as a click.
    if (dragged.current && event.detail > 0) return
    foldTo(!open)
  }
  const onGripKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowUp: 0.1, ArrowLeft: 0.1, ArrowDown: -0.1, ArrowRight: -0.1 }[event.key]
    if (!step || !crane.current || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    crane.current.fold(crane.current.target + step)
    setOpen(crane.current.target > 0.5)
  }

  return (
    <div className={styles.folds}>
      {graphics ? (
        <div
          className={styles.air}
          data-testid='crane'
          data-folded={!open || undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          onPointerLeave={() => crane.current?.point(-1)}
        >
          <div ref={shadowRef} className={styles.shadow} />
          <canvas
            ref={canvasRef}
            role='img'
            aria-label='A white paper crane that opens into a flat blue sheet covered in fold lines'
          />
          <button
            ref={gripRef}
            type='button'
            className={styles.grip}
            aria-label={
              open ? 'Push the corner in to fold the crane' : 'Pull the wing to open the crane'
            }
            onClick={onGripClick}
            onKeyDown={onGripKeyDown}
          />
        </div>
      ) : (
        <div className={styles.flat} data-testid='flat-fold'>
          <FoldPattern index={Math.max(0, picked)} />
        </div>
      )}

      <div className={styles.text} aria-live='polite' data-testid='fold-text'>
        <p className={styles.count}>
          {fold
            ? `Fold ${picked + 1} of ${FOLDS.length} · ${fold.name}`
            : 'Six decisions behind this site'}
        </p>
        <h3>{fold?.question ?? (open || !graphics ? 'Pick a crease.' : 'Pull the wing.')}</h3>
        <p>
          {fold?.answer ??
            (open || !graphics
              ? 'Each line reveals a choice I made building this portfolio. Start with any of the six patterns.'
              : 'Drag the blue ring to unfold the crane. Each crease tells a story about how this site works.')}
        </p>
      </div>

      <div className={styles.patterns} role='group' aria-label='Fold lines'>
        {FOLDS.map(({ name, question }, index) => (
          <button
            key={name}
            ref={(node) => {
              patterns.current[index] = node
            }}
            type='button'
            aria-label={`${name}: ${question}`}
            aria-pressed={picked === index}
            title={name}
            onClick={() => pick(index)}
          >
            <FoldPattern index={index} />
          </button>
        ))}
      </div>

      <div className={styles.foot}>
        {graphics && (
          <button
            type='button'
            className={`${ui.button} ${ui.primary}`}
            onClick={() => foldTo(!open)}
          >
            {open ? 'Fold it back up' : 'Open the crane'}
          </button>
        )}
        <button
          type='button'
          className={ui.button}
          onClick={() => pick((picked + 1) % FOLDS.length)}
        >
          {!fold ? 'First fold' : picked === FOLDS.length - 1 ? 'Back to first' : 'Next fold'}
        </button>
        <p className={styles.explored}>
          {explored.size === FOLDS.length
            ? 'You’ve explored all six decisions.'
            : explored.size > 0 && `${explored.size} of ${FOLDS.length} explored`}
        </p>
      </div>
    </div>
  )
}
