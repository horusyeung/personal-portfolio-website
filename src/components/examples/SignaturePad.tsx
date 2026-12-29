'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { clamp, fitCanvas, mix, tween } from './demoKit'
import {
  drawName,
  drawPad,
  NEUTRAL,
  PRESETS,
  presetStrokes,
  readHand,
  type Hand,
  type Point,
  type Preset,
  type Stroke,
} from './signatureInk'
import ui from './exampleUi'
import styles from './SignaturePad.module.css'

const STROKE_MS = 190

/** The strokes live in this component only. Nothing is stored or sent. */
export default function SignaturePad() {
  const [strokeCount, setStrokeCount] = useState(0)
  const [reading, setReading] = useState('')
  const padRef = useRef<HTMLCanvasElement>(null)
  const nameRef = useRef<HTMLCanvasElement>(null)
  const views = useRef<{
    pad: ReturnType<typeof fitCanvas>
    name: ReturnType<typeof fitCanvas>
  } | null>(null)
  const strokes = useRef<Stroke[]>([])
  const style = useRef<{ from: Hand; to: Hand; letter: Point[][] | null; wave: number }>({
    from: NEUTRAL,
    to: NEUTRAL,
    letter: null,
    wave: 1,
  })
  const current = useRef<{ id: number; stroke: Stroke } | null>(null)
  const readTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const stopPreset = useRef<(() => void) | null>(null)
  const stopWave = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!padRef.current || !nameRef.current) return
    const colors = getComputedStyle(padRef.current)
    const ink = () => colors.color
    const line = () => colors.getPropertyValue('--ex-line')
    let drawnOn = { width: 0, height: 0 }
    const pad = fitCanvas(padRef.current, (g, { width, height }) => {
      // Turning the phone resizes the pad. The letter keeps its place in it.
      if (drawnOn.width && (drawnOn.width !== width || drawnOn.height !== height)) {
        const scale = height / drawnOn.height
        for (const stroke of strokes.current)
          stroke.points = stroke.points.map(([x, y]): Point => [
            width / 2 + (x - drawnOn.width / 2) * scale,
            y * scale,
          ])
      }
      drawnOn = { width, height }
      drawPad(g, width, height, strokes.current, { ink: ink(), line: line() })
    })
    const name = fitCanvas(nameRef.current, (g, { width, height }) =>
      drawName(g, width, height, { ...style.current, ink: ink() }),
    )
    views.current = { pad, name }
    return () => {
      clearTimeout(readTimer.current)
      stopPreset.current?.()
      stopWave.current?.()
      pad.destroy()
      name.destroy()
    }
  }, [])

  const showStrokes = () => {
    views.current?.pad.redraw()
    setStrokeCount(strokes.current.length)
  }

  const interrupt = () => {
    clearTimeout(readTimer.current)
    stopPreset.current?.()
    current.current = null
  }

  const copyHand = () => {
    const result = readHand(strokes.current)
    if (!result) return setReading('Make it a little taller.')
    setReading(result.words)
    style.current = { from: style.current.to, to: result.hand, letter: result.letter, wave: 0 }
    stopWave.current?.()
    stopWave.current = tween(1100, (t) => {
      style.current.wave = t
      views.current?.name.redraw()
    })
  }

  const clear = () => {
    interrupt()
    stopWave.current?.()
    strokes.current = []
    style.current = { from: NEUTRAL, to: NEUTRAL, letter: null, wave: 1 }
    setReading('')
    showStrokes()
    views.current?.name.redraw()
  }

  const undo = () => {
    interrupt()
    strokes.current = strokes.current.slice(0, -1)
    if (!strokes.current.length) return clear()
    showStrokes()
    copyHand()
  }

  const drawPreset = (preset: Preset) => {
    const pad = views.current?.pad
    if (!pad) return
    interrupt()
    let { width, height } = pad.size
    let finished = presetStrokes(preset, width, height)
    const drawNext = (index: number) => {
      stopPreset.current = tween(
        STROKE_MS,
        (t) => {
          // The pad can resize between any two frames, even halfway through a stroke.
          if (width !== pad.size.width || height !== pad.size.height) {
            width = pad.size.width
            height = pad.size.height
            finished = presetStrokes(preset, width, height)
          }
          const { points, widths } = finished[index]
          const count = Math.max(2, Math.ceil(t * points.length))
          strokes.current = [
            ...finished.slice(0, index).map((stroke) => ({ ...stroke })),
            { points: points.slice(0, count), widths: widths.slice(0, count) },
          ]
          showStrokes()
        },
        () => {
          if (index + 1 < finished.length) drawNext(index + 1)
          else copyHand()
        },
      )
    }
    drawNext(0)
  }

  const positionOf = (event: PointerEvent): Point => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return [event.clientX - bounds.left, event.clientY - bounds.top]
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (current.current || event.button > 0) return
    interrupt()
    const stroke = { points: [positionOf(event)], widths: [9] }
    current.current = { id: event.pointerId, stroke }
    strokes.current = [...strokes.current, stroke]
    event.currentTarget.setPointerCapture(event.pointerId)
    showStrokes()
  }

  const onPointerMove = (event: PointerEvent) => {
    const drawing = current.current
    if (drawing?.id !== event.pointerId) return
    const { points, widths } = drawing.stroke
    const [x, y] = positionOf(event)
    const last = points[points.length - 1]
    const distance = Math.hypot(x - last[0], y - last[1])
    if (distance < 2.5) return
    // A pen or a finger gives pressure. A mouse line gets thinner as it speeds up.
    const pressed = event.pointerType !== 'mouse' && event.pressure > 0 && event.pressure !== 0.5
    const wanted = pressed ? 4 + event.pressure * 18 : clamp(17 - distance * 0.55, 4, 15)
    points.push([x, y])
    widths.push(mix(widths[widths.length - 1], wanted, 0.22))
    views.current?.pad.redraw()
  }

  const onPointerEnd = (event: PointerEvent) => {
    const drawing = current.current
    if (drawing?.id !== event.pointerId) return
    // A fast stroke can reach the end before the first move event.
    if (event.type === 'pointerup') onPointerMove(event)
    current.current = null
    if (drawing.stroke.points.length < 2) {
      // A tap is not a stroke.
      strokes.current = strokes.current.filter((stroke) => stroke !== drawing.stroke)
      showStrokes()
      if (!strokes.current.length) return
    }
    // Wait a moment, because an H takes three strokes.
    readTimer.current = setTimeout(copyHand, 260)
  }

  return (
    <div data-testid='signature-pad' data-strokes={strokeCount}>
      <div className={styles.pad}>
        <canvas
          ref={padRef}
          role='img'
          aria-label='Drawing area for a capital H. The buttons below draw one for you.'
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        />
        {strokeCount === 0 && <p>Three strokes are plenty.</p>}
      </div>
      <div className={styles.name}>
        <canvas ref={nameRef} role='img' aria-label='Horus Yeung, in the style of your letter' />
      </div>
      <p className={styles.reading} role='status'>
        {reading}
      </p>
      <div className={`${ui.bar} ${styles.bar}`}>
        {(Object.keys(PRESETS) as Preset[]).map((preset) => (
          <button
            key={preset}
            type='button'
            className={ui.button}
            onClick={() => drawPreset(preset)}
          >
            {preset}
          </button>
        ))}
        {/* Not `disabled`: that would drop the focus of whoever just used them. */}
        <button
          type='button'
          className={ui.button}
          aria-disabled={!strokeCount || undefined}
          onClick={undo}
        >
          Undo
        </button>
        <button
          type='button'
          className={ui.button}
          aria-disabled={!strokeCount || undefined}
          onClick={clear}
        >
          Clear
        </button>
      </div>
    </div>
  )
}
