'use client'

import { useEffect, useRef, useState, type ComponentType } from 'react'
import type { ExampleId } from './exampleList'
import styles from './HomeExamples.module.css'

export type SceneId = Exclude<ExampleId, 'checkout'> | 'walkthrough' | 'signature'

type SceneModule = { default: ComponentType }

/** Each scene is its own chunk: Home ships none of them until a visitor opens one. */
const scenes: Record<SceneId, () => Promise<SceneModule>> = {
  walkthrough: () => import('./FixWalkthrough'),
  reviewer: () => import('./ReviewerExample'),
  reports: () => import('./ReportsExample'),
  rollout: () => import('./RolloutExample'),
  alarm: () => import('./AlarmExample'),
  release: () => import('./ReleaseExample'),
  forecast: () => import('./ForecastExample'),
  cutoff: () => import('./CutoffExample'),
  signature: () => import('./SignaturePad'),
}

/** Start fetching a scene as soon as a visitor points at or focuses the control that opens it. */
export function preloadScene(id: SceneId) {
  // The scene itself reports a failure once it is opened.
  scenes[id]().catch(() => undefined)
}

type SceneState = { status: 'loading' | 'failed' } | { status: 'ready'; Scene: ComponentType }

/** Mounts one scene. Leaving it unmounts it, which stops its timers, observers and drawing. */
export default function LazyScene({ id }: { id: SceneId }) {
  const [state, setState] = useState<SceneState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const frameRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let current = true
    scenes[id]().then(
      ({ default: Scene }) => {
        if (current) setState({ status: 'ready', Scene })
      },
      () => {
        if (current) setState({ status: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [id, attempt])

  const loadAgain = () => {
    // The button leaves now. Its focus waits on the frame, right before the scene's first control.
    frameRef.current?.focus({ preventScroll: true })
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  return (
    <div
      ref={frameRef}
      className={`${styles.frame}${state.status === 'ready' ? '' : ` ${styles.waiting}`}`}
      tabIndex={-1}
      aria-busy={state.status === 'loading' || undefined}
    >
      {state.status === 'ready' && <state.Scene />}
      {state.status === 'failed' && (
        <div role='alert'>
          This example didn’t load.
          <br />
          <button type='button' className={styles.text} onClick={loadAgain}>
            Try loading it again
          </button>
        </div>
      )}
    </div>
  )
}
