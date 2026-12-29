'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { clamp } from '@/components/examples/demoKit'
import ui from '@/components/examples/exampleUi'
import { focusInView } from '@/components/examples/focusInView'
import Segmented from '@/components/examples/Segmented'
import PanelHead from '@/components/PanelHead'
import { letGoElsewhere, lostChildCapture } from '@/components/panelKit'
import { SOURCE_REVISION, sourceExcerpts, type SourceExcerpt } from './sourceExcerpts'
import styles from './SourceFiles.module.css'

const COLORS = ['#0071e3', '#cb5930', '#7755d8', '#007c64', '#b73f87']
const LAST = COLORS.length - 1

/** The code on a sheet, too small to read: one bar for each line. */
const barsOf = ({ lines }: SourceExcerpt) =>
  [...lines, ...lines]
    .filter((line) => line.trim())
    .slice(0, 15)
    .map((line, index) => ({
      width: `${Math.min(index < 3 ? 67 : 94, 15 + line.trim().length * 1.7)}%`,
      marginLeft: `${Math.min(18, line.search(/\S/) * 2)}%`,
    }))

const Arrow = () => (
  <svg viewBox='0 0 24 24' width='22' height='22' fill='none' aria-hidden='true'>
    <path
      d='M9 5l7 7-7 7'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
)

type Drag = {
  pointer: number
  x: number
  at: number
  moved: boolean
  /** Let go, but the click that follows is still on its way. */
  ended?: boolean
}

/** Five files at a time, fanned out. Any of them opens at the line that matters. */
export default function SourceFiles() {
  const fanRef = useRef<HTMLDivElement>(null)
  const codeRef = useRef<HTMLPreElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const drag = useRef<Drag | null>(null)
  const [topic, setTopic] = useState(0)
  const [index, setIndex] = useState(2)
  const [reading, setReading] = useState(false)
  const { files } = sourceExcerpts[topic]
  const excerpt = files[index]
  const slash = excerpt.file.lastIndexOf('/') + 1

  /** `at` may lie between two files while a hand moves the fan. */
  const fanOut = useCallback((at: number) => {
    const fan = fanRef.current
    if (!fan) return
    const width = fan.clientWidth
    const spacing = Math.min(width * (width < 585 ? 0.28 : 0.21), 228)
    const scale = Math.min(1, width / 445)
    fan.querySelectorAll<HTMLElement>('[data-sheet]').forEach((sheet, i) => {
      const offset = i - at
      const distance = Math.abs(offset)
      const turn = Math.min(1, distance)
      const side = Math.sign(offset)
      const x = side * spacing * (turn + Math.max(0, distance - 1) * 0.68)
      sheet.style.transform = `translate3d(${x}px, ${turn * 5}px, ${-distance * 86}px) rotateY(${-side * turn * 47}deg) scale(${Math.max(0.68, scale)})`
      sheet.style.zIndex = `${5 - Math.round(distance)}`
      sheet.style.filter = `brightness(${1 - turn * 0.32}) drop-shadow(0 14px 18px rgb(0 0 0 / 13%))`
    })
  }, [])

  useLayoutEffect(() => {
    fanOut(index)
    if (!fanRef.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => fanOut(index))
    observer.observe(fanRef.current)
    return () => observer.disconnect()
  }, [fanOut, index, topic, reading])

  // Another feature takes the paper out of the hand, and so does an excerpt, which covers it.
  useLayoutEffect(() => {
    drag.current = null
    delete fanRef.current?.dataset.dragging
  }, [topic, reading])

  // The line the text talks about, a third of the way down. Layout offsets, because the excerpt is
  // still growing and its boxes on the screen are too small.
  useEffect(() => {
    const code = codeRef.current
    const line = code?.querySelector('mark')
    if (!code || !line) return
    code.scrollTo({ top: line.offsetTop - code.clientHeight / 3, left: 0, behavior: 'instant' })
  }, [reading, index, topic])

  const read = () => {
    flushSync(() => setReading(true))
    focusInView(closeRef.current)
  }
  const stopReading = () => {
    flushSync(() => setReading(false))
    focusInView(toggleRef.current)
  }

  const onPointerMove = (event: ReactPointerEvent) => {
    const held = drag.current
    if (!held || held.pointer !== event.pointerId || held.ended) return
    const dx = event.clientX - held.x
    if (!held.moved) {
      if (letGoElsewhere(event)) {
        drag.current = null
        return
      }
      if (Math.abs(dx) <= 6) return
      held.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      fanRef.current!.dataset.dragging = ''
    }
    held.at = clamp(index - dx / Math.min(180, fanRef.current!.clientWidth * 0.29), 0, LAST)
    fanOut(held.at)
  }
  const onPointerEnd = (event: ReactPointerEvent) => {
    if (lostChildCapture(event)) return
    const held = drag.current
    if (!held || held.pointer !== event.pointerId || held.ended) return
    if (!held.moved) {
      drag.current = null
      return
    }
    held.ended = true
    delete fanRef.current!.dataset.dragging
    const next = Math.round(held.at)
    setIndex(next)
    fanOut(next)
    // The click that follows a drag does not open a file. It arrives before the next task.
    window.setTimeout(() => {
      if (drag.current === held) drag.current = null
    })
  }

  return (
    <div
      onKeyDown={(event) => {
        // The excerpt closes first, then a second Escape closes the sheet.
        if (event.key !== 'Escape' || !reading) return
        event.stopPropagation()
        stopReading()
      }}
    >
      <PanelHead level='h3' title='The living repository'>
        Explore the files behind a feature in three dimensions.
      </PanelHead>
      <Segmented
        label='Feature'
        options={sourceExcerpts.map((group) => group.topic)}
        selected={topic}
        onSelect={(next) => {
          setTopic(next)
          setIndex(2)
        }}
      />

      <div className={styles.stage}>
        {/* A picture to play with. The buttons below reach every file as well. */}
        <div
          ref={fanRef}
          key={topic}
          className={styles.fan}
          aria-hidden='true'
          inert={reading}
          onPointerDown={(event) => {
            if (event.button > 0 || drag.current) return
            drag.current = { pointer: event.pointerId, x: event.clientX, at: index, moved: false }
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
        >
          {files.map((file, i) => (
            <div
              key={file.file}
              className={styles.sheet}
              data-sheet
              data-front={i === index || undefined}
              style={{ '--type': COLORS[i], '--order': i } as CSSProperties}
              onClick={() => {
                if (drag.current) return
                if (i === index) read()
                else setIndex(i)
              }}
            >
              <div className={styles.paper}>
                <div className={styles.bars}>
                  {barsOf(file).map((bar, line) => (
                    <i key={line} style={bar} />
                  ))}
                </div>
                <span className={styles.type}>{file.file.split('.').pop()!.toUpperCase()}</span>
                <span className={styles.role}>{file.role}</span>
              </div>
              <span className={styles.reflection} />
            </div>
          ))}
        </div>
        {reading && (
          <section className={styles.excerpt} aria-label={`Excerpt of ${excerpt.file}`}>
            <p>Source snapshot · Line {excerpt.highlight}</p>
            <button
              ref={closeRef}
              type='button'
              aria-label='Close the excerpt'
              onClick={stopReading}
            >
              <span aria-hidden='true'>×</span>
            </button>
            <pre ref={codeRef} tabIndex={0} aria-label='Code' role='region'>
              {excerpt.lines.map((line, i) => {
                const number = excerpt.start + i
                const Line = number === excerpt.highlight ? 'mark' : 'span'
                return (
                  <code key={number}>
                    <span className={styles.number}>{number}</span>
                    <Line>{line || ' '}</Line>
                  </code>
                )
              })}
            </pre>
          </section>
        )}
      </div>

      <div className={styles.roles}>
        <Segmented
          label='File'
          options={files.map(({ role }) => role)}
          selected={index}
          onSelect={setIndex}
        />
      </div>
      <div className={styles.rail}>
        <button
          type='button'
          aria-label='Previous file'
          className={styles.previous}
          onClick={() => setIndex((index + LAST) % (LAST + 1))}
        >
          <Arrow />
        </button>
        <div aria-live='polite' data-testid='source-file'>
          <small>{excerpt.file.slice(0, slash)}</small>
          <strong>{excerpt.file.slice(slash)}</strong>
          <p>{excerpt.summary}</p>
        </div>
        <button
          type='button'
          aria-label='Next file'
          onClick={() => setIndex((index + 1) % (LAST + 1))}
        >
          <Arrow />
        </button>
      </div>
      <button
        ref={toggleRef}
        type='button'
        className={`${ui.button} ${ui.plain}`}
        onClick={reading ? stopReading : read}
      >
        {reading ? 'Hide source excerpt' : 'Show source excerpt'}
      </button>
      <p className={ui.note}>
        These are short snapshots of this site’s code at commit {SOURCE_REVISION}. Newer versions
        are on GitHub.
      </p>
    </div>
  )
}
