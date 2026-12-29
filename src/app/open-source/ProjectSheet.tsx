'use client'

import { useCallback, useEffect, useId, useRef, useState, ViewTransition } from 'react'
import { createPortal } from 'react-dom'
import Modal from '@mui/material/Modal'
import GitHubIcon from '@mui/icons-material/GitHub'
import type { GithubProject } from '@/content/projects'
import OptionalPanels from '@/components/OptionalPanels'
import { panelsFor } from './ProjectPanels'
import styles from './ProjectGallery.module.css'

export function ProjectStatus({ status }: { status: GithubProject['status'] }) {
  return (
    <span className={styles.status} data-status={status}>
      {status}
    </span>
  )
}

export function ProjectTags({ tags }: { tags: GithubProject['tags'] }) {
  return (
    <ul className={styles.tags}>
      {tags.map((tag) => (
        <li key={tag} className='project-tag'>
          {tag}
        </li>
      ))}
    </ul>
  )
}

export default function ProjectSheet({
  project,
  onClose,
}: {
  project: GithubProject
  onClose: () => void
}) {
  const titleId = useId()
  const descriptionId = useId()
  const panels = panelsFor(project)
  // Browser history can swap the project under an open sheet. Its panel belongs to one project.
  const [opened, setOpened] = useState<{ project: string; panel: string } | null>(null)
  const panel = opened?.project === project.name ? opened.panel : null
  const modalRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const mounted = useRef(true)
  const revealGeneration = useRef(0)
  const revealFrame = useRef(0)

  const revealCurrentFocus = useCallback(() => {
    if (!mounted.current) return
    const generation = ++revealGeneration.current
    window.cancelAnimationFrame(revealFrame.current)
    const isCurrent = () => mounted.current && revealGeneration.current === generation

    revealFrame.current = window.requestAnimationFrame(() => {
      if (!isCurrent()) return
      const animations =
        document.getAnimations?.().filter((animation) => {
          const effect = animation.effect
          return (
            typeof KeyframeEffect !== 'undefined' &&
            effect instanceof KeyframeEffect &&
            effect.pseudoElement?.includes('view-transition')
          )
        }) ?? []

      void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
        if (!isCurrent()) return
        // Native transitions restore scroll after their animations finish.
        revealFrame.current = window.requestAnimationFrame(() => {
          if (!isCurrent()) return
          revealFrame.current = window.requestAnimationFrame(() => {
            if (!isCurrent()) return
            const focused = document.activeElement
            const modal = modalRef.current
            if (
              !(focused instanceof HTMLElement) ||
              !sheetRef.current?.contains(focused) ||
              !modal
            ) {
              return
            }
            const bounds = focused.getBoundingClientRect()
            const viewport = modal.getBoundingClientRect()
            if (
              bounds.top < Math.max(0, viewport.top) ||
              bounds.bottom > Math.min(window.innerHeight, viewport.bottom) ||
              bounds.left < Math.max(0, viewport.left) ||
              bounds.right > Math.min(window.innerWidth, viewport.right)
            ) {
              focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
            }
          })
        })
      })
    })
  }, [])

  useEffect(() => {
    mounted.current = true
    // Also covers reduced motion and browsers without native view transitions.
    revealCurrentFocus()
    return () => {
      mounted.current = false
      revealGeneration.current += 1
      window.cancelAnimationFrame(revealFrame.current)
    }
  }, [project.name, revealCurrentFocus])

  return createPortal(
    <Modal
      ref={modalRef}
      open
      disablePortal
      disableRestoreFocus
      hideBackdrop
      className={styles.modal}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={styles.sheetFrame} tabIndex={-1}>
        <ViewTransition
          name={`today-${project.name}`}
          share='today-morph'
          default='none'
          onShare={revealCurrentFocus}
          onEnter={revealCurrentFocus}
        >
          <section
            ref={sheetRef}
            className={styles.sheet}
            data-testid='project-sheet'
            role='dialog'
            aria-modal='true'
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            data-panel={panel ?? undefined}
          >
            <div className={styles.sheetArtwork} aria-hidden='true' hidden={Boolean(panel)}>
              <GitHubIcon />
            </div>
            <div className={styles.sheetContent}>
              <div className={styles.headingRow}>
                <h2 id={titleId}>{project.name}</h2>
                {panel && project.url && (
                  <a
                    className={styles.repository}
                    href={project.url}
                    target='_blank'
                    rel='noopener noreferrer'
                  >
                    GitHub <span aria-hidden='true'>↗</span>
                  </a>
                )}
                {!panel && <ProjectStatus status={project.status} />}
              </div>
              <p id={descriptionId} className={styles.description} hidden={Boolean(panel)}>
                {project.description}
              </p>
              {!panel && <ProjectTags tags={project.tags} />}
              <div className={styles.sheetActions}>
                {!panel && project.url && (
                  <a href={project.url} target='_blank' rel='noopener noreferrer'>
                    <GitHubIcon aria-hidden='true' />
                    View on GitHub
                  </a>
                )}
                {!panel && project.article && (
                  <a href={project.article} target='_blank' rel='noopener noreferrer'>
                    Read the article
                  </a>
                )}
                <button type='button' onClick={onClose} autoFocus>
                  Close
                </button>
              </div>
            </div>
            {panels.length > 0 && (
              <OptionalPanels
                placement='sheet'
                panels={panels}
                open={panel}
                onOpenChange={(id) => setOpened(id ? { project: project.name, panel: id } : null)}
                project={project.name}
                caption={panels.length > 1 && 'How this site works'}
                testId='sheet-panels'
              />
            )}
          </section>
        </ViewTransition>
      </div>
    </Modal>,
    document.body,
  )
}
