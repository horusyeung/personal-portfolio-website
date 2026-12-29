'use client'

import { useState } from 'react'
import OptionalPanels, { type OptionalPanel } from '@/components/OptionalPanels'
import type { GithubProject } from '@/content/projects'

const trees: OptionalPanel = {
  id: 'trees',
  label: 'Explore the trees',
  tab: 'Trees',
  load: () => import('./RepositoryTrees'),
}

/** Only this site's own sheet explains how the site works. */
const portfolioPanels: OptionalPanel[] = [
  {
    id: 'files',
    label: 'Explore the files',
    tab: 'Files',
    load: () => import('./SourceFiles'),
  },
  trees,
  {
    id: 'desk',
    label: 'Explore my desk',
    tab: 'Desk',
    load: () => import('./Desk'),
  },
  {
    id: 'folds',
    label: 'Six design choices',
    tab: 'Folds',
    load: () => import('./Folds'),
  },
  {
    id: 'tests',
    label: 'Test a sample page',
    tab: 'Tests',
    load: () => import('./SampleTests'),
  },
]
const galleryPanels = [trees]

/** What a project's sheet offers below its description. Every public repository has a tree. */
export function panelsFor({ name, url }: GithubProject) {
  if (name === 'personal-portfolio-website') return portfolioPanels
  return url ? galleryPanels : []
}

/** Above the gallery: every repository at once. */
export function GalleryTrees() {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <OptionalPanels
      panels={galleryPanels}
      open={open}
      onOpenChange={setOpen}
      caption={
        <>
          <b>What’s in each repository?</b> Pick a tree to look inside.
        </>
      }
      placement='gallery'
      testId='gallery-trees'
    />
  )
}
