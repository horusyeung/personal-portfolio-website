'use client'

import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import ui from '@/components/examples/exampleUi'
import PanelHead from '@/components/PanelHead'
import { LOCATION } from '@/content/site'
import { createCodeView, type CodeView } from './codeDrawing'
import { CARD, contactCard } from './contactCard'
import { encodeQr } from './qrCode'
import styles from './SaveDetails.module.css'

/** Long enough to answer a browser that first asks whether to download the file. */
const KEEP_FILE_MS = 60_000

function saveFile() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([contactCard()], { type: 'text/vcard' }))
  link.download = 'horus-yeung.vcf'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), KEEP_FILE_MS)
}

/** My public details as a contact file, or as a code for another phone. Both are made right here. */
export default function SaveDetails() {
  const codeId = useId()
  const cardRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef<CodeView | null>(null)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!canvasRef.current) return
    const created = createCodeView(canvasRef.current, encodeQr(contactCard()))
    view.current = created
    return () => {
      view.current = null
      created.destroy()
    }
  }, [])

  const toggle = () => {
    lieFlat()
    view.current?.show(!scanning)
    setScanning(!scanning)
    setMessage('')
  }

  const lean = (event: PointerEvent) => {
    const card = cardRef.current
    if (!card || event.pointerType !== 'mouse') return
    const box = card.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    card.style.setProperty('--light-x', `${x * 100}%`)
    card.style.setProperty('--light-y', `${y * 100}%`)
    // A camera reads the code best when the card lies still.
    if (scanning) return
    card.style.setProperty('--turn-y', `${(x - 0.5) * 11}deg`)
    card.style.setProperty('--turn-x', `${(0.5 - y) * 9}deg`)
  }
  const lieFlat = () => {
    cardRef.current?.style.removeProperty('--turn-x')
    cardRef.current?.style.removeProperty('--turn-y')
  }

  return (
    <>
      <PanelHead level='h2' title='Keep my details.'>
        Save a contact file or scan the QR code with another phone.
      </PanelHead>
      <div className={`${ui.bar} ${styles.actions}`}>
        <button
          type='button'
          className={`${ui.button} ${ui.primary}`}
          onClick={() => {
            saveFile()
            setMessage('Open the file to add me to your contacts.')
          }}
        >
          Save contact
        </button>
        <button
          type='button'
          className={ui.button}
          aria-expanded={scanning}
          aria-controls={codeId}
          onClick={toggle}
        >
          {scanning ? 'Hide QR code' : 'Show QR code'}
        </button>
      </div>
      <p className={styles.message} role='status'>
        {message}
      </p>
      <div className={styles.hold}>
        <div
          ref={cardRef}
          className={styles.card}
          data-testid='contact-card'
          data-scanning={scanning || undefined}
          onPointerEnter={() => view.current?.drift()}
          onPointerMove={lean}
          onPointerLeave={lieFlat}
        >
          <div className={styles.details}>
            <p className={styles.name}>{CARD.name}</p>
            <p>{CARD.title}</p>
            <p>{LOCATION}</p>
            <p className={styles.way}>{CARD.email}</p>
            <p className={styles.way}>{CARD.website.replace('https://', '')}</p>
          </div>
          <canvas
            ref={canvasRef}
            id={codeId}
            className={styles.code}
            role='img'
            aria-label='QR code with my contact details'
            aria-hidden={!scanning}
          />
        </div>
      </div>
    </>
  )
}
