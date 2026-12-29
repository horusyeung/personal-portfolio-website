'use client'

import { useEffect, useState, type ComponentProps, type ComponentType } from 'react'
import { Box } from '@mui/material'
import type OptionalPanels from './OptionalPanels'

/** A page's own OptionalPanels, which already knows its panels. */
export type PagePanelsProps = Omit<ComponentProps<typeof OptionalPanels>, 'panels'>
type PagePanels = ComponentType<PagePanelsProps>

/** The outer margins OptionalPanels.module.css gives these placements. */
const MARGIN: Partial<Record<PagePanelsProps['placement'], string>> = {
  intro: '28px auto 0',
  inline: '4px auto 12px',
  contact: '-12px 0 20px',
}

const loaded = new Map<unknown, PagePanels>()

/**
 * OptionalPanels for the pages Home prefetches. Home would otherwise download its code and styles
 * with them. The buttons need JavaScript anyway, so they arrive with it, in a space that is kept
 * for them. next/dynamic would do the same for 2 KB more.
 */
export default function LazyOptionalPanels({
  load,
  ...props
}: PagePanelsProps & {
  /** Has to be the same function on every render. */
  load: () => Promise<{ default: PagePanels }>
}) {
  const [Panels, setPanels] = useState(() => loaded.get(load))

  useEffect(() => {
    if (Panels) return
    let current = true
    load().then(
      (module) => {
        loaded.set(load, module.default)
        if (current) setPanels(() => module.default)
      },
      // Extras are optional: without them the page is still complete.
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [Panels, load])

  if (Panels) return <Panels {...props} />
  return (
    <Box
      sx={{
        height: 44,
        margin: MARGIN[props.placement],
        '@media (scripting: none)': { display: 'none' },
      }}
    />
  )
}
