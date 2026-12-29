'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { prefersReducedMotion } from './motionPreference'
import LazyScene from './LazyScene'
import { focusInView } from './focusInView'
import { dropComma, readForPlace } from './prices'
import shell from './HomeExamples.module.css'
import styles from './CheckoutExample.module.css'

type Verdict = 'ship' | 'return'

const ENTERED = '1,50'

const VERDICTS: Record<Verdict, { message: string; check: string }> = {
  ship: {
    message:
      'That would charge 100 times too much. The test checked 1,000 but missed the decimal comma in 1,50.',
    check: 'Missed by the tests',
  },
  return: {
    message:
      'The AI removed the comma. I’d test both 1,50 and 1,000 before shipping. The corrected total is €1.50.',
    check: 'Decimal test passed',
  },
}

/** The customer's separator travels from what they typed into the corrected total. */
function returnTheComma(charge: HTMLElement, entered: HTMLElement, previousWidth: number) {
  const [whole, dot, cents] = charge.children
  const start = entered.getBoundingClientRect()
  const end = dot.getBoundingClientRect()
  const dx = start.left + start.width * 0.36 - end.left
  const dy = start.bottom - end.bottom
  const offset = charge.getBoundingClientRect().width - previousWidth
  const settle = { duration: 620, easing: 'cubic-bezier(.28,.78,.32,1)' }
  whole.animate([{ transform: `translateX(${offset}px)` }, { transform: 'none' }], settle)
  cents.animate(
    [{ transform: `translateX(${offset - end.width}px)` }, { transform: 'none' }],
    settle,
  )
  dot.animate(
    [
      { transform: `translate(${dx}px,${dy}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${dx}px,${dy}px) scale(1.1)`, opacity: 1, offset: 0.2 },
      { transform: 'translate(-14px,-28px) scale(1.55)', opacity: 1, offset: 0.62 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 650, easing: 'ease-in-out' },
  )
}

function Receipt({
  verdict,
  slipRef,
}: {
  verdict: Verdict | null
  slipRef: React.RefObject<HTMLDivElement | null>
}) {
  const [printed, setPrinted] = useState(false)
  const amount = verdict === 'return' ? readForPlace(ENTERED, 'de-DE') : dropComma(ENTERED)
  const [whole, cents] = amount.toFixed(2).split('.')

  // Feed the paper when it enters the viewport, including on an ordinary scroll from the hero.
  useEffect(() => {
    const slip = slipRef.current
    if (!slip || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      setPrinted(true)
    })
    observer.observe(slip)
    return () => observer.disconnect()
  }, [slipRef])

  return (
    <div className={styles.printer}>
      <div className={styles.slot} />
      <div className={styles.roll}>
        <div
          ref={slipRef}
          className={`${styles.slip}${printed ? ` ${styles.printed}` : ''}`}
          data-verdict={verdict ?? undefined}
          data-testid='receipt'
        >
          <div className={styles.store}>
            <svg viewBox='0 0 32 32' fill='none' aria-hidden='true' focusable='false'>
              <path
                d='M5 10h22l2 18H3zM11 13V8a5 5 0 0 1 10 0v5'
                stroke='currentColor'
                strokeWidth='2'
                strokeLinejoin='round'
                strokeLinecap='round'
              />
            </svg>
            Sample checkout
          </div>
          <div className={styles.entered}>
            Customer entered <b data-entered>{ENTERED}</b>
          </div>
          <div className={styles.charge}>
            Total charged{' '}
            <strong data-charge data-testid='receipt-total'>
              <span>€{whole}</span>
              <span>.</span>
              <span>{cents}</span>
            </strong>
          </div>
          <div className={styles.check} data-testid='receipt-check'>
            {verdict !== 'ship' && (
              <svg width='18' height='18' viewBox='0 0 18 18' fill='none' aria-hidden='true'>
                <circle cx='9' cy='9' r='8' fill='currentColor' />
                <path
                  d='m5 9 2.7 2.7L13 6'
                  stroke='white'
                  strokeLinecap='round'
                  strokeWidth='1.8'
                />
              </svg>
            )}
            <span>{verdict ? VERDICTS[verdict].check : 'All checks passed'}</span>
          </div>
          <div className={styles.barcode} aria-hidden='true' />
        </div>
      </div>
    </div>
  )
}

/** The decision comes first; the longer Slack-to-code walkthrough is optional. */
export default function CheckoutExample() {
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [walkthrough, setWalkthrough] = useState(false)
  // A new receipt prints for every attempt.
  const [attempt, setAttempt] = useState(0)
  const slipRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const returnRef = useRef<HTMLButtonElement>(null)
  const shipRef = useRef<HTMLButtonElement>(null)
  const journeyRef = useRef<HTMLButtonElement>(null)

  const decide = (next: Verdict) => {
    const slip = slipRef.current
    const previousWidth = slip?.querySelector('[data-charge]')?.getBoundingClientRect().width ?? 0
    flushSync(() => setVerdict(next))
    // "Send it back" leaves the page with the correction, so its focus moves to "Try again".
    // After either verdict that button sits lower, because the message is new above it.
    focusInView(shipRef.current)
    const charge = slip?.querySelector<HTMLElement>('[data-charge]')
    const entered = slip?.querySelector<HTMLElement>('[data-entered]')
    if (!charge || !entered || prefersReducedMotion()) return
    if (next === 'return') returnTheComma(charge, entered, previousWidth)
    else
      charge.animate(
        [0, 7, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 410, easing: 'ease-out' },
      )
  }

  const startAgain = () => {
    setVerdict(null)
    setAttempt((value) => value + 1)
  }

  const retry = () => {
    flushSync(startAgain)
    focusInView(returnRef.current)
  }

  const toggleWalkthrough = () => {
    flushSync(() => {
      if (walkthrough) startAgain()
      setWalkthrough(!walkthrough)
    })
    // The steps come before this button, so Tab has to continue from the stage. It is there
    // before the steps have loaded, and closing gives the focus back.
    stageRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    focusInView(walkthrough ? journeyRef.current : stageRef.current)
  }

  let message = ''
  if (walkthrough) message = 'See how a customer report turns into a ticket, a patch and a test.'
  else if (verdict) message = VERDICTS[verdict].message

  return (
    <>
      <div
        className={shell.object}
        ref={stageRef}
        role='group'
        aria-label={walkthrough ? 'The fix, from Slack to code' : 'Sample receipt'}
        tabIndex={-1}
        data-testid='example-stage'
      >
        {walkthrough ? (
          <LazyScene id='walkthrough' />
        ) : (
          <Receipt key={attempt} verdict={verdict} slipRef={slipRef} />
        )}
      </div>
      <div className={shell.choice}>
        <div className={styles.verdict} role='status' data-testid='example-verdict'>
          {message}
        </div>
        <div className={styles.actions} hidden={walkthrough}>
          <button
            ref={returnRef}
            type='button'
            hidden={verdict === 'return'}
            onClick={() => decide('return')}
          >
            Send it back
          </button>
          <button ref={shipRef} type='button' onClick={verdict ? retry : () => decide('ship')}>
            {verdict ? 'Try again' : 'Ship it'}
          </button>
        </div>
        <button
          ref={journeyRef}
          type='button'
          className={`${shell.text} ${styles.journey}`}
          onClick={toggleWalkthrough}
        >
          {walkthrough ? 'Back to the receipt' : 'Follow the fix from Slack to code'}
          <span aria-hidden='true'>›</span>
        </button>
        {verdict && (
          <Link href='/experience' className={`${shell.text} ${styles.work}`}>
            How I used AI at Juno<span aria-hidden='true'>↗</span>
          </Link>
        )}
      </div>
    </>
  )
}
