'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion } from './demoKit'
import { focusInView } from './focusInView'
import ui from './exampleUi'
import styles from './ReportsExample.module.css'

/** The request each report made, up to the last one it reached. The Pay tap sits at 64. */
const PAY_TAP = 'M-180 30 H35 l6 -3 6 5 5 -2 H58 L64 6 L70 51 L76 21 L82 30'
const CART = 'H119 L126 18 L133 38 L139 30 H156'
const PAYMENT = 'l7 -7 5 11 5 -4 H212 L217 14 L222 44 L227 30 H251 L256 6 L263 53 L269 30 H283'
const INVENTORY = 'L163 9 L168 53 L175 30 H181'

const REPORTS = [
  { name: 'iOS', time: '09:01:31', shift: -9, end: 283, failure: 'Payment', code: 503 },
  { name: 'Web', time: '09:01:33', shift: 14, end: 283, failure: 'Payment', code: 503 },
  { name: 'Android', time: '09:01:35', shift: 33, end: 181, failure: 'Inventory', code: 409 },
]
/** The report that never reached payments. */
const UNRELATED = 2

type Stage = 'clock' | 'aligned' | 'split'

/** Three identical complaints, two causes: line the traces up to see where they part. */
export default function ReportsExample() {
  const [stage, setStage] = useState<Stage>('clock')
  const [picked, setPicked] = useState<number | null>(null)
  const [wrongSplit, setWrongSplit] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const aligned = stage === 'aligned'

  const focusReport = (index: number) =>
    focusInView(boardRef.current?.querySelectorAll('button')[index])

  const align = () => {
    flushSync(() => setStage('aligned'))
    focusReport(0)
  }

  const pick = (index: number) => {
    setPicked(index)
    setWrongSplit(false)
  }

  const split = (index: number) => {
    if (index !== UNRELATED) {
      flushSync(() => setWrongSplit(true))
      focusReport(index)
      return
    }
    flushSync(() => setStage('split'))
    focusInView(actionRef.current)
    if (prefersReducedMotion()) return
    Array.from(boardRef.current?.children ?? []).forEach((ticket, position) =>
      ticket.animate(
        [
          { opacity: 0, transform: `translateY(${position ? -28 : 28}px) scale(.9)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 500, easing: 'ease-out' },
      ),
    )
  }

  const reset = () => {
    flushSync(() => {
      setStage('clock')
      setPicked(null)
      setWrongSplit(false)
    })
    focusInView(actionRef.current)
  }

  let note = 'Match the moment each shopper tapped Pay.'
  if (stage === 'split')
    note = 'Two ticket drafts. An engineer can investigate each failure separately.'
  else if (wrongSplit)
    note = 'iOS and Web share the same payment outage. Which request stopped earlier?'
  else if (picked === UNRELATED)
    note = 'Android stopped at the inventory check. It never reached payments.'
  else if (picked !== null)
    note = 'This trace reached payments. Look for another report with the same last request.'
  else if (aligned) note = 'Which report belongs in a separate ticket? Pick a trace.'

  return (
    <div className={styles.reports} data-testid='reports-example' data-stage={stage}>
      {stage === 'split' ? (
        <div className={styles.tickets} ref={boardRef}>
          <div className={styles.ticket}>
            <div>
              <b>Payments unavailable</b>
              <small>iOS and Web · Service error</small>
            </div>
            <strong>503</strong>
          </div>
          <div className={styles.ticket}>
            <div>
              <b>Stock conflict</b>
              <small>Android · Before payment</small>
            </div>
            <strong>409</strong>
          </div>
        </div>
      ) : (
        <div className={styles.board} ref={boardRef} data-aligned={aligned || undefined}>
          <div className={styles.marker}>{aligned ? 'Pay tapped' : 'Clock time'}</div>
          {REPORTS.map(({ name, time, shift, end, failure, code }, index) => (
            <button
              key={name}
              type='button'
              className={styles.trace}
              aria-label={
                aligned
                  ? `${name}, ${index === UNRELATED ? 'inventory conflict 409' : 'payment unavailable 503'}`
                  : `Inspect ${name} report, ${time}`
              }
              aria-pressed={aligned && picked !== null ? picked === index : undefined}
              onClick={() => (aligned ? pick(index) : align())}
            >
              <b>
                {name}
                <small>{time}</small>
              </b>
              <span className={styles.strip}>
                <span style={{ '--shift': `${shift}%` } as CSSProperties}>
                  <svg viewBox='0 0 400 60' preserveAspectRatio='none' aria-hidden='true'>
                    <path d={`${PAY_TAP} ${CART} ${index === UNRELATED ? INVENTORY : PAYMENT}`} />
                    {/* A round cap stays a circle however the strip stretches. */}
                    <path className={styles.end} d={`M${end} 30h.01`} />
                  </svg>
                </span>
              </span>
              <em>
                {failure}
                <small>{code}</small>
              </em>
            </button>
          ))}
        </div>
      )}
      <p className={`${ui.status} ${styles.note}`} role='status'>
        {note}
      </p>
      <div className={`${ui.bar} ${styles.bar}`}>
        {stage === 'clock' && (
          <button
            ref={actionRef}
            type='button'
            className={`${ui.button} ${ui.primary}`}
            onClick={align}
          >
            Align on Pay
          </button>
        )}
        {aligned && picked !== null && !wrongSplit && (
          <button
            type='button'
            className={`${ui.button} ${ui.primary}`}
            onClick={() => split(picked)}
          >
            Split {REPORTS[picked].name} out
          </button>
        )}
        {aligned && (
          <button type='button' className={`${ui.button} ${ui.plain}`} onClick={reset}>
            Reset
          </button>
        )}
        {stage === 'split' && (
          <button
            ref={actionRef}
            type='button'
            className={`${ui.button} ${ui.primary}`}
            onClick={reset}
          >
            Try again
          </button>
        )}
      </div>
    </div>
  )
}
