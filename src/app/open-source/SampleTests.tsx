'use client'

import { useEffect, useId, useRef, useState } from 'react'
import ui from '@/components/examples/exampleUi'
import PanelHead from '@/components/PanelHead'
import { tween } from '@/components/panelKit'
import styles from './SampleTests.module.css'

const BREAKS = ['Shrink the button', 'Fade the text', 'Remove the label']
const SMALL = 0
const FADED = 1
const UNNAMED = 2

const MIN_CONTRAST = 4.5
const MIN_TARGET = 44
/** The height of the scanning light, which starts above the page and ends below it. */
const LIGHT = 64

type Result = { ok: boolean; badge: string; text: string }

/** Relative luminance of a computed color, as WCAG defines it. */
function luminance(color: string) {
  const [r, g, b] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
    const value = Number(part) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

/** Everything here is read from the sample as it is right now. */
function measure(page: HTMLElement, text: HTMLElement, box: HTMLInputElement, button: HTMLElement) {
  const ratio = contrast(getComputedStyle(text).color, getComputedStyle(page).backgroundColor)
  const readable = ratio >= MIN_CONTRAST
  const name = [...(box.labels ?? [])].map((label) => label.textContent.trim()).join(' ')
  const { width, height } = button.getBoundingClientRect()
  const large = Math.round(width) >= MIN_TARGET && Math.round(height) >= MIN_TARGET
  const tall = Math.round(height)
  return [
    {
      ok: readable,
      badge: `${ratio.toFixed(1)} to 1`,
      text: `${readable ? 'Text stands out' : 'Text is too pale'}, ${ratio.toFixed(1)} to 1`,
    },
    {
      ok: Boolean(name),
      badge: name ? `Name: ${name}` : 'No name',
      text: name ? `The box is called “${name}”` : 'The box has no name',
    },
    {
      ok: large,
      badge: `${Math.round(width)} by ${tall}`,
      text: `${large ? 'Button fits a thumb' : 'Button is too small'}, ${tall} tall`,
    },
  ] satisfies Result[]
}

/** Three real checks of a sample page a visitor can break. It never touches the contact form. */
export default function SampleTests() {
  const id = useId()
  const pageRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLParagraphElement>(null)
  const boxRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLSpanElement>(null)
  const lightRef = useRef<HTMLDivElement>(null)
  const stopScan = useRef<(() => void) | null>(null)
  const [broken, setBroken] = useState([false, false, false])
  const [results, setResults] = useState<Result[]>([])
  const [shown, setShown] = useState(-1)
  const [scanning, setScanning] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [summary, setSummary] = useState('')

  useEffect(() => () => stopScan.current?.(), [])

  const change = (index: number) => {
    // Results describe the page as it was, so a change withdraws them.
    stopScan.current?.()
    setScanning(false)
    setResults([])
    setShown(-1)
    setSummary('')
    setBroken(broken.map((on, i) => (i === index ? !on : on)))
  }

  const run = () => {
    const [page, text, box, button] = [
      pageRef.current,
      textRef.current,
      boxRef.current,
      buttonRef.current,
    ]
    if (scanning || !page || !text || !box || !button) return
    const found = measure(page, text, box, button)
    const top = page.getBoundingClientRect().top
    const passes = [text, box, button].map((part) => part.getBoundingClientRect().bottom - top)
    const travel = page.offsetHeight + LIGHT
    let count = 0
    setResults([])
    setShown(-1)
    setSummary('')
    setScanning(true)
    stopScan.current = tween(
      1500,
      (progress) => {
        if (lightRef.current) {
          lightRef.current.style.transform = `translateY(${progress * travel}px)`
        }
        const reached = passes.filter((bottom) => progress * travel >= bottom).length
        if (reached === count) return
        count = reached
        setResults(found.slice(0, count))
      },
      () => {
        const failed = found.filter(({ ok }) => !ok)
        setResults(found)
        setScanning(false)
        setHasRun(true)
        setShown(found.findIndex(({ ok }) => !ok))
        setSummary(
          failed.length
            ? `${found.length - failed.length} of ${found.length} checks passed. ${failed.map((result) => result.text).join('. ')}.`
            : `All ${found.length} checks passed.`,
        )
      },
    )
  }

  const outline = (index: number) => {
    const result = shown === index ? results[index] : undefined
    return {
      state: result && (result.ok ? 'passed' : 'failed'),
      badge: result && <b className={styles.badge}>{result.badge}</b>,
    }
  }
  const [text, box, button] = [outline(0), outline(1), outline(2)]

  return (
    <>
      <PanelHead level='h3' title='Test this page.'>
        Break something in the little page, then run the checks.
      </PanelHead>
      <div className={styles.pair}>
        {/* A picture of a page: nothing in it can be used, focused or read out half broken. */}
        <div
          ref={pageRef}
          className={styles.page}
          data-small={broken[SMALL] || undefined}
          data-faded={broken[FADED] || undefined}
          data-testid='sample-page'
          inert
        >
          <p className={styles.title}>Say hello</p>
          <div className={styles.part} data-result={text.state}>
            <p ref={textRef} className={styles.words}>
              Tell me about your team and what you’re building.
            </p>
            {text.badge}
          </div>
          <label className={styles.label} htmlFor={broken[UNNAMED] ? undefined : `${id}-email`}>
            {!broken[UNNAMED] && 'Your email'}
          </label>
          <div className={styles.part} data-result={box.state} data-badge='above'>
            <input ref={boxRef} id={`${id}-email`} type='email' autoComplete='off' readOnly />
            {box.badge}
          </div>
          <div className={styles.part} data-result={button.state} data-badge='above' data-hug>
            <span ref={buttonRef} className={styles.send}>
              Send
            </span>
            {button.badge}
          </div>
          <div ref={lightRef} className={styles.light} hidden={!scanning} />
        </div>

        <div>
          <div className={styles.breaks} role='group' aria-labelledby={`${id}-breaks`}>
            <h4 id={`${id}-breaks`}>Break it</h4>
            {BREAKS.map((name, index) => (
              <button
                key={name}
                type='button'
                role='switch'
                aria-checked={broken[index]}
                onClick={() => change(index)}
              >
                {name}
                <i />
              </button>
            ))}
          </div>
          <div className={styles.results}>
            {results.length > 0 && (
              <>
                <h4 id={`${id}-results`}>Results</h4>
                <ul aria-labelledby={`${id}-results`}>
                  {results.map((result, index) => (
                    <li key={index}>
                      <button
                        type='button'
                        data-result={result.ok ? 'passed' : 'failed'}
                        aria-pressed={shown === index}
                        onClick={() => setShown(index)}
                      >
                        <svg viewBox='0 0 20 20' aria-hidden='true'>
                          <path d={result.ok ? 'M4 10.5l4 4 8-9' : 'M5 5l10 10M15 5L5 15'} />
                        </svg>
                        <span className={styles.spoken}>{result.ok ? 'Passed: ' : 'Failed: '}</span>
                        {result.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </div>
      <div className={ui.bar}>
        <button
          type='button'
          className={`${ui.button} ${ui.primary}`}
          // Not `disabled`: that would drop the keyboard focus during the scan.
          aria-disabled={scanning || undefined}
          onClick={run}
        >
          {hasRun ? 'Run them again' : 'Run the checks'}
        </button>
      </div>
      <p className={styles.spoken} role='status'>
        {summary}
      </p>
      <p className={ui.note}>
        Three real checks, measured live. It’s a limited check, not a full accessibility review.
      </p>
    </>
  )
}
