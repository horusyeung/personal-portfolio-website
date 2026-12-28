'use client'

import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import LazyScene, { preloadScene } from './LazyScene'
import ui from './exampleUi'
import shared from './ExampleUi.module.css'
import styles from './Signature.module.css'

/** Signs the page off in type. A visitor can draw one letter to restyle it. */
export default function Signature() {
  const [open, setOpen] = useState(false)
  const openRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const headingId = useId()

  const show = () => {
    flushSync(() => setOpen(true))
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.closest('section')?.scrollIntoView({
      block: 'nearest',
      behavior: 'instant',
    })
  }
  const close = () => {
    flushSync(() => setOpen(false))
    openRef.current?.focus()
  }

  if (!open)
    return (
      <div className={`${shared.tokens} ${styles.signature}`} data-testid='signature'>
        <p className={styles.typed}>Horus Yeung</p>
        <button
          ref={openRef}
          type='button'
          className={`${ui.button} ${ui.plain} ${styles.draw}`}
          onClick={show}
          onPointerEnter={() => preloadScene('signature')}
          onFocus={() => preloadScene('signature')}
        >
          Draw an H
        </button>
      </div>
    )

  return (
    <section
      className={`${shared.tokens} ${styles.signature} ${styles.panel}`}
      aria-labelledby={headingId}
      // Safari gives a clicked button no focus; the panel takes it, so Escape still closes.
      tabIndex={-1}
      data-testid='signature'
      data-open='true'
      onKeyDown={(event) => {
        if (event.key === 'Escape') close()
      }}
    >
      <div className={styles.top}>
        <span>Signature</span>
        <button type='button' className={`${ui.button} ${ui.plain}`} onClick={close}>
          Close <span aria-hidden='true'>×</span>
        </button>
      </div>
      <div className={styles.content}>
        <h3 id={headingId} ref={headingRef} tabIndex={-1}>
          Draw one letter.
        </h3>
        <p className={styles.prompt}>Draw an H. The rest of my name will copy your hand.</p>
        <LazyScene id='signature' />
      </div>
    </section>
  )
}
