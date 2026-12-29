import type { ReactNode } from 'react'

/** The heading of an optional panel. OptionalPanels.module.css styles it. */
export default function PanelHead({
  level: Heading,
  title,
  children,
}: {
  level: 'h2' | 'h3'
  title: string
  children: ReactNode
}) {
  return (
    <div className='ex-head'>
      <Heading>{title}</Heading>
      <p>{children}</p>
    </div>
  )
}
