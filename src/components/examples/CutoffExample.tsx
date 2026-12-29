'use client'

import { useState, type CSSProperties } from 'react'
import { useReducedMotion } from './demoKit'
import ui from './exampleUi'
import styles from './CutoffExample.module.css'

/** Minutes after 4 PM. Orders placed before 5 PM go out the same day. */
const CUTOFF = 60
const CLOSING = 120
const WEEK = [
  { day: 'Friday', date: 8, open: true },
  { day: 'Saturday', date: 9, open: false },
  { day: 'Sunday', date: 10, open: false },
  { day: 'Monday', date: 11, open: true },
]
const FRIDAY = WEEK[0]
const MONDAY = WEEK[3]

type CalendarDay = { day: string; date: number; label: string }

function Calendar({ day, date, label }: CalendarDay) {
  return (
    <>
      <strong>{day}</strong>
      <b>{date}</b>
      <small>{label}</small>
    </>
  )
}

/** One minute past the Friday cutoff, and the promised day moves over the weekend. */
export default function CutoffExample() {
  const [minute, setMinute] = useState(CUTOFF - 1)
  const [direction, setDirection] = useState<1 | -1 | null>(null)
  /** The pages torn off on the way to the new date; each crossing starts a new stack. */
  const [flip, setFlip] = useState<{ id: number; days: typeof WEEK } | null>(null)
  const reduced = useReducedMotion()
  const late = minute >= CUTOFF
  const promised = late ? MONDAY : FRIDAY
  const hour = 16 + Math.floor(minute / 60)
  const time = `${hour}:${String(minute % 60).padStart(2, '0')}`

  // Hidden pages never finish tearing off, and would start again once motion is back.
  if (reduced && (flip || direction)) {
    setFlip(null)
    setDirection(null)
  }

  const moveTo = (value: number) => {
    const next = Math.min(CLOSING, Math.max(0, value))
    if (next === minute) return
    setMinute(next)
    if (reduced) return
    setDirection(next > minute ? 1 : -1)
    if (next >= CUTOFF === late) return
    const days = late ? [...WEEK].reverse() : WEEK
    setFlip({ id: (flip?.id ?? 0) + 1, days: days.slice(0, 3) })
  }

  return (
    <div className={styles.cutoff} data-testid='cutoff-example'>
      <p className={styles.sample}>Sample store · Orders placed before 5 PM arrive the same day.</p>
      <div className={styles.clock}>
        <b>Friday the 8th · Local time</b>
        <div className={styles.digits} data-direction={direction ?? undefined} aria-hidden='true'>
          {Array.from(time, (character, index) =>
            character === ':' ? (
              <i key={index}>:</i>
            ) : (
              <span key={index}>
                <span key={character}>{character}</span>
              </span>
            ),
          )}
        </div>
        <div className={styles.calendar} data-testid='promised-date'>
          <div className={styles.page}>
            <Calendar {...promised} label='Promised delivery' />
          </div>
          {flip?.days.map(({ day, date }, index) => (
            <div
              key={`${flip.id}-${day}`}
              className={`${styles.page} ${styles.torn}`}
              data-back={!late || undefined}
              style={{ '--order': index, zIndex: 4 - index } as CSSProperties}
              onAnimationEnd={() => {
                if (index === flip.days.length - 1) setFlip(null)
              }}
              aria-hidden='true'
            >
              <Calendar
                day={day}
                date={date}
                label={index ? 'Closed for the weekend' : 'Promised delivery'}
              />
            </div>
          ))}
        </div>
      </div>
      <div className={styles.week} data-late={late || undefined} aria-hidden='true'>
        {WEEK.map(({ day, date, open }) => (
          <span key={day} data-closed={!open || undefined} data-promised={promised.day === day}>
            {day.slice(0, 3)}
            <b>{date}</b>
          </span>
        ))}
      </div>
      <div className={styles.scrub}>
        <div aria-hidden='true'>
          <span>4 PM</span>
          <b>5 PM cutoff</b>
          <span>6 PM</span>
        </div>
        <input
          type='range'
          className={styles.range}
          style={{ '--at': `${(minute / CLOSING) * 100}%` } as CSSProperties}
          min='0'
          max={CLOSING}
          value={minute}
          aria-label='Local release time'
          aria-valuetext={`${time} Friday`}
          onChange={(event) => moveTo(Number(event.target.value))}
        />
      </div>
      <div className={styles.actions}>
        <button
          type='button'
          className={`${ui.button} ${styles.minute}`}
          aria-disabled={minute === 0 || undefined}
          aria-label='One minute earlier'
          onClick={() => moveTo(minute - 1)}
        >
          −1 min
        </button>
        <button
          type='button'
          className={`${ui.button} ${styles.jump}`}
          onClick={() => moveTo(late ? CUTOFF - 1 : CUTOFF)}
        >
          {late ? 'Try 4:59 PM' : 'Try 5:00 PM'}
        </button>
        <button
          type='button'
          className={`${ui.button} ${styles.minute}`}
          aria-disabled={minute === CLOSING || undefined}
          aria-label='One minute later'
          onClick={() => moveTo(minute + 1)}
        >
          +1 min
        </button>
      </div>
      <p className={styles.result} role='status'>
        {late
          ? 'Saturday and Sunday are closed. Delivery moves to Monday the 11th.'
          : 'Before the cutoff. Delivery stays on Friday the 8th.'}
      </p>
    </div>
  )
}
