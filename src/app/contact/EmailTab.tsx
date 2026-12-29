'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import ui from '@/components/examples/exampleUi'
import PanelHead from '@/components/PanelHead'
import { EMAIL } from '@/content/site'
import styles from './EmailTab.module.css'
import { createNotice, type Notice } from './noticeDrawing'

type Hold = {
  pointer: number
  /** A finger first has to show that it means to pull, not to scroll. */
  pulling: boolean
  x: number
  y: number
  time: number
}

/** A finger rests this long before a pull. One that is moving already scrolls the page. */
const REST_MS = 110

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(EMAIL)
    return true
  } catch {
    return false
  }
}

/** My email address on a notice with tear-off tabs. The button copies it without any of that. */
export default function EmailTab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const addressRef = useRef<HTMLElement>(null)
  const notice = useRef<Notice | null>(null)
  const hold = useRef<Hold | null>(null)
  const attempts = useRef(0)
  const [torn, setTorn] = useState(false)
  const [message, setMessage] = useState('')

  const copy = async () => {
    const attempt = ++attempts.current
    // Emptied first, so a second copy is announced as well.
    setMessage('')
    const copied = await copyAddress()
    const address = addressRef.current
    if (!address || attempt !== attempts.current) return
    if (copied) {
      notice.current?.stamp()
      setMessage('Copied. It’s ready to paste.')
      return
    }
    window.getSelection()?.selectAllChildren(address)
    setMessage('Your browser blocked the copy, so I selected the address for you.')
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const created = createNotice(canvas, EMAIL, setTorn)
    notice.current = created

    // Only a listener that is not passive can keep the page from scrolling.
    const onTouchMove = (event: TouchEvent) => {
      const held = hold.current
      if (!held) return
      if (!held.pulling) {
        const { clientX, clientY } = event.touches[0]
        const across = clientX - held.x
        const down = clientY - held.y
        // A finger that only presses harder also reports a move.
        if (!across && !down) return
        const box = canvas.getBoundingClientRect()
        // Upwards or sideways is the page's. The tabs only come off downwards.
        held.pulling =
          event.touches.length === 1 &&
          event.timeStamp - held.time >= REST_MS &&
          down > Math.abs(across) &&
          created.grab(held.x - box.left, held.y - box.top)
        if (!held.pulling) {
          hold.current = null
          return
        }
      }
      if (event.cancelable) event.preventDefault()
    }
    canvas.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      notice.current = null
      canvas.removeEventListener('touchmove', onTouchMove)
      created.destroy()
    }
  }, [])

  const placeOf = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top] as const
  }
  const start = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button > 0 || hold.current) return
    const touch = event.pointerType === 'touch'
    if (!touch) {
      if (!notice.current?.grab(...placeOf(event))) return
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    hold.current = {
      pointer: event.pointerId,
      pulling: !touch,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
    }
  }
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const held = hold.current
    if (held?.pulling && held.pointer === event.pointerId) notice.current?.drag(...placeOf(event))
  }
  const end = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const held = hold.current
    if (held?.pointer !== event.pointerId) return
    hold.current = null
    if (!held.pulling) return
    // A gesture the system took away was not a choice: the tab goes back and nothing is copied.
    const tore = notice.current?.release(event.type === 'pointercancel')
    // Letting go is the moment every browser allows a copy, with a mouse and with a finger.
    if (tore) void copy()
  }

  return (
    <>
      <PanelHead level='h2' title='Take a tab.'>
        Pull one down until it rips. My email goes with you.
      </PanelHead>
      <canvas
        ref={canvasRef}
        className={styles.notice}
        role='img'
        aria-label='A paper notice with my email address on tear-off tabs'
        data-testid='notice'
        data-torn={torn || undefined}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <p className={styles.address}>
        <strong ref={addressRef}>{EMAIL}</strong>
      </p>
      <p className={styles.message} role='status'>
        {message}
      </p>
      <div className={`${ui.bar} ${styles.actions}`}>
        <button
          type='button'
          className={`${ui.button} ${ui.primary}`}
          onClick={() => {
            // Copied right away: a browser may refuse it once the paper has torn.
            void copy()
            notice.current?.pull()
          }}
        >
          Copy email
        </button>
        <button
          type='button'
          className={`${ui.button} ${ui.plain}`}
          // Not `disabled`: that would drop the keyboard focus on its own press.
          aria-disabled={!torn || undefined}
          onClick={() => {
            if (!torn) return
            attempts.current++
            notice.current?.reset()
            setMessage('')
          }}
        >
          Put the tabs back
        </button>
      </div>
    </>
  )
}
