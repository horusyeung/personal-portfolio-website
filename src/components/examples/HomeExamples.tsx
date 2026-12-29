'use client'

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react'
import { flushSync } from 'react-dom'
import { refreshScrollPositions } from '@/lib/gsap'
import CheckoutExample from './CheckoutExample'
import LazyScene, { preloadScene } from './LazyScene'
import { prefersReducedMotion } from './motionPreference'
import {
  EXAMPLES_ID,
  exampleOrder,
  examples,
  exampleTopics,
  nextExample,
  type ExampleId,
} from './exampleList'
import shared from './ExampleUi.module.css'
import styles from './HomeExamples.module.css'

export type HomeExamplesHandle = {
  /** Shows an example from its start and moves the reader and focus to its question. */
  open: (id: ExampleId) => void
}

const preload = (id: ExampleId) => {
  if (id !== 'checkout') preloadScene(id)
}

/** Owns the one active example. The system diagram above keeps its own state. */
export default function HomeExamples({ ref }: { ref?: Ref<HomeExamplesHandle> }) {
  const [active, setActive] = useState<ExampleId>('checkout')
  // Opening an example always starts it over, including the one already on screen.
  const [visit, setVisit] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const headingId = useId()

  const open = (id: ExampleId) => {
    flushSync(() => {
      setActive(id)
      setVisit((value) => value + 1)
      setMenuOpen(false)
    })
    headingRef.current?.focus({ preventScroll: true })
    // Land on the same point for every example, however tall the last one was.
    sectionRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    if (prefersReducedMotion()) return
    sceneRef.current?.querySelector('[data-testid=example-stage]')?.animate(
      [
        { opacity: 0.5, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 300, easing: 'ease-out' },
    )
  }

  useImperativeHandle(ref, () => ({ open }))

  // Examples and the menu differ in height, which moves every scroll reveal below this section.
  useEffect(() => {
    const section = sectionRef.current
    if (!section || typeof ResizeObserver === 'undefined') return
    let height = section.offsetHeight
    let timer = 0
    const observer = new ResizeObserver(() => {
      if (section.offsetHeight === height) return
      height = section.offsetHeight
      window.clearTimeout(timer)
      timer = window.setTimeout(refreshScrollPositions, 120)
    })
    observer.observe(section)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [])

  const toggleMenu = () => {
    flushSync(() => setMenuOpen(!menuOpen))
    const menu = menuRef.current
    if (menuOpen || !menu) return
    if (menu.getBoundingClientRect().bottom > window.innerHeight)
      menuButtonRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !menuOpen) return
    setMenuOpen(false)
    menuButtonRef.current?.focus()
  }

  const { question, lead } = examples[active]
  const next = nextExample(active)

  return (
    <section
      ref={sectionRef}
      id={EXAMPLES_ID}
      className={`${shared.tokens} ${styles.play}`}
      aria-labelledby={headingId}
      // Clicks on plain text, and on buttons in Safari, keep the focus here so Escape works.
      tabIndex={-1}
      data-testid='examples-section'
      data-example={active}
      onKeyDown={closeOnEscape}
    >
      <div className={styles.content}>
        <div className={styles.scene} ref={sceneRef}>
          <div className={styles.question}>
            <h2 id={headingId} ref={headingRef} tabIndex={-1}>
              {question}
            </h2>
            <p>{lead}</p>
          </div>
          {active === 'checkout' ? (
            <CheckoutExample key={visit} />
          ) : (
            <div className={styles.object} data-testid='example-stage'>
              <LazyScene key={visit} id={active} />
            </div>
          )}
        </div>
        <div className={styles.browse}>
          <button
            type='button'
            className={`${styles.text} ${styles.next}`}
            data-testid='example-next'
            onClick={() => open(next)}
            onPointerEnter={() => preload(next)}
            onFocus={() => preload(next)}
          >
            Next{' '}
            <span>
              {examples[next].question}&nbsp;<span aria-hidden='true'>→</span>
            </span>
          </button>
          <button
            ref={menuButtonRef}
            type='button'
            className={`${styles.text} ${styles.all}`}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={toggleMenu}
          >
            All {exampleOrder.length} examples
            <svg viewBox='0 0 16 16' aria-hidden='true' focusable='false'>
              <path d='m3 6 5 5 5-5' />
            </svg>
          </button>
        </div>
        <div
          ref={menuRef}
          id={menuId}
          className={styles.cases}
          data-testid='example-menu'
          hidden={!menuOpen}
        >
          {menuOpen &&
            exampleTopics.map(({ title, ids }) => (
              <div key={title}>
                <h3>{title}</h3>
                <ul>
                  {ids.map((id) => (
                    <li key={id}>
                      <button
                        type='button'
                        className={styles.text}
                        aria-current={id === active ? 'true' : undefined}
                        onClick={() => open(id)}
                        onPointerEnter={() => preload(id)}
                        onFocus={() => preload(id)}
                      >
                        {examples[id].action}
                        {id === active && <span aria-hidden='true'> ✓</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      </div>
    </section>
  )
}
