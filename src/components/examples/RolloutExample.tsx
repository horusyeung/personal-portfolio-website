'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion, useFrameLoop, useReducedMotion } from './demoKit'
import { focusInView } from './focusInView'
import { createTower, WINDOW_COUNT, type Tower } from './rolloutTower'
import ui from './exampleUi'
import styles from './RolloutExample.module.css'

const FIRST_WINDOW = 43
const NEARBY = [32, 34, 53, 54, 42, 63, 45, 33, 52, 44, 55, 64, 35, 24, 62]
const GROUP = 10

type Phase =
  | 'dark'
  | 'first'
  | 'group'
  | 'watching'
  | 'fault'
  | 'ready'
  | 'rest'
  | 'isolated'
  | 'complete'
  | 'repaired'
  | 'everyone'
  | 'spreading'
  | 'blackout'

type Story = {
  title: string
  text: string
  /** The next step on the main button; phases without one play on their own. */
  action?: string
}

function storyFor(phase: Phase, group: number, faulty: boolean, rest: number): Story {
  switch (phase) {
    case 'dark':
      return {
        title: 'One hundred windows, all dark.',
        text: 'Tap any window to release a sample feature there first.',
        action: 'Start with one',
      }
    case 'first':
      return {
        title: 'One window is on.',
        text: 'Watching it for a moment before anyone else gets it.',
      }
    case 'group':
      return {
        title: 'It glows steadily.',
        text:
          group > 1
            ? `Now drag across the building. ${GROUP - group} to go.`
            : 'Now drag across the building to light nine more.',
        action: 'Light nine for me',
      }
    case 'watching':
      return { title: 'Ten windows are on.', text: 'Still a small group. Watching again.' }
    case 'fault':
      return {
        title: 'One of them is failing.',
        text: 'Tap the red window to turn off that one, not the building.',
      }
    case 'ready':
      return faulty
        ? {
            title: 'Only that window is off.',
            text: 'The other nine never noticed. It can be fixed while they stay lit.',
            action: 'Light the rest',
          }
        : {
            title: 'All ten hold steady.',
            text: 'Nothing flickered, so the rest can follow.',
            action: 'Light the rest',
          }
    case 'rest':
      return {
        title: 'Lighting the rest.',
        text: `${rest} more windows, spreading out from the first.`,
      }
    case 'isolated':
      return {
        title: '99 of 100 are lit.',
        text: 'The fault reached one person. Check the fix on that window before turning it back on.',
        action: 'Run it again',
      }
    case 'repaired':
      return {
        title: 'All 100 are lit.',
        text: 'The isolated window passed a fresh check. The other 99 stayed on.',
        action: 'Run it again',
      }
    case 'complete':
      return {
        title: 'All 100 are lit.',
        text: 'No red this time. It still went out one, then ten, then all.',
        action: 'Run it again',
      }
    case 'everyone':
      return {
        title: 'Everyone at once.',
        text: 'All 100 windows get the change in the same second.',
      }
    case 'spreading':
      return {
        title: 'Now they all have the fault.',
        text: 'There is no single window to turn off.',
      }
    case 'blackout':
      return {
        title: 'The whole tower is dark.',
        text: 'Same fault, one hundred windows. Try it again with one window first.',
        action: 'Start again',
      }
  }
}

/** One window, then ten, then everyone: a careful release keeps a fault small. */
export default function RolloutExample() {
  const [phase, setPhase] = useState<Phase>('dark')
  const [group, setGroup] = useState<number[]>([])
  const [rest, setRest] = useState(0)
  const [lit, setLit] = useState(0)
  const [faulty, setFaulty] = useState(true)
  /** The scene draws only while something in it moves; every action wakes it up again. */
  const [awake, setAwake] = useState(true)
  const [redWindow, setRedWindow] = useState<{ x: number; y: number } | null>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const goRef = useRef<HTMLButtonElement>(null)
  const towerRef = useRef<Tower | null>(null)
  const stepRef = useRef<((seconds: number) => void) | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Drags and timers read the newest phase and group between renders.
  const phaseRef = useRef<Phase>('dark')
  const groupRef = useRef<number[]>([])
  const red = useRef<number | null>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!canvasRef.current) return
    const tower = createTower(canvasRef.current, {
      onLit: setLit,
      onWake: () => setAwake(true),
    })
    towerRef.current = tower
    stepRef.current = (seconds) => {
      if (!tower.step(seconds)) setAwake(false)
    }
    return () => {
      clearTimeout(timer.current)
      tower.destroy()
    }
  }, [])
  useEffect(() => {
    if (reduced) towerRef.current?.settle()
  }, [reduced])
  useFrameLoop(sceneRef, stepRef, awake)

  // The ring follows the red window when the scene changes width.
  useEffect(() => {
    const scene = sceneRef.current
    if (phase !== 'fault' || !scene) return
    const place = () => {
      const faultyWindow = red.current === null ? null : towerRef.current?.windows[red.current]
      if (faultyWindow) setRedWindow({ x: faultyWindow.x, y: faultyWindow.y })
    }
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    })
    observer.observe(scene)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [phase])

  const goTo = (next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }
  const later = (milliseconds: number, next: () => void) => {
    clearTimeout(timer.current)
    const wait = prefersReducedMotion() ? Math.min(milliseconds, 500) : milliseconds
    timer.current = setTimeout(next, wait)
  }
  const updateGroup = (next: number[]) => {
    groupRef.current = next
    setGroup(next)
  }

  const startWith = (index: number) => {
    updateGroup([index])
    towerRef.current?.light(index, { strikes: true })
    goTo('first')
    later(1900, () => goTo('group'))
  }

  const addToGroup = (index: number, automatic = false) => {
    const current = groupRef.current
    if (phaseRef.current !== 'group' || current.includes(index)) return
    const next = [...current, index]
    updateGroup(next)
    towerRef.current?.light(index, { strikes: true, automatic })
    if (next.length < GROUP) return
    goTo('watching')
    later(1500, () => {
      if (!faulty) return goTo('ready')
      red.current = next[5]
      towerRef.current?.fail(next[5])
      goTo('fault')
    })
  }

  const fillGroup = () => {
    const pool = NEARBY.filter((index) => !groupRef.current.includes(index))
    const addNext = (automatic = false) => {
      const index = pool.shift()
      if (index === undefined || phaseRef.current !== 'group') return
      addToGroup(index, automatic)
      if (phaseRef.current === 'group') later(prefersReducedMotion() ? 0 : 90, () => addNext(true))
    }
    addNext()
  }

  const turnOffRed = () => {
    if (phaseRef.current !== 'fault' || red.current === null) return
    towerRef.current?.turnOff(red.current)
    flushSync(() => goTo('ready'))
    focusInView(goRef.current)
  }

  const lightRest = () => {
    setRest(towerRef.current?.lightRest(groupRef.current[0], red.current) ?? 0)
    goTo('rest')
    later(1900, () => {
      towerRef.current?.finishLighting()
      goTo(red.current === null ? 'complete' : 'isolated')
    })
  }

  const verifyRepair = () => {
    if (red.current !== null) towerRef.current?.light(red.current, { strikes: true })
    flushSync(() => goTo('repaired'))
    focusInView(goRef.current)
  }

  const lightEveryone = () => {
    towerRef.current?.lightEveryone()
    flushSync(() => goTo('everyone'))
    focusInView(goRef.current)
    later(1500, () => {
      towerRef.current?.failEveryone()
      goTo('spreading')
      later(2200, () => {
        towerRef.current?.clear(true)
        goTo('blackout')
      })
    })
  }

  const startOver = () => {
    clearTimeout(timer.current)
    // Every other careful run goes out without a fault.
    if (phase === 'complete' || phase === 'isolated' || phase === 'repaired') setFaulty(!faulty)
    red.current = null
    updateGroup([])
    towerRef.current?.clear()
    goTo('dark')
  }

  const go = () => {
    if (phase === 'dark') startWith(FIRST_WINDOW)
    else if (phase === 'group') fillGroup()
    else if (phase === 'fault') turnOffRed()
    else if (phase === 'ready') lightRest()
    else if (['isolated', 'complete', 'repaired', 'blackout'].includes(phase)) startOver()
  }

  const windowUnder = (event: PointerEvent<HTMLElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return (
      towerRef.current?.windowAt(event.clientX - bounds.left, event.clientY - bounds.top) ?? null
    )
  }
  const actOn = (index: number) => {
    if (phase === 'dark') startWith(index)
    else if (phase === 'fault' && index === red.current) turnOffRed()
    else addToGroup(index)
  }
  /** Nothing lights on touch-down: that finger may be about to scroll the page. */
  const press = useRef<{
    id: number
    x: number
    y: number
    index: number | null
    dragging: boolean
  } | null>(null)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (press.current || event.button > 0) return
    press.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      index: windowUnder(event),
      dragging: false,
    }
  }
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = press.current
    if (start?.id !== event.pointerId || phaseRef.current !== 'group') return
    if (!start.dragging) {
      const dx = Math.abs(event.clientX - start.x)
      const dy = Math.abs(event.clientY - start.y)
      if (Math.max(dx, dy) < 5 || (event.pointerType !== 'mouse' && dy > dx)) return
      start.dragging = true
      if (start.index !== null) addToGroup(start.index)
    }
    const index = windowUnder(event)
    if (index !== null) addToGroup(index)
  }
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = press.current
    if (start?.id !== event.pointerId) return
    press.current = null
    if (!start.dragging && start.index !== null) actOn(start.index)
  }
  const forgetPress = (event: PointerEvent<HTMLElement>) => {
    if (press.current?.id === event.pointerId) press.current = null
  }

  const story = storyFor(phase, group.length, faulty, rest)
  const failed = phase === 'spreading' || phase === 'blackout'

  return (
    <div className={styles.rollout} data-testid='rollout-example' data-phase={phase}>
      <div className={styles.scene} ref={sceneRef}>
        <canvas
          ref={canvasRef}
          className={phase === 'dark' || phase === 'group' ? styles.open : undefined}
          role='img'
          aria-label='A tower with one hundred windows at night'
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={forgetPress}
          onPointerLeave={forgetPress}
        />
        <div className={styles.story} role='status'>
          <p className={styles.title}>{story.title}</p>
          <p>{story.text}</p>
        </div>
        <div className={styles.actions}>
          {phase === 'isolated' && (
            <button type='button' className={`${ui.button} ${ui.primary}`} onClick={verifyRepair}>
              Verify repair
            </button>
          )}
          {/* One element throughout, so keyboard focus survives the parts that play by themselves. */}
          <button
            ref={goRef}
            type='button'
            className={`${ui.button} ${phase === 'isolated' ? styles.quiet : ui.primary}`}
            data-resting={!story.action || undefined}
            aria-disabled={(!story.action && phase !== 'fault') || undefined}
            onClick={go}
          >
            {story.action ?? (phase === 'fault' ? 'Turn off the red window' : 'Watching…')}
          </button>
          {phase === 'dark' && (
            <button
              type='button'
              className={`${ui.button} ${styles.quiet}`}
              onClick={lightEveryone}
            >
              Light all 100
            </button>
          )}
        </div>
        <div className={styles.track} data-failed={failed || undefined} aria-hidden='true'>
          <span style={{ transform: `scaleX(${lit / WINDOW_COUNT})` }} />
        </div>
        <p className={styles.tally} aria-hidden='true'>
          <b data-testid='windows-lit'>{lit}</b> of 100 windows lit
        </p>
        {phase === 'fault' && redWindow && (
          <button
            type='button'
            className={styles.red}
            style={{ left: redWindow.x, top: redWindow.y }}
            aria-label='Turn off the window that is glowing red'
            onClick={turnOffRed}
          />
        )}
      </div>
      <p className={ui.note}>
        Release simulation. Each window stands for one user. Try both ways to see how far the same
        fault can spread.
      </p>
    </div>
  )
}
