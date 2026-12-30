'use client'

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { clamp } from '@/components/examples/demoKit'
import ui from '@/components/examples/exampleUi'
import Segmented from '@/components/examples/Segmented'
import type { PanelProps } from '@/components/OptionalPanels'
import PanelHead from '@/components/PanelHead'
import { letGoElsewhere, lostChildCapture } from '@/components/panelKit'
import { createGarden, GROUND_FROM_BOTTOM, PLANTS_AT, type Garden } from './gardenDrawing'
import {
  fileName,
  repositoryTrees,
  sourceUrl,
  TREE_SIZES,
  type RepositoryTree,
  type SourceExample,
} from './treeData'
import styles from './RepositoryTrees.module.css'

function SourceLink({
  tree,
  example,
  children,
}: {
  tree: RepositoryTree
  example: SourceExample
  children: string
}) {
  return (
    <a
      className={styles.source}
      href={sourceUrl(tree, example)}
      target='_blank'
      rel='noopener noreferrer'
      aria-label={`${children}: ${example.name} in ${tree.slug}, on GitHub in a new tab`}
    >
      {children} <span aria-hidden='true'>↗</span>
    </a>
  )
}

type Drag = {
  pointer: number
  index: number
  x: number
  y: number
  from: number
  moved: boolean
  /** A size was chosen with the keyboard while the pointer was still down. */
  superseded?: boolean
  /** Let go, but the click that follows is still on its way. */
  ended?: boolean
}

/** Four repositories as four plants. Each size of a plant opens another part of its code. */
export default function RepositoryTrees({ project }: PanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const garden = useRef<Garden | null>(null)
  const drag = useRef<Drag | null>(null)
  const brushedAt = useRef<number | null>(null)
  const [picked, setPicked] = useState(() =>
    Math.max(
      0,
      repositoryTrees.findIndex(({ slug }) => slug === project),
    ),
  )
  const [sizes, setSizes] = useState(() => repositoryTrees.map(({ size }) => size))
  const [asList, setAsList] = useState(false)
  // Inside a project sheet, the sheet's title already takes the second level.
  const Name = project ? 'h4' : 'h3'
  const tree = repositoryTrees[picked]
  const example = tree.examples[sizes[picked]]

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || asList) return
    const created = createGarden(
      canvas,
      repositoryTrees.map(({ plant }) => plant),
      sizes,
    )
    garden.current = created
    return () => {
      garden.current = null
      // Its handles leave the page as well, so nobody would report that the hand let go.
      drag.current = null
      brushedAt.current = null
      created.destroy()
    }
    // The garden keeps its own sizes after it is planted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asList])

  const setSize = (index: number, size: number) =>
    setSizes((current) => current.map((value, i) => (i === index ? size : value)))

  const pick = (index: number) => {
    setPicked(index)
    garden.current?.nudge(index)
  }

  const across = (event: ReactMouseEvent) =>
    event.clientX - canvasRef.current!.getBoundingClientRect().left

  const start = (event: ReactPointerEvent, index: number) => {
    if (event.button > 0 || drag.current || !garden.current) return
    drag.current = {
      pointer: event.pointerId,
      index,
      x: event.clientX,
      y: event.clientY,
      // A second swipe can arrive before the previous growth animation settles.
      from: event.pointerType === 'touch' ? sizes[index] : garden.current.size(index),
      moved: false,
    }
  }
  const move = (event: ReactPointerEvent) => {
    const held = drag.current
    if (!held || held.pointer !== event.pointerId || held.ended || !garden.current) return
    if (held.superseded) return
    const dx = event.clientX - held.x
    const dy = event.clientY - held.y
    if (!held.moved) {
      if (letGoElsewhere(event)) {
        drag.current = null
        return
      }
      if (Math.hypot(dx, dy) < 5) return
      held.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      setPicked(held.index)
    }
    const size = held.from - dy / 105
    garden.current.hold(held.index, size, dx / 60)
    setSize(held.index, clamp(Math.round(size), 0, 2))
  }
  const end = (event: ReactPointerEvent) => {
    if (lostChildCapture(event)) return
    const held = drag.current
    if (!held || held.pointer !== event.pointerId || held.ended) return
    if (!held.moved) {
      drag.current = null
      return
    }
    held.ended = true
    if (!held.superseded) {
      const size = garden.current?.size(held.index) ?? held.from
      garden.current?.grow(held.index, clamp(Math.round(size), 0, 2))
    }
    // The click that follows a drag is not a choice. It arrives before the next task.
    window.setTimeout(() => {
      if (drag.current === held) drag.current = null
    })
  }
  const dragging = {
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  }

  return (
    <>
      <PanelHead
        level={project ? 'h3' : 'h2'}
        title={asList ? 'Four projects, twelve examples.' : 'Grow a project.'}
      >
        {asList
          ? 'Open any example at the exact file on GitHub.'
          : 'Drag a plant or its name up or down to explore different parts of the code.'}
      </PanelHead>

      {asList ? (
        <table className={styles.list}>
          <thead>
            <tr>
              <th scope='col'>Repository</th>
              <th scope='col'>Source examples</th>
            </tr>
          </thead>
          <tbody>
            {repositoryTrees.map((item) => (
              <tr key={item.slug}>
                <th scope='row'>{item.slug}</th>
                <td>
                  {item.examples.map((entry) => (
                    <SourceLink key={entry.name} tree={item} example={entry}>
                      {entry.name}
                    </SourceLink>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div className={styles.bed}>
            <canvas
              ref={canvasRef}
              role='img'
              aria-label='A garden bed, cut open so the roots show. Each plant stands for one repository.'
              onPointerDown={(event) => {
                // Plant touches land on the buttons below. Leave the gaps for scrolling.
                if (event.pointerType === 'touch') return
                start(event, garden.current?.nearest(across(event)) ?? 0)
              }}
              {...dragging}
              onPointerMove={(event) => {
                move(event)
                if (drag.current || event.pointerType === 'touch') return
                const x = across(event)
                const y = event.clientY - event.currentTarget.getBoundingClientRect().top
                if (brushedAt.current !== null) garden.current?.brush(x, y, x - brushedAt.current)
                brushedAt.current = x
              }}
              onPointerLeave={() => (brushedAt.current = null)}
              onClick={(event) => {
                if (!drag.current) pick(garden.current?.nearest(across(event)) ?? 0)
              }}
            />
            <div className={styles.names} role='group' aria-label='Repositories'>
              {repositoryTrees.map((item, index) => (
                <button
                  key={item.slug}
                  type='button'
                  aria-pressed={index === picked}
                  aria-label={`${item.label}, ${item.examples[sizes[index]].name}`}
                  title={item.slug}
                  onPointerDown={(event) => start(event, index)}
                  {...dragging}
                  onClick={() => {
                    if (!drag.current) pick(index)
                  }}
                >
                  <span
                    aria-hidden='true'
                    className={styles.plant}
                    data-size={sizes[index]}
                    data-kind={item.plant}
                    style={{
                      left: `${PLANTS_AT[index] * 100}%`,
                      bottom: GROUND_FROM_BOTTOM - (sizes[index] === 0 ? 46 : 8),
                    }}
                  />
                  <b>{item.label}</b>
                  <small>{item.examples[sizes[index]].name}</small>
                </button>
              ))}
            </div>
          </div>
          <div className={styles.about}>
            <div aria-live='polite' data-testid='tree-example'>
              <Name>{tree.slug}</Name>
              <p>{example.summary}</p>
            </div>
            <SourceLink tree={tree} example={example}>
              {`Open ${fileName(example)}`}
            </SourceLink>
          </div>
        </>
      )}

      <div className={styles.foot}>
        {!asList && (
          <Segmented
            label='Size of the plant, for another source example'
            options={TREE_SIZES}
            selected={sizes[picked]}
            onSelect={(size) => {
              if (drag.current?.index === picked) drag.current.superseded = true
              setSize(picked, size)
              garden.current?.grow(picked, size)
            }}
          />
        )}
        <button
          type='button'
          className={`${ui.button} ${ui.plain}`}
          onClick={() => setAsList((value) => !value)}
        >
          {asList ? 'Show the garden' : 'Show as a list'}
        </button>
      </div>
      {!asList && (
        <p className={`${ui.note} ${styles.note}`}>
          The garden is illustrative. Height selects an example and says nothing about project
          maturity.
        </p>
      )}
    </>
  )
}
