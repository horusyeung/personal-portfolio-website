'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion, useReducedMotion } from './demoKit'
import { focusInView } from './focusInView'
import { dropComma, euro, readForPlace } from './prices'
import ui from './exampleUi'
import styles from './FixWalkthrough.module.css'

const STEPS = ['Slack', 'Jira ticket', 'AI review', 'AI writes it', 'Checks', 'Pull request']
const PATCH_STEP = 3
const LAST_STEP = STEPS.length - 1
const FLIGHT_MS = 520
/** Reading time per step, on top of the flight: the code and the test results get longer. */
const readingTime = (step: number) => (step === 4 ? 1500 : step === PATCH_STEP ? 1250 : 850)

type Round = 1 | 2
type Phase = 'start' | 'running' | 'decide' | 'end'

function Amount() {
  return (
    <span className={styles.amount} data-amount>
      1,50
    </span>
  )
}

function TestResult({ name, got, want }: { name: React.ReactNode; got: number; want: number }) {
  const passed = got === want
  return (
    <div className={styles.test}>
      <span>{name}</span>
      <b className={passed ? styles.passed : undefined}>
        {passed ? 'Passed' : 'Failed'}, {got}
      </b>
    </div>
  )
}

/** The functions printed on the card are the ones that run here. */
function StepCard({ step, round }: { step: number; round: Round }) {
  if (step === 0)
    return (
      <>
        <p className={styles.who}>Support</p>
        <p>
          A customer can’t pay. Our shop says <Amount /> isn’t a number.
        </p>
      </>
    )
  if (step === 1)
    return (
      <>
        <p>SHOP-12</p>
        <h3>Accept prices with a comma</h3>
        <p>
          The customer typed <Amount /> and expected to pay €1.50.
        </p>
      </>
    )
  if (step === 2)
    return (
      <>
        <h3>What the AI found</h3>
        <p>
          <Amount /> fails because the code reads it as a plain number.
        </p>
        <p>It suggests cleaning the text first.</p>
      </>
    )
  if (step === PATCH_STEP)
    return round === 1 ? (
      <>
        <p>
          price.js reads <Amount />
        </p>
        <div className={styles.code}>
          <div className={styles.removed}>- return Number(text)</div>
          <div className={styles.added}>
            + return Number(text.replace(&apos;,&apos;, &apos;&apos;))
          </div>
        </div>
      </>
    ) : (
      <>
        <p>
          price.js reads <Amount /> and the country
        </p>
        <div className={styles.code}>
          <div className={styles.removed}>
            - return Number(text.replace(&apos;,&apos;, &apos;&apos;))
          </div>
          <div className={styles.added}>+ const dot = (1.1).toLocaleString(place)[1]</div>
          <div className={styles.added}>
            {`+ return Number(text.split(dot)\n+   .map(p => p.replace(/\\D/g, '')).join('.'))`}
          </div>
        </div>
      </>
    )
  if (step === 4)
    return (
      <>
        {round === 1 ? (
          <>
            <TestResult name='1,000 becomes 1000' got={dropComma('1,000')} want={1000} />
            <div className={styles.test}>
              <span>
                <Amount />
              </span>
              <b className={styles.waiting}>Nobody tested this</b>
            </div>
          </>
        ) : (
          <>
            <TestResult name='1,000 in the US' got={readForPlace('1,000', 'en-US')} want={1000} />
            <TestResult
              name={
                <>
                  <Amount /> in Germany
                </>
              }
              got={readForPlace('1,50', 'de-DE')}
              want={1.5}
            />
          </>
        )}
        <div className={styles.test}>
          <span>Try it on an iPhone</span>
          <b className={styles.waiting}>Waiting for a person</b>
        </div>
      </>
    )
  const charged = round === 1 ? dropComma('1,50') : readForPlace('1,50', 'de-DE')
  return (
    <>
      <h3>Accept prices with a comma</h3>
      <p>
        {round === 1
          ? 'All checks passed.'
          : 'Both checks passed. The iPhone check is still waiting.'}
      </p>
      <div className={styles.deal}>
        <p>
          You type
          <br />
          <Amount />
        </p>
        <p>
          The shop charges
          <b className={charged === 1.5 ? styles.correct : styles.wrong} data-charged>
            {euro(charged)}
          </b>
        </p>
      </div>
    </>
  )
}

/** One report from Slack to the pull request, with the reader deciding at the end. */
export default function FixWalkthrough() {
  const [step, setStep] = useState(0)
  const [reach, setReach] = useState(0)
  const [round, setRound] = useState<Round>(1)
  const [phase, setPhase] = useState<Phase>('start')
  const [note, setNote] = useState('')
  const cardRef = useRef<HTMLDivElement>(null)
  const flightRef = useRef<HTMLSpanElement>(null)
  const mainRef = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion()
  /** With motion reduced the steps wait for the reader instead of playing. */
  const manual = reduced && phase === 'running'

  /**
   * The amount is the one thing that never leaves the card: it flies to its next place.
   * Each round keeps its own progress, so the corrected steps have to be reached again.
   */
  const show = (next: number, nextRound: Round = round) => {
    const card = cardRef.current
    const from = card?.querySelector('[data-amount]')?.getBoundingClientRect()
    const height = card?.offsetHeight ?? 0
    flushSync(() => {
      setStep(next)
      setRound(nextRound)
      setReach(nextRound === round ? Math.max(reach, next) : next)
    })
    const flight = flightRef.current
    const target = card?.querySelector<HTMLElement>('[data-amount]')
    if (!card || !from || !flight || !target || prefersReducedMotion()) return
    const box = card.parentElement!.getBoundingClientRect()
    const to = target.getBoundingClientRect()
    const { fontSize, padding } = getComputedStyle(target)
    Object.assign(flight.style, { fontSize, padding })
    const at = (t: number, lift = 0) => {
      const x = from.left + (to.left - from.left) * t - box.left
      const y = from.top + (to.top - from.top) * t - box.top - lift
      const scale = from.height / to.height + (1 - from.height / to.height) * t
      return `translate(${x}px, ${y}px) scale(${scale})`
    }
    const timing = { duration: FLIGHT_MS, easing: 'cubic-bezier(.65, 0, .35, 1)' }
    flight.animate(
      [
        { transform: at(0), visibility: 'visible' },
        { transform: at(0.5, 16), visibility: 'visible' },
        { transform: at(1), visibility: 'visible' },
      ],
      timing,
    )
    target.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], timing)
    card.firstElementChild?.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }],
      timing,
    )
    card.animate([{ height: `${height}px` }, { height: `${card.offsetHeight}px` }], {
      duration: 500,
      easing: 'cubic-bezier(.22, 1, .36, 1)',
    })
  }

  const advance = useEffectEvent(() => {
    if (step < LAST_STEP) {
      show(step + 1)
      return
    }
    flushSync(() => {
      setPhase(round === 1 ? 'decide' : 'end')
      setNote(
        round === 1
          ? 'Would you ship it?'
          : 'Better. I’d still wait for the iPhone check before shipping.',
      )
    })
    // The reader just pressed that button, and the note above it can take a second line.
    if (reduced) focusInView(mainRef.current)
  })

  useEffect(() => {
    if (phase !== 'running' || (reduced && step < LAST_STEP)) return
    const reading = step === LAST_STEP ? 0 : readingTime(step)
    const timer = window.setTimeout(() => advance(), reduced ? 0 : FLIGHT_MS + reading)
    return () => window.clearTimeout(timer)
  }, [phase, step, reduced])

  const run = (from: number, nextRound: Round) => {
    setNote('')
    setPhase('running')
    show(from, nextRound)
  }

  const jumpTo = (next: number) => {
    if (next > reach || next === step) return
    if (reach === LAST_STEP) setPhase(round === 1 ? 'decide' : 'end')
    else if (!manual) setPhase('start')
    show(next)
  }

  const shipAnyway = () => {
    setNote(`Good thing this is a demo. A €1.50 order would cost ${euro(dropComma('1,50'))}.`)
    if (prefersReducedMotion()) return
    cardRef.current
      ?.querySelector('[data-charged]')
      ?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
        { duration: 420 },
      )
  }

  const startOver = () => {
    setPhase('start')
    setNote('')
    show(0, 1)
    focusInView(mainRef.current)
  }

  // One element for every phase, so keyboard focus survives while the steps play.
  const main = {
    start: { label: 'Review the fix', onClick: () => run(1, round) },
    running: manual
      ? { label: 'Next step', onClick: () => show(Math.min(step + 1, LAST_STEP)) }
      : { label: 'Reviewing…', onClick: () => {} },
    decide: { label: 'Send it back', onClick: () => run(PATCH_STEP, 2) },
    end: { label: 'Start over', onClick: startOver },
  }[phase]

  return (
    <div
      className={styles.walkthrough}
      data-testid='fix-walkthrough'
      data-phase={manual ? 'manual' : phase}
    >
      <ol className={styles.way}>
        {STEPS.map((name, index) => (
          <li key={name}>
            <button
              type='button'
              aria-label={name}
              aria-current={index === step ? 'step' : undefined}
              data-past={index < step || undefined}
              disabled={index > reach}
              onClick={() => jumpTo(index)}
            >
              {name}
            </button>
          </li>
        ))}
      </ol>
      <div className={styles.box}>
        <div
          className={styles.card}
          ref={cardRef}
          data-step={step}
          // A step the reader asked for is read out. The ones that play by themselves are not.
          aria-live={phase === 'running' && !manual ? 'off' : 'polite'}
        >
          <div className={styles.inside}>
            <StepCard step={step} round={round} />
          </div>
        </div>
        <span className={`${styles.amount} ${styles.flight}`} ref={flightRef} aria-hidden='true'>
          1,50
        </span>
      </div>
      <p className={`${ui.status} ${styles.after}`} role='status'>
        {note}
      </p>
      <div className={`${ui.bar} ${styles.bar}`}>
        <button
          ref={mainRef}
          type='button'
          className={`${ui.button}${phase === 'end' ? '' : ` ${ui.primary}`}`}
          aria-disabled={(phase === 'running' && !manual) || undefined}
          onClick={main.onClick}
        >
          {main.label}
        </button>
        {phase === 'decide' && (
          <button type='button' className={ui.button} onClick={shipAnyway}>
            Ship it
          </button>
        )}
      </div>
      <p className={ui.note}>A sample bug. The code on the card really runs in this page.</p>
    </div>
  )
}
