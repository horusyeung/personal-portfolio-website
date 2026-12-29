'use client'

import type { PagePanelsProps } from '@/components/LazyOptionalPanels'
import OptionalPanels, { type OptionalPanel } from '@/components/OptionalPanels'

const summary: OptionalPanel[] = [
  {
    id: 'summary',
    label: 'Read the 10-second summary',
    tab: 'Résumé',
    load: () => import('./ResumeSummary'),
  },
]

const zoom: OptionalPanel[] = [
  {
    id: 'zoom',
    label: 'Zoom from a pixel to the team',
    tab: 'Zoom',
    load: () => import('./ZoomStory'),
  },
]

/** The summary sits below the page's title, the zoom below the result it illustrates. */
export default function ExperiencePanels(props: PagePanelsProps) {
  return <OptionalPanels panels={props.placement === 'intro' ? summary : zoom} {...props} />
}
