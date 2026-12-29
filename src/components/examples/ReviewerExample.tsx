'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clamp, ease, mix, tween } from './demoKit'
import {
  checkoutBug,
  explain,
  falseAlarms,
  findings,
  missedBugs,
  newlyMissed,
  outcome,
  type Finding,
} from './reviewerFindings'
import { createSea, type Sea } from './reviewerSea'
import Segmented from './Segmented'
import ui from './exampleUi'
import styles from './ReviewerExample.module.css'

const PRESETS = [
  { label: 'Quieter', level: 90 },
  { label: 'Balanced', level: 65 },
  { label: 'Louder', level: 25 },
]

/** Raise the line and the reviewer goes quiet, but real bugs slip under it. */
export default function ReviewerExample() {
  const [level, setLevel] = useState(checkoutBug.score)
  const [held, setHeld] = useState<Finding>(checkoutBug)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const seaRef = useRef<Sea | null>(null)
  // Slides and drags read the newest line between renders.
  const levelRef = useRef(level)
  const stopSlide = useRef<(() => void) | null>(null)
  const drag = useRef<{ id: number; y: number; level: number; moved: boolean } | null>(null)
  const selectId = useId()

  useEffect(() => {
    if (!canvasRef.current) return
    const sea = createSea(canvasRef.current)
    seaRef.current = sea
    return () => {
      stopSlide.current?.()
      sea.destroy()
    }
  }, [])

  const inspect = (finding: Finding) => {
    seaRef.current?.select(finding)
    setHeld(finding)
  }

  const moveTo = (value: number) => {
    const next = clamp(Math.round(value), 0, 100)
    if (next === levelRef.current) return
    levelRef.current = next
    seaRef.current?.setLevel(next)
    setLevel(next)
  }

  /** Once the line rests, point out a bug it just started to miss. */
  const settle = (from: number) => {
    const crossed = newlyMissed(from, levelRef.current)
    if (!crossed.length) return
    const bug = crossed.find(({ score }) => score === held.score) ?? crossed[0]
    inspect(bug)
    seaRef.current?.ripple(bug)
  }

  const slideTo = (to: number) => {
    stopSlide.current?.()
    const from = levelRef.current
    stopSlide.current = tween(
      640,
      (t) => moveTo(mix(from, to, ease.inOut(t))),
      () => settle(from),
    )
  }

  const showMissedBug = () => {
    const missed = missedBugs(levelRef.current)
    if (!missed.length) return
    stopSlide.current?.()
    const current = missed.findIndex(({ score }) => score === held.score)
    inspect(missed[(current + 1) % missed.length])
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const now = levelRef.current
    const target = {
      Home: 0,
      End: 100,
      ArrowUp: now + 1,
      ArrowRight: now + 1,
      ArrowDown: now - 1,
      ArrowLeft: now - 1,
      PageUp: now + 10,
      PageDown: now - 10,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    stopSlide.current?.()
    moveTo(target)
    settle(now)
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (drag.current || event.button > 0) return
    stopSlide.current?.()
    drag.current = {
      id: event.pointerId,
      y: event.clientY,
      level: levelRef.current,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent) => {
    const press = drag.current
    const sea = seaRef.current
    if (!press || !sea || press.id !== event.pointerId) return
    const distance = event.clientY - press.y
    if (Math.abs(distance) > 3) press.moved = true
    if (press.moved) moveTo(press.level - distance * sea.levelsPerPixel())
  }

  const onPointerEnd = (event: PointerEvent<HTMLElement>) => {
    const press = drag.current
    const sea = seaRef.current
    if (!press || !sea || press.id !== event.pointerId) return
    drag.current = null
    // On a phone this is the page starting to scroll: put the line back.
    if (event.type === 'pointercancel') return moveTo(press.level)
    if (press.moved) return settle(press.level)
    const bounds = event.currentTarget.getBoundingClientRect()
    const y = event.clientY - bounds.top
    const finding = sea.findingAt(event.clientX - bounds.left, y)
    if (finding) inspect(finding)
    else slideTo(sea.levelAt(y))
  }

  const alarms = falseAlarms(level).length
  const missed = missedBugs(level).length
  const result = outcome(held, level)
  const explanation = explain(held, level)
  const reading = `${result}. ${explanation}`

  // Screen readers hear where the line rests, not every step on the way.
  const [announced, setAnnounced] = useState(reading)
  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(reading), 400)
    return () => clearTimeout(timer)
  }, [reading])

  return (
    <div className={styles.reviewer} data-testid='reviewer-example'>
      <div
        className={styles.sea}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        data-testid='reviewer-sea'
      >
        <canvas ref={canvasRef} aria-hidden='true' />
        <div
          className={styles.line}
          style={{ top: `calc(24px + (100% - 48px) * ${1 - level / 100})` }}
          role='slider'
          tabIndex={0}
          aria-label='Minimum AI confidence'
          aria-orientation='vertical'
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={level}
          aria-valuetext={`${level} percent, ${alarms} false alarms, ${missed} bugs missed`}
          onKeyDown={onKeyDown}
        />
      </div>
      <dl className={styles.sums}>
        <div>
          <dt>false alarms</dt>
          <dd data-testid='false-alarms'>{alarms}</dd>
        </div>
        <div>
          <dt>bugs missed</dt>
          <dd data-testid='bugs-missed'>{missed}</dd>
        </div>
      </dl>
      <div className={styles.detail} data-missed={result === 'Bug missed' || undefined}>
        <label className={styles.srOnly} htmlFor={selectId}>
          Inspect a finding
        </label>
        <select
          id={selectId}
          value={held.score}
          onChange={(event) => {
            stopSlide.current?.()
            const score = Number(event.target.value)
            const finding = findings.find((item) => item.score === score)
            if (finding) inspect(finding)
          }}
        >
          {findings.map(({ score, text }) => (
            <option key={score} value={score}>
              {text}
            </option>
          ))}
        </select>
        <p aria-hidden='true' data-testid='finding-outcome'>
          <b>{result}.</b> {explanation}
        </p>
        <span className={styles.srOnly} role='status'>
          {announced}
        </span>
      </div>
      <div className={`${ui.bar} ${styles.bar}`}>
        <Segmented
          label='Alert level'
          options={PRESETS.map((preset) => preset.label)}
          selected={PRESETS.findIndex((preset) => preset.level === level)}
          onSelect={(index) => slideTo(PRESETS[index].level)}
        />
        <button
          type='button'
          className={`${ui.button} ${ui.plain}`}
          // Not `disabled`: a slide can get here while the button has the focus.
          aria-disabled={!missed || undefined}
          onClick={showMissedBug}
        >
          Show a missed bug
        </button>
      </div>
      <p className={ui.note}>
        Tap any number to inspect the AI’s confidence. Diamonds are real bugs.
      </p>
    </div>
  )
}
