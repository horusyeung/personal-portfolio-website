import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { focusInView } from '@/components/examples/focusInView'

/**
 * Whether the panel still has its 3D picture. Losing it takes controls away. If one of them had the
 * focus, `next` says which control of the text version gets it.
 */
export function useGraphics(next: () => HTMLElement | null) {
  const [graphics, setGraphics] = useState(true)
  const focused = useRef<Element | null>(null)
  const lose = useCallback(() => {
    focused.current = document.activeElement
    setGraphics(false)
  }, [])

  // In the same step as the removal, before the sheet notices that the focus is gone
  useLayoutEffect(() => {
    if (graphics || !focused.current) return
    if (!focused.current.isConnected) focusInView(next())
    focused.current = null
  }, [graphics, next])

  return [graphics, lose] as const
}
