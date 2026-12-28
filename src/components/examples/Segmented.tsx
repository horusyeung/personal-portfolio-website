'use client'

import { useLayoutEffect, useRef } from 'react'
import styles from './Segmented.module.css'

/** A row of choices with one sliding highlight; no highlight when nothing matches. */
export default function Segmented({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string
  options: string[]
  selected: number
  onSelect: (index: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const group = ref.current
    if (!group) return
    const place = () => {
      const button = group.querySelector<HTMLElement>('[aria-pressed=true]')
      if (!button) return
      group.style.setProperty('--pill-x', `${button.offsetLeft}px`)
      group.style.setProperty('--pill-width', `${button.offsetWidth}px`)
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(place)
    observer.observe(group)
    return () => observer.disconnect()
  }, [selected])

  return (
    <div className={styles.group} role='group' aria-label={label} ref={ref}>
      <span className={styles.pill} aria-hidden='true' hidden={selected < 0} />
      {options.map((option, index) => (
        <button
          key={option}
          type='button'
          aria-pressed={index === selected}
          onClick={() => onSelect(index)}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
