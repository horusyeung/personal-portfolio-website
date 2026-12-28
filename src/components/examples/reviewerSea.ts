import {
  clamp,
  ease,
  fitCanvas,
  frameLoop,
  isDarkTheme,
  mix,
  parkMiller,
  prefersReducedMotion,
} from './demoKit'
import { checkoutBug, findings, isFlagged, type Finding } from './reviewerFindings'

const { sin, cos, exp, PI } = Math
const EDGE = 24
const RIPPLE_SECONDS = 1.16
const WAVE_SECONDS = 1.4

type Stop = [position: number, color: string]
type Placed = Finding & { x: number; y: number }

/** The canvas above the reviewer's controls: findings stay put while the water line moves. */
export function createSea(canvas: HTMLCanvasElement) {
  const random = parkMiller(23)
  const motes = Array.from({ length: 116 }, () => [random(), random(), random(), random()])
  const shafts = Array.from({ length: 32 }, () => [random(), random(), random()])
  const placed: Placed[] = findings.map((finding) => ({ ...finding, x: 0, y: 0 }))
  let level = checkoutBug.score
  let held = checkoutBug.score
  let seconds = 0
  let impact: { score: number; x: number; time: number } | null = null
  let stopWave: (() => void) | null = null
  let radius = 0
  let placedFor = ''

  const heightOf = (score: number, height: number) => EDGE + (height - 2 * EDGE) * (1 - score / 100)

  /** Keeps neighbouring scores clear of each other at every width. */
  function place(width: number, height: number) {
    radius = clamp(width / 29, 11, 15)
    const next = parkMiller(457)
    const left = radius + 11
    const right = width - radius - 63
    placed.forEach((finding, index) => {
      finding.y = heightOf(finding.score, height)
      let best = -1
      for (let attempt = 0; attempt < 60; attempt++) {
        const x = mix(left, right, next())
        let room = 1000
        for (const other of placed.slice(0, index))
          room = Math.min(room, Math.hypot(x - other.x, finding.y - other.y))
        const enough = Math.max(2 * radius + 11, (right - left) * 0.24)
        const score = Math.min(room, enough) + next() * 2
        if (score > best) {
          finding.x = x
          best = score
        }
      }
    })
    placedFor = `${width}x${height}`
  }

  function paint(g: CanvasRenderingContext2D, w: number, h: number) {
    if (placedFor !== `${w}x${h}`) place(w, h)
    const dark = isDarkTheme()
    const still = prefersReducedMotion()
    const y = heightOf(level, h)
    const t = seconds

    const shade = (gradient: CanvasGradient, stops: Stop[]) => {
      for (const [position, color] of stops) gradient.addColorStop(position, color)
      return gradient
    }
    const glow = (x: number, cy: number, r: number, color: string) => {
      g.fillStyle = shade(g.createRadialGradient(x, cy, 0, x, cy, r), [
        [0, color],
        [1, `${color.slice(0, 7)}00`],
      ])
      g.fillRect(x - r, cy - r, 2 * r, 2 * r)
    }
    const surface = (x: number, phase = 0) => {
      let z = sin(x * 0.017 + t * 2 + phase) * 2.1 + sin(x * 0.037 - t * 1.86 + phase) * 1.15
      if (!still && impact) {
        const age = t - impact.time
        const distance = Math.abs(x - impact.x) - age * 192
        z -= 10 * exp((-distance * distance) / 960 - 2.85 * age) * cos(distance * 0.104)
      }
      return y + z
    }

    g.fillStyle = shade(
      g.createLinearGradient(0, 0, 0, y + 14),
      dark
        ? [
            [0, '#090f20'],
            [0.64, '#102f51'],
            [1, '#256080'],
          ]
        : [
            [0, '#d7e7f4'],
            [1, '#f5fbff'],
          ],
    )
    g.fillRect(0, 0, w, h)
    glow(w * 0.32, y, w * 0.59, dark ? '#3986b760' : '#ffffffbb')

    const edge = new Path2D()
    edge.moveTo(0, surface(0))
    for (let x = 0; x <= w + 3; x += 3) edge.lineTo(x, surface(x))
    const sea = new Path2D(edge)
    sea.lineTo(w, h)
    sea.lineTo(0, h)
    sea.closePath()
    g.save()
    g.clip(sea)
    g.fillStyle = shade(
      g.createLinearGradient(0, y - 10, 0, Math.max(y + 60, h)),
      dark
        ? [
            [0, '#43cde1'],
            [0.052, '#087da1'],
            [0.3, '#065384'],
            [0.72, '#072952'],
            [1, '#04132e'],
          ]
        : [
            [0, '#99f1f9'],
            [0.08, '#52cce2'],
            [0.48, '#288cc9'],
            [1, '#17509c'],
          ],
    )
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'screen'
    g.fillStyle = shade(g.createLinearGradient(0, y, 0, h), [
      [0, '#a1ffff'],
      [1, '#16c3ff00'],
    ])
    for (const [a, b, c] of shafts) {
      const start = w * a + 7 * sin(t * 0.6 + 25 * a)
      const lean = (h - y) * (0.42 - a * 0.12)
      const span = 1 + b * b * w * 0.088
      g.globalAlpha = 0.014 + 0.085 * c * c
      g.beginPath()
      g.moveTo(start, y - 8)
      g.lineTo(start + span, y - 8)
      g.lineTo(start + 1.4 * span - lean, h)
      g.lineTo(start - lean - 16, h)
      g.fill()
    }
    g.globalAlpha = 1
    glow(w * 0.35, y, Math.min(250, w * 0.45), '#36ebff53')
    for (const [a, b, c, d] of motes) {
      const x = a * w + sin(10 * b + t) * 2.2
      const rise = h - (h - y) * ((b + t * 0.03 * c) % 1)
      g.fillStyle = `rgba(225,252,255,${0.07 + 0.45 * d})`
      g.beginPath()
      g.arc(x, rise, 0.35 + c * c * 1.25, 0, PI * 2)
      g.fill()
    }
    for (let line = 0; line < 4; line++) {
      g.beginPath()
      for (let x = 0; x <= w + 3; x += 3)
        g.lineTo(x, surface(x, 0.45 * line) + line * line * 0.94 + 2 * sin(x * 0.05 + t + line))
      g.lineWidth = line === 0 ? 2 : 1
      g.strokeStyle = ['#b6fcff95', '#9efaff66', '#80ffff35', '#80ffff22'][line]
      g.stroke()
    }
    g.restore()

    g.save()
    g.shadowColor = '#72edff'
    g.shadowBlur = 9
    g.strokeStyle = dark ? '#c0fdff' : 'white'
    g.lineWidth = 1.85
    g.stroke(edge)
    g.restore()

    const drawFinding = (finding: Placed) => {
      const flagged = isFlagged(finding, level)
      const selected = held === finding.score
      const size = radius * (finding.bug ? 1 : 0.9)
      g.save()
      g.translate(finding.x, finding.y)
      if (finding.bug && !flagged) {
        glow(0, 0, 3.25 * size, '#ff725d85')
        // Only the reflection sinks. A finding never moves away from its score.
        if (!still && impact?.score === finding.score) {
          const age = clamp((t - impact.time) / 0.85)
          g.save()
          g.translate(0, size * (1 + 2.6 * ease.out(age)))
          g.scale(1 - age * 0.55, 0.78 - age * 0.6)
          g.rotate(PI / 4)
          g.globalAlpha = (1 - age) ** 2
          glow(0, 0, 2.5 * size, '#ff895bc9')
          g.fillStyle = '#ff9980bc'
          g.fillRect(-size * 0.82, -size * 0.82, 1.64 * size, 1.64 * size)
          g.restore()
        }
      }
      if (selected) {
        g.lineWidth = 2
        g.strokeStyle = !dark && flagged ? '#0061b6' : '#fff'
        g.beginPath()
        g.arc(0, 0, size + 6, 0, PI * 2)
        g.stroke()
      }
      if (!flagged && !finding.bug && !selected) g.globalAlpha = 0.78
      g.save()
      const fill = shade(
        g.createLinearGradient(-size * 0.3, -size, 0, size),
        finding.bug
          ? [
              [0, '#ffb38e'],
              [0.22, '#ff6956'],
              [0.66, '#e73738'],
              [1, '#a71636'],
            ]
          : [
              [0, '#fff'],
              [0.5, '#dae7f5'],
              [1, '#98b6d5'],
            ],
      )
      g.beginPath()
      if (finding.bug) {
        g.rotate(PI / 4)
        const half = size * 0.88
        g.roundRect(-half, -half, half * 2, half * 2, size * 0.26)
      } else g.arc(0, 0, size, 0, PI * 2)
      g.fillStyle = fill
      g.shadowColor = '#00183565'
      g.shadowBlur = 6
      g.shadowOffsetY = 3
      g.fill()
      g.shadowColor = 'transparent'
      g.lineWidth = 1
      g.strokeStyle = !dark && flagged ? '#4c71915c' : '#ffffff78'
      g.stroke()
      g.restore()
      g.font = `650 ${Math.max(10, size * 0.88)}px -apple-system, Helvetica Neue, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = finding.bug ? 'white' : '#112b45'
      g.fillText(String(finding.score), 0, 0.6)
      g.restore()
    }
    for (const finding of placed) if (finding.score !== held) drawFinding(finding)
    for (const finding of placed) if (finding.score === held) drawFinding(finding)

    g.fillStyle = 'white'
    g.shadowColor = '#00233c55'
    g.shadowBlur = 12
    g.shadowOffsetY = 3
    g.beginPath()
    g.roundRect(w - 59, y - 17, 53, 34, 17)
    g.fill()
    g.shadowColor = 'transparent'
    g.fillStyle = '#005aa9'
    g.font = '600 14px -apple-system, Helvetica Neue, sans-serif'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillText(`${level}%`, w - 32.5, y + 0.5)
  }

  const view = fitCanvas(canvas, (context, { width, height }) => paint(context, width, height))

  /** The water settles again shortly after each change. */
  function wave() {
    if (stopWave || prefersReducedMotion()) return
    const start = seconds
    stopWave = frameLoop((elapsed) => {
      seconds += elapsed
      if (impact && seconds - impact.time >= RIPPLE_SECONDS) impact = null
      view.redraw()
      if (!prefersReducedMotion() && (impact || seconds - start <= WAVE_SECONDS)) return true
      stopWave = null
      return false
    })
  }
  wave()

  return {
    setLevel(next: number) {
      level = next
      impact = null
      view.redraw()
      wave()
    },
    select({ score }: Finding) {
      held = score
      view.redraw()
    },
    /** A bug that just slipped under the line sends one ripple across the water. */
    ripple({ score }: Finding) {
      if (prefersReducedMotion()) return
      const x = placed.find((finding) => finding.score === score)?.x ?? 0
      impact = { score, x, time: seconds }
      wave()
    },
    findingAt(x: number, y: number) {
      let nearest = 23
      let found: Finding | undefined
      for (const finding of placed) {
        const distance = Math.hypot(finding.x - x, finding.y - y)
        if (distance >= nearest) continue
        nearest = distance
        found = finding
      }
      return found && findings.find(({ score }) => score === found!.score)
    },
    levelAt: (y: number) =>
      clamp((100 * (view.size.height - EDGE - y)) / (view.size.height - 2 * EDGE), 0, 100),
    levelsPerPixel: () => 100 / Math.max(1, view.size.height - 2 * EDGE),
    destroy() {
      stopWave?.()
      view.destroy()
    },
  }
}

export type Sea = ReturnType<typeof createSea>
