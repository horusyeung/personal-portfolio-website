import type { GithubProject } from '@/content/projects'
import styles from './ProjectGallery.module.css'

/** The picture on a project card: a small plant and one word about what the project is. */
export default function ProjectPlant({ plant }: { plant: GithubProject['plant'] }) {
  const leaves = [
    [65, 62, 9],
    [60, 75, -plant.leafAngle],
    [71, 82, plant.leafAngle + 19],
  ]
  return (
    <div className={styles.plant} style={{ color: plant.color }}>
      <svg viewBox='0 0 130 124' fill='none' aria-hidden='true'>
        <path
          d='M65 113 Q56 69 70 30M65 95Q67 72 93 61M64 81L37 52'
          stroke='currentColor'
          strokeWidth='3'
        />
        {leaves.map(([x, y, angle]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
            <path d='M0 0Q-29 -28 0 -56Q28 -34 0 0' fill='currentColor' />
            <path
              d='M0 0L0 -47M0 -20L-10 -33M0 -30L8 -40'
              opacity='.5'
              stroke='white'
              strokeWidth='1.6'
            />
          </g>
        ))}
        <ellipse cx='65' cy='112' rx='30' ry='3' fill='currentColor' opacity='.32' />
      </svg>
      <span>{plant.label}</span>
    </div>
  )
}
