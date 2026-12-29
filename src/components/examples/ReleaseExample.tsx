'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { clamp, prefersReducedMotion, tween } from './demoKit'
import { focusInView } from './focusInView'
import ui from './exampleUi'
import styles from './ReleaseExample.module.css'

const STATIONS = ['Source', 'Build', 'Test', 'Review', 'Deploy']
const RUNNING = [
  { name: 'Push', detail: 'GitHub Actions' },
  { name: 'Build', detail: 'Build preview' },
  { name: 'Test', detail: 'Run checks' },
  { name: 'Review', detail: 'Check approval' },
  { name: 'Deploy', detail: 'Publish to AWS' },
]
/** Where the run stops, as a share of the whole pipeline. */
const TEST_FAILS_AT = 0.49
const RETRY_FROM = 0.4
const APPROVAL_AT = 0.694
const FULL_RUN_MS = 6200

const CENTER = { x: 190, y: 178 }
const START = -144
const SWEEP = 288
const TICKS = 121
/** Each stage covers 52.8 degrees, with a gap of 6 before the next. */
const STAGE_ARC = 52.8
const STAGE_STEP = 58.8

const round = (value: number) => Math.round(value * 100) / 100
const point = (degrees: number, radius: number) => {
  const angle = (Math.PI * degrees) / 180
  return `${round(CENTER.x + radius * Math.sin(angle))},${round(CENTER.y - radius * Math.cos(angle))}`
}
const arc = (from: number, to: number, radius: number) =>
  `M${point(from, radius)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, radius)}`
const ticks = Array.from({ length: TICKS }, (_, i) => {
  const angle = START + (SWEEP / (TICKS - 1)) * i
  const length = i % 5 ? 158 : i % 15 ? 165 : 172
  return `M${point(angle, 151)}L${point(angle, length)}`
})
const stageArcs = STATIONS.map((_, i) =>
  arc(START + i * STAGE_STEP, START + i * STAGE_STEP + STAGE_ARC, 130),
)

const ICONS = {
  idle: 'M5 17 17 5l12 12M17 5v25',
  running: 'M3 18h8l5-11 6 22 5-11h6',
  failed: 'M7 6l22 22M7 28 29 6',
  review: 'M3 16l10 10L33 6',
  done: 'M3 16l10 10L33 6',
}
type Phase = keyof typeof ICONS

const COPY: Record<Phase, { name: string; detail: string; note: string; action: string }> = {
  idle: {
    name: 'Ready',
    detail: 'GitHub Actions',
    note: 'Release simulation. Start a build or interrupt it with a failed test.',
    action: 'Start release',
  },
  running: {
    name: '',
    detail: '',
    note: 'Simulated pipeline running. Fail a test to see how a release is stopped.',
    action: 'Running…',
  },
  failed: {
    name: 'Blocked',
    detail: 'Test failed',
    note: 'A duplicate submission got through. Restore the send guard and run the checks again.',
    action: 'Restore guard and retry',
  },
  review: {
    name: 'Passed',
    detail: 'Ready for review',
    note: 'All checks passed. Approve the preview to continue to deployment.',
    action: 'Approve release',
  },
  done: {
    name: 'Released',
    detail: 'AWS',
    note: 'Simulated release complete. The build passed its checks and received approval.',
    action: 'Reset',
  },
}

/** The very check that can stop the release: two quick taps, with and without the send guard. */
function DoubleTap({ guarded }: { guarded: boolean }) {
  const dots = useRef<SVGGElement>(null)

  const replay = () => {
    if (prefersReducedMotion()) return
    dots.current?.querySelectorAll('circle').forEach((dot, index) => {
      dot.getAnimations().forEach((animation) => animation.cancel())
      const distance = dot.cx.baseVal.value
      dot.animate([{ transform: `translateX(-${distance}px)` }, { transform: 'none' }], {
        duration: distance * 6,
        delay: index * 220,
        easing: 'ease-in-out',
        fill: 'backwards',
      })
    })
  }
  useEffect(replay, [guarded])

  return (
    <div className={styles.check} data-guarded={guarded || undefined}>
      <div className={styles.result}>
        <span>2 taps</span>
        <svg viewBox='0 0 140 36' height='36' aria-hidden='true'>
          <path d={guarded ? 'M0 9H140M0 27H70' : 'M0 9H140M0 27H140'} />
          {guarded && <path className={styles.guard} d='M70 20v14' />}
          <g ref={dots}>
            <circle r='4' cx='140' cy='9' />
            <circle r='4' cx={guarded ? 64 : 140} cy='27' />
          </g>
        </svg>
        <strong>{guarded ? '1 request' : '2 requests'}</strong>
      </div>
      <button type='button' className={`${ui.button} ${ui.plain}`} onClick={replay}>
        {guarded ? 'Replay with the guard' : 'Replay without the guard'}
      </button>
    </div>
  )
}

/** Run a clean build, or fail a test and see the release stop before anyone gets it. */
export default function ReleaseExample() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  /** The dial tries itself out once on arrival. */
  const [selfTest, setSelfTest] = useState(0)
  const dialRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLButtonElement>(null)
  const failRef = useRef<HTMLButtonElement>(null)
  const stopRun = useRef<(() => void) | null>(null)
  const glowId = useId()

  useEffect(() => {
    if (!prefersReducedMotion())
      stopRun.current = tween(1220, (t) => setSelfTest(0.66 * Math.sin(t * Math.PI) ** 2))
    return () => stopRun.current?.()
  }, [])

  const moveDial = (keyframes: Keyframe[], duration: number) => {
    if (!prefersReducedMotion()) dialRef.current?.animate(keyframes, { duration })
  }

  const run = (from: number, to: number, onDone: () => void) => {
    stopRun.current?.()
    setSelfTest(0)
    setPhase('running')
    stopRun.current = tween(
      (to - from) * FULL_RUN_MS,
      (t) => setProgress(from + (to - from) * t),
      onDone,
    )
  }

  const block = (at: number) => {
    stopRun.current?.()
    // The fail button leaves now, so its focus moves to the way out.
    const leaving = document.activeElement === failRef.current
    flushSync(() => {
      setPhase('failed')
      setProgress(at)
    })
    if (leaving) focusInView(mainRef.current)
    moveDial(
      [0, -8, 8, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      340,
    )
  }

  const failTest = () => {
    if (phase === 'idle' || phase === 'done')
      return run(0, TEST_FAILS_AT, () => block(TEST_FAILS_AT))
    block(progress > 0.6 ? 0.51 : Math.max(0.46, progress))
  }

  const advance = () => {
    if (phase === 'running') return
    if (phase === 'done') {
      setPhase('idle')
      setProgress(0)
    } else if (phase === 'review') {
      run(APPROVAL_AT, 1, () => {
        setPhase('done')
        moveDial(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.055)' }, { transform: 'scale(1)' }],
          550,
        )
      })
    } else {
      run(phase === 'failed' ? RETRY_FROM : 0, APPROVAL_AT, () => setPhase('review'))
    }
  }

  const stage = Math.min(STATIONS.length - 1, Math.floor(progress * STATIONS.length))
  const swept = selfTest
    ? selfTest * SWEEP
    : stage * STAGE_STEP + STAGE_ARC * (progress * STATIONS.length - stage)
  const copy = COPY[phase]
  const { name, detail } = phase === 'running' ? RUNNING[stage] : copy
  const litTicks = ticks.slice(0, Math.floor(swept / (SWEEP / (TICKS - 1))) + 1).join('')

  return (
    <div className={styles.release} data-testid='release-example' data-phase={phase}>
      <div className={styles.dial} ref={dialRef}>
        <svg viewBox='0 0 380 358' aria-hidden='true'>
          <radialGradient id={glowId}>
            <stop offset='.38' stopColor='currentColor' stopOpacity='0' />
            <stop offset='.93' stopColor='currentColor' stopOpacity='.11' />
            <stop offset='1' stopColor='currentColor' stopOpacity='0' />
          </radialGradient>
          <circle cx={CENTER.x} cy={CENTER.y} r='148' fill={`url(#${glowId})`} />
          <path className={styles.ticks} d={ticks.join('')} />
          <path className={styles.ticks} data-lit='true' d={litTicks} />
          <g className={styles.stages}>
            {stageArcs.map((d, index) => {
              const filled = clamp(progress * STATIONS.length - index)
              return (
                <g key={d}>
                  <path d={d} />
                  {filled > 0 && (
                    <path data-lit='true' d={d} pathLength='1' strokeDasharray={`${filled} 2`} />
                  )}
                </g>
              )
            })}
          </g>
          <path className={styles.inner} d={arc(START, -START, 106)} />
          <g
            className={styles.needle}
            transform={`rotate(${round(START + swept)} ${CENTER.x} ${CENTER.y})`}
          >
            <circle cx='190' cy='48' r='10' />
            <circle cx='190' cy='48' r='4' fill='white' />
            <path d='M186 66h8l-4 11Z' />
          </g>
          <g transform='translate(172 277)'>
            <path key={phase} className={styles.icon} pathLength='100' d={ICONS[phase]} />
          </g>
        </svg>
        <div className={styles.face}>
          <strong key={name}>{name}</strong>
          <span>{detail}</span>
        </div>
      </div>
      <ol className={styles.pipeline} aria-label='Release pipeline'>
        {STATIONS.map((station, index) => {
          const passed = index < stage || progress === 1
          return (
            <li
              key={station}
              data-passed={passed || undefined}
              aria-current={!passed && index === stage ? 'step' : undefined}
            >
              <i aria-hidden='true' />
              {station}
            </li>
          )
        })}
      </ol>
      <div className={`${ui.bar} ${styles.bar}`}>
        <button
          ref={mainRef}
          type='button'
          className={`${ui.button} ${ui.primary}`}
          aria-disabled={phase === 'running' || undefined}
          onClick={advance}
        >
          {copy.action}
        </button>
        {phase !== 'failed' && (
          <button
            ref={failRef}
            type='button'
            className={`${ui.button} ${styles.fail}`}
            onClick={failTest}
          >
            {phase === 'done' ? 'Run with failure' : 'Fail a test'}
          </button>
        )}
      </div>
      {(phase === 'failed' || phase === 'review') && <DoubleTap guarded={phase === 'review'} />}
      <p className={`${ui.status} ${styles.note}`} role='status'>
        {copy.note}
      </p>
    </div>
  )
}
