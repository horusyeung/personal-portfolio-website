'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { clamp, frameLoop, prefersReducedMotion, useReducedMotion } from './demoKit'
import { focusInView } from './focusInView'
import { paintLandscape } from './forecastLandscape'
import ui from './exampleUi'
import styles from './ForecastExample.module.css'

type Moment = {
  city: string
  degrees: string
  condition: string
  source: string
  heading: string
  text: string
  sunny: boolean
}

const MOMENTS: Moment[] = [
  {
    city: 'Hong Kong',
    degrees: '–',
    condition: 'Loading',
    source: 'Request A · Hong Kong',
    heading: 'First request',
    text: 'The app asks for Hong Kong’s weather. The server is still preparing a reply.',
    sunny: true,
  },
  {
    city: 'Vancouver',
    degrees: '–',
    condition: 'Loading',
    source: 'Request B · Vancouver',
    heading: 'The city changes',
    text: 'Vancouver is selected while the Hong Kong request is still in flight.',
    sunny: false,
  },
  {
    city: 'Vancouver',
    degrees: '8°',
    condition: 'Rain',
    source: 'Reply B · Vancouver',
    heading: 'The newer reply arrives',
    text: 'The app shows the right city and forecast. Watch what happens next.',
    sunny: false,
  },
  {
    city: 'Vancouver',
    degrees: '27°',
    condition: 'Sunny',
    source: 'Reply A · Hong Kong',
    heading: 'Why is Vancouver showing 27°?',
    text: 'Drag the timeline back, then pick the AI hypothesis that fits the evidence.',
    sunny: true,
  },
]
const LAST = MOMENTS.length - 1
const SECONDS_PER_STEP = 0.98
const FIXED: Moment = {
  ...MOMENTS[2],
  source: 'Reply A · Ignored',
  heading: 'The latest selection wins.',
  text: 'The same late reply arrives. This time the app checks the request ID and keeps Vancouver’s forecast.',
}
const STEPS = ['Send A', 'Send B', 'Reply B', 'Reply A']

const RIGHT_REQUEST = {
  step: 1,
  heading: 'The request was correct.',
  text: 'Request B asks for Vancouver. Compare the order in which the replies arrive.',
}
const LATE_REPLY = {
  step: LAST,
  heading: 'A late reply overwrote the forecast.',
  text: 'The older Hong Kong reply arrived last. Replay the same events with a request ID check.',
}
const WITHOUT_CHECK = {
  heading: 'The late reply wins.',
  text: 'Without the ID check, Hong Kong’s sunny forecast replaces Vancouver’s rain.',
}

function Forecast({ moment: { city, degrees, condition, source, sunny } }: { moment: Moment }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (canvasRef.current) paintLandscape(canvasRef.current, sunny)
  }, [sunny])
  return (
    <>
      <canvas ref={canvasRef} />
      <div className={styles.town}>
        <strong>{city}</strong>
        <b>{degrees}</b>
        <span>{condition}</span>
      </div>
      <span className={styles.source}>{source}</span>
    </>
  )
}

function Ruler({ passed = false }: { passed?: boolean }) {
  return (
    <div className={styles.ruler} data-passed={passed || undefined} aria-hidden='true'>
      {Array.from({ length: 61 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}

/** Two weather requests, answered out of order. Rewind to find out which reply wins. */
export default function ForecastExample() {
  const [progress, setProgress] = useState(LAST)
  /** Drags and playback follow the pointer or clock exactly; single steps glide. */
  const [gliding, setGliding] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [solved, setSolved] = useState(false)
  const [fixed, setFixed] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [remark, setRemark] = useState<typeof RIGHT_REQUEST | null>(null)
  const reduced = useReducedMotion()
  const progressRef = useRef(LAST)
  const stopPlaying = useRef<(() => void) | null>(null)
  const drag = useRef<{ id: number; x: number; from: number } | null>(null)
  const fixRef = useRef<HTMLButtonElement>(null)
  const firstGuessRef = useRef<HTMLButtonElement>(null)
  const step = Math.round(progress)
  const moments = fixed ? [...MOMENTS.slice(0, LAST), FIXED] : MOMENTS

  useEffect(() => () => stopPlaying.current?.(), [])

  const stop = () => {
    stopPlaying.current?.()
    stopPlaying.current = null
    setPlaying(false)
  }

  const moveTo = (value: number, glide = true) => {
    const next = clamp(value, 0, LAST)
    progressRef.current = next
    setProgress(next)
    setGliding(glide)
    setComparing(false)
    setRemark((current) => (current?.step === Math.round(next) ? current : null))
  }

  const play = (direction: 1 | -1) => {
    stop()
    const end = direction > 0 ? LAST : 0
    if (prefersReducedMotion()) return moveTo(end, false)
    setPlaying(true)
    stopPlaying.current = frameLoop((seconds) => {
      const next = progressRef.current + (direction * seconds) / SECONDS_PER_STEP
      moveTo(prefersReducedMotion() ? end : next, false)
      if (progressRef.current > 0 && progressRef.current < LAST) return true
      stop()
      return false
    })
  }

  const jumpTo = (value: number) => {
    stop()
    moveTo(value)
  }

  const pickWrongCity = () => {
    jumpTo(RIGHT_REQUEST.step)
    setRemark(RIGHT_REQUEST)
  }
  const pickLateReply = () => {
    flushSync(() => {
      jumpTo(LAST)
      setRemark(LATE_REPLY)
      setSolved(true)
    })
    focusInView(fixRef.current)
  }
  const replayWithFix = () => {
    setFixed(true)
    moveTo(0, false)
    play(1)
  }
  const reset = () => {
    flushSync(() => {
      jumpTo(LAST)
      setRemark(null)
      setSolved(false)
      setFixed(false)
    })
    focusInView(firstGuessRef.current)
  }

  const slideWidth = (film: HTMLElement) => film.offsetWidth * 0.79
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (drag.current || event.button > 0) return
    stop()
    drag.current = { id: event.pointerId, x: event.clientX, from: progressRef.current }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current
    if (start?.id !== event.pointerId) return
    const distance = (start.x - event.clientX) / (slideWidth(event.currentTarget) * 0.55)
    moveTo(start.from + distance, false)
  }
  const onPointerEnd = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current
    if (start?.id !== event.pointerId) return
    drag.current = null
    const now = Math.round(progressRef.current)
    if (event.type === 'pointercancel') return moveTo(now)
    const film = event.currentTarget
    const moved = event.clientX - start.x
    const fromCenter = event.clientX - film.getBoundingClientRect().left - film.offsetWidth / 2
    const origin = Math.round(start.from)
    // A tap on a neighbour opens it, and a short flick is enough to turn one step.
    if (Math.abs(moved) < 6 && Math.abs(fromCenter) > slideWidth(film) / 2)
      moveTo(origin + Math.sign(fromCenter))
    else if (Math.abs(moved) > 60 && now === origin) moveTo(now - Math.sign(moved))
    else moveTo(now)
  }

  const explanation = comparing ? WITHOUT_CHECK : (remark ?? moments[step])
  let playLabel = 'Play timeline'
  let playIcon = 'M6 3v18l15-9Z'
  if (playing) {
    playLabel = 'Pause playback'
    playIcon = 'M5 4h5v16H5zM14 4h5v16h-5z'
  } else if (step === LAST) {
    playLabel = 'Rewind timeline'
    playIcon = 'M12 4v16L1 12ZM23 4v16l-11-8Z'
  }

  return (
    <div className={styles.forecast} data-testid='forecast-example' data-step={step}>
      <div
        className={styles.film}
        aria-hidden='true'
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {moments.map((moment, index) => {
          const side = index - progress
          const distance = Math.abs(side)
          const place: CSSProperties = reduced
            ? { opacity: Number(index === step) }
            : {
                transform: `translateX(${side * 100}%) translateZ(${-distance * 280}px) rotateY(${-side * 32}deg)`,
                opacity: Math.max(0, 1 - distance * 0.5),
              }
          return (
            <div
              key={index}
              className={styles.still}
              data-gliding={gliding || undefined}
              data-raining={(index === step && !moment.sunny) || undefined}
              style={{ ...place, zIndex: Math.round((3 - distance) * 10) }}
            >
              <Forecast moment={moment} />
              <i className={styles.mist} />
              {fixed && index === LAST && (
                <div className={styles.before} data-shown={comparing || undefined}>
                  <Forecast moment={MOMENTS[LAST]} />
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className={styles.transport}>
        <button
          type='button'
          className={styles.play}
          aria-label={playLabel}
          onClick={() => (playing ? stop() : play(step === LAST ? -1 : 1))}
        >
          <svg width='20' height='20' viewBox='0 0 24 24' aria-hidden='true'>
            <path fill='currentColor' d={playIcon} />
          </svg>
        </button>
        <div
          className={styles.track}
          style={{ '--at': `${(progress / LAST) * 100}%` } as CSSProperties}
        >
          <Ruler />
          <Ruler passed />
          <i className={styles.needle} />
          <input
            type='range'
            min='0'
            max={LAST}
            step='1'
            value={step}
            aria-label='Request timeline'
            aria-valuetext={`${STEPS[step]}. ${moments[step].city}, ${moments[step].degrees}. ${moments[step].source}`}
            onChange={(event) => jumpTo(Number(event.target.value))}
          />
        </div>
        <span className={styles.count} aria-hidden='true'>
          {step + 1} / {MOMENTS.length}
        </span>
      </div>
      <div
        className={styles.steps}
        role='group'
        aria-label='Request history'
        style={{ '--step': step } as CSSProperties}
      >
        {STEPS.map((label, index) => (
          <button
            key={label}
            type='button'
            aria-pressed={index === step}
            onClick={() => jumpTo(index)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.explanation} aria-live='polite' aria-atomic='true'>
        <p className={styles.heading}>{explanation.heading}</p>
        <p>{explanation.text}</p>
      </div>
      <div className={`${ui.bar} ${styles.bar}`}>
        {solved ? (
          <>
            <button
              ref={fixRef}
              type='button'
              className={`${ui.button} ${ui.primary}`}
              onClick={replayWithFix}
            >
              {fixed ? 'Play again' : 'Replay with fix'}
            </button>
            <button type='button' className={`${ui.button} ${styles.secondary}`} onClick={reset}>
              Reset
            </button>
          </>
        ) : (
          <>
            <button
              ref={firstGuessRef}
              type='button'
              className={`${ui.button} ${styles.secondary}`}
              onClick={pickWrongCity}
            >
              Wrong city sent
            </button>
            <button
              type='button'
              className={`${ui.button} ${styles.secondary}`}
              onClick={pickLateReply}
            >
              Late reply
            </button>
          </>
        )}
      </div>
      {fixed && step === LAST && !playing && (
        <button
          type='button'
          className={`${ui.button} ${ui.plain} ${styles.compare}`}
          onClick={() => setComparing(!comparing)}
        >
          {comparing ? 'Show the fix · 8°' : 'Compare with the bug · 27°'}
        </button>
      )}
      <p className={`${ui.note} ${styles.note}`}>Simulated AI triage · Fictional forecast</p>
    </div>
  )
}
