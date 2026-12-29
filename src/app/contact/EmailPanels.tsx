'use client'

import type { PagePanelsProps } from '@/components/LazyOptionalPanels'
import OptionalPanels, { type OptionalPanel } from '@/components/OptionalPanels'

const panels: OptionalPanel[] = [
  {
    id: 'tab',
    label: 'Take an email tab',
    tab: 'Email',
    load: () => import('./EmailTab'),
  },
  {
    id: 'card',
    label: 'Save my details',
    tab: 'Contact card',
    load: () => import('./SaveDetails'),
  },
]

/** Two other ways to keep my email address, right below the link to it. */
export default function EmailPanels(props: PagePanelsProps) {
  return <OptionalPanels panels={panels} {...props} />
}
