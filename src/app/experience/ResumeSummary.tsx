'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion, useReducedMotion } from '@/components/examples/demoKit'
import Segmented from '@/components/examples/Segmented'
import type { PanelProps } from '@/components/OptionalPanels'
import PanelHead from '@/components/PanelHead'
import {
  readingTime,
  summarySections,
  wordsOf,
  type SummaryLength,
  type SummarySection,
} from './summaryText'
import styles from './ResumeSummary.module.css'

const LENGTHS: SummaryLength[] = ['short', 'long']
const MOVE_MS = 720

function Words({
  line,
  length,
  id,
}: {
  line: SummarySection['title']
  length: SummaryLength
  id: string
}) {
  return wordsOf(line, length, id).map((word) =>
    /^\s/.test(word.text) ? (
      ' '
    ) : (
      <span key={word.id} data-word={word.id} data-long={word.longOnly || undefined}>
        {word.text}
      </span>
    ),
  )
}

type Place = { left: number; top: number; text: string; font: string; color: string }

/** Two reading lengths of the same text. Words both versions share glide to their new places. */
export default function ResumeSummary({ close }: PanelProps) {
  const [length, setLength] = useState<SummaryLength>('short')
  const textRef = useRef<HTMLDivElement>(null)
  const leavingRef = useRef<HTMLDivElement>(null)
  const running = useRef<Animation[]>([])
  const reduced = useReducedMotion()
  const { words, seconds } = readingTime(length)

  const stop = useCallback(() => {
    running.current.forEach((animation) => animation.cancel())
    running.current = []
    leavingRef.current?.replaceChildren()
  }, [])

  useEffect(() => {
    if (reduced) stop()
  }, [reduced, stop])

  // Words that left the page would otherwise keep gliding until they arrive.
  useEffect(() => stop, [stop])

  const measure = () => {
    const text = textRef.current!
    const origin = text.getBoundingClientRect()
    const places = new Map<string, Place>()
    text.querySelectorAll<HTMLElement>('[data-word]').forEach((word) => {
      const { left, top } = word.getBoundingClientRect()
      const { font, color } = getComputedStyle(word)
      places.set(word.dataset.word!, {
        left: left - origin.left,
        top: top - origin.top,
        text: word.textContent,
        font,
        color,
      })
    })
    return { places, height: origin.height }
  }

  const choose = (next: SummaryLength) => {
    if (next === length) return
    const text = textRef.current
    const animated = Boolean(text?.animate) && !prefersReducedMotion()
    // Mid-way words are measured where they are now, so a quick change of mind stays smooth.
    const before = animated ? measure() : null
    stop()
    flushSync(() => setLength(next))
    if (!text || !before) return

    const after = measure()
    const play = (element: Element, frames: Keyframe[], timing: KeyframeAnimationOptions) => {
      const animation = element.animate(frames, { fill: 'backwards', ...timing })
      running.current.push(animation)
      return animation
    }
    text.querySelectorAll<HTMLElement>('[data-word]').forEach((word) => {
      const from = before.places.get(word.dataset.word!)
      const to = after.places.get(word.dataset.word!)!
      if (!from) {
        play(word, [{ opacity: 0 }, { opacity: 1 }], { delay: MOVE_MS / 2, duration: 300 })
      } else if (from.left !== to.left || from.top !== to.top) {
        // Offsets rather than transforms: these stay inline text, which transforms ignore.
        play(
          word,
          [
            { left: `${from.left - to.left}px`, top: `${from.top - to.top}px` },
            { left: '0px', top: '0px' },
          ],
          {
            delay: MOVE_MS * 0.12,
            duration: MOVE_MS * 0.88,
            easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          },
        )
      }
    })
    before.places.forEach((place, id) => {
      if (after.places.has(id)) return
      const ghost = document.createElement('span')
      ghost.textContent = place.text
      Object.assign(ghost.style, {
        left: `${place.left}px`,
        top: `${place.top}px`,
        font: place.font,
        color: place.color,
      })
      leavingRef.current?.append(ghost)
      const leave = play(ghost, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(7px)' }], {
        duration: MOVE_MS / 3,
      })
      leave.onfinish = () => ghost.remove()
    })
    if (before.height > after.height) {
      play(text, [{ minHeight: `${before.height}px` }, { minHeight: `${after.height}px` }], {
        duration: MOVE_MS,
        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      })
    }
  }

  return (
    <>
      <PanelHead level='h2' title='How much time have you got?'>
        6+ years in software. Choose how much detail to see.
      </PanelHead>
      <div className={styles.picker}>
        <Segmented
          label='Reading time'
          options={['10 seconds', '30 seconds', 'Full history']}
          selected={LENGTHS.indexOf(length)}
          onSelect={(index) => (index < LENGTHS.length ? choose(LENGTHS[index]) : close())}
        />
        <p role='status'>
          {words} words, about {seconds} seconds to read
        </p>
      </div>
      <div className={styles.text} data-testid='resume-summary' ref={textRef}>
        {summarySections.map(({ title, period, lines }, section) => {
          const shown = (line: SummarySection['title']) =>
            length === 'long' || line.some(({ longOnly }) => !longOnly)
          return (
            shown(title) && (
              <section key={section}>
                <h3>
                  <Words line={title} length={length} id={`${section}-title`} />
                </h3>
                {shown(period) && (
                  <p className={styles.period}>
                    <Words line={period} length={length} id={`${section}-period`} />
                  </p>
                )}
                {lines.map(
                  (line, index) =>
                    shown(line) && (
                      <p key={index}>
                        <Words line={line} length={length} id={`${section}-${index}`} />
                      </p>
                    ),
                )}
              </section>
            )
          )
        })}
        <div className={styles.leaving} aria-hidden='true' ref={leavingRef} />
      </div>
    </>
  )
}
