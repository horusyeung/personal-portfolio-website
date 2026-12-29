'use client'

import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { refreshScrollPositions } from '@/lib/gsap'
import { focusInView } from './examples/focusInView'
import { whenStill } from './whenStill'
import styles from './OptionalPanels.module.css'

export type PanelProps = {
  /** Closes the panel and returns the focus to the button that opened it. */
  close: () => void
  /** The repository a project sheet is about. */
  project?: string
}

type PanelModule = { default: ComponentType<PanelProps> }

export type OptionalPanel = {
  id: string
  /** The button's text while everything is closed. */
  label: string
  /** Its shorter text while a panel is open. */
  tab: string
  load: () => Promise<PanelModule>
}

type LoadState =
  { status: 'loading' | 'failed' } | { status: 'ready'; Panel: ComponentType<PanelProps> }

/** Each panel is its own chunk: a page ships none of them until a visitor opens one. */
function LazyPanel({
  load,
  onReady,
  ...props
}: PanelProps & { load: OptionalPanel['load']; onReady: () => void }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const frameRef = useRef<HTMLDivElement>(null)
  const ready = state.status === 'ready'

  useEffect(() => {
    let current = true
    load().then(
      ({ default: Panel }) => {
        if (current) setState({ status: 'ready', Panel })
      },
      () => {
        if (current) setState({ status: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  useEffect(() => {
    if (ready) onReady()
    // Only the moment it becomes ready matters, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const loadAgain = () => {
    // The button leaves now. Its focus waits right before the panel's first control.
    frameRef.current?.focus({ preventScroll: true })
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  return (
    <div
      ref={frameRef}
      className={ready ? styles.frame : `${styles.frame} ${styles.waiting}`}
      tabIndex={-1}
      aria-busy={state.status === 'loading' || undefined}
    >
      {ready && <state.Panel {...props} />}
      {state.status === 'loading' && <p className={styles.loading}>Loading…</p>}
      {state.status === 'failed' && (
        <div role='alert'>
          <p>This part didn’t load. The rest of the page still works.</p>
          <button type='button' className={styles.retry} onClick={loadAgain}>
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * One or more optional extras that open in place. Closed, it is a row of buttons. Open, the same
 * buttons become tabs above the panel, so the control a visitor used never moves away from them.
 */
export default function OptionalPanels({
  panels,
  open,
  onOpenChange,
  project,
  caption,
  placement,
  testId,
}: {
  panels: readonly OptionalPanel[]
  open: string | null
  onOpenChange: (id: string | null) => void
  project?: string
  caption?: ReactNode
  /** `sheet` is inside a dialog, which scrolls by itself and has its own Close button. */
  placement: 'intro' | 'inline' | 'contact' | 'gallery' | 'sheet'
  testId?: string
}) {
  const inSheet = placement === 'sheet'
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggers = useRef(new Map<string, HTMLButtonElement>())
  /** Where the panel stood right after it opened, as long as nobody has scrolled. */
  const settledAt = useRef<number | null>(null)
  const active = panels.find((panel) => panel.id === open)

  // Opening a panel moves everything below it, including where the scroll reveals start.
  useEffect(() => {
    const root = rootRef.current
    // A sheet covers the page: nothing behind it moves.
    if (!root || inSheet || typeof ResizeObserver === 'undefined') return
    let height = root.offsetHeight
    let callOff = () => {}
    const observer = new ResizeObserver(() => {
      if (root.offsetHeight === height) return
      height = root.offsetHeight
      callOff()
      callOff = whenStill(() => refreshScrollPositions(true))
    })
    observer.observe(root)
    return () => {
      callOff()
      observer.disconnect()
    }
  }, [inSheet])

  const top = () => {
    const root = rootRef.current
    return (inSheet && root?.closest('[role=dialog]')) || root
  }
  const showFromTop = () => {
    top()?.scrollIntoView({ block: 'start', behavior: 'instant' })
    settledAt.current = top()?.getBoundingClientRect().top ?? null
  }

  const show = (id: string) => {
    flushSync(() => onOpenChange(id))
    // Safari does not focus a button when it is clicked.
    triggers.current.get(id)?.focus({ preventScroll: true })
    showFromTop()
  }

  const close = () => {
    const id = active?.id
    flushSync(() => onOpenChange(null))
    if (id) focusInView(triggers.current.get(id))
  }

  return (
    <div
      ref={rootRef}
      className={`${styles.root} ${styles[placement]}`}
      data-open={active?.id}
      data-testid={testId}
    >
      {caption && !active && <div className={styles.caption}>{caption}</div>}
      <div className={styles.triggers}>
        {panels.map((panel) => (
          <button
            key={panel.id}
            ref={(node) => {
              if (node) triggers.current.set(panel.id, node)
              else triggers.current.delete(panel.id)
            }}
            type='button'
            aria-expanded={panel === active}
            aria-controls={panel === active ? panelId : undefined}
            // The panel itself reports a failure once it is opened.
            onPointerEnter={() => void panel.load().catch(() => undefined)}
            onFocus={() => void panel.load().catch(() => undefined)}
            onClick={() => (panel === active ? close() : show(panel.id))}
          >
            {active ? panel.tab : panel.label}
          </button>
        ))}
        {active && (
          <button type='button' className={styles.close} onClick={close}>
            {inSheet ? (
              'Details'
            ) : (
              <>
                Close<span aria-hidden='true'> ×</span>
              </>
            )}
          </button>
        )}
      </div>
      {active && (
        <div id={panelId} className={styles.panel}>
          <LazyPanel
            key={active.id}
            load={active.load}
            project={project}
            close={close}
            onReady={() => {
              // The page may have been too short to reach the panel's top before it loaded.
              if (settledAt.current === top()?.getBoundingClientRect().top) showFromTop()
              settledAt.current = null
            }}
          />
        </div>
      )}
    </div>
  )
}
