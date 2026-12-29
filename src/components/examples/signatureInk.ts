import { clamp, ease, mix, parkMiller } from './demoKit'

export type Point = [x: number, y: number]
export type Stroke = { points: Point[]; widths: number[] }
export type Hand = {
  /** Positive leans forward */
  slant: number
  width: number
  weight: number
  wobble: number
}

export const NEUTRAL: Hand = { slant: 0, width: 1, weight: 0.09, wobble: 0 }

const { PI, sin, cos } = Math
const arc = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
  steps = 14,
): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = mix(from, to, i / steps)
    return [cx + cos(angle) * rx, cy + sin(angle) * ry]
  })

type Glyph = { width: number; lines: Point[][] }

/** One-line letters. y = 0 is the cap line and y = 1 the baseline. */
const GLYPHS: Record<string, Glyph> = {
  H: {
    width: 0.7,
    lines: [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0.7, 0],
        [0.7, 1],
      ],
      [
        [0, 0.5],
        [0.7, 0.5],
      ],
    ],
  },
  o: { width: 0.56, lines: [arc(0.28, 0.69, 0.28, 0.31, -PI / 2, PI * 1.5, 22)] },
  r: {
    width: 0.34,
    lines: [
      [
        [0, 0.38],
        [0, 1],
      ],
      [[0, 0.62], ...arc(0.24, 0.62, 0.24, 0.24, PI, PI * 1.62, 8)],
    ],
  },
  u: {
    width: 0.5,
    lines: [
      [[0, 0.38], [0, 0.74], ...arc(0.25, 0.74, 0.25, 0.26, PI, 0, 10), [0.5, 0.38]],
      [
        [0.5, 0.38],
        [0.5, 1],
      ],
    ],
  },
  s: {
    width: 0.42,
    lines: [
      [
        ...arc(0.21, 0.53, 0.19, 0.15, -0.5, -PI * 1.5, 9),
        ...arc(0.21, 0.84, 0.2, 0.16, -PI / 2, PI * 0.84, 9),
      ],
    ],
  },
  Y: {
    width: 0.7,
    lines: [
      [
        [0, 0],
        [0.35, 0.5],
      ],
      [
        [0.7, 0],
        [0.35, 0.5],
        [0.35, 1],
      ],
    ],
  },
  e: {
    width: 0.54,
    lines: [[[0.02, 0.68], [0.54, 0.68], ...arc(0.28, 0.69, 0.27, 0.31, 0, -PI * 1.76, 20)]],
  },
  n: {
    width: 0.48,
    lines: [
      [
        [0, 0.38],
        [0, 1],
      ],
      [[0, 0.64], ...arc(0.24, 0.62, 0.24, 0.24, PI, PI * 2, 10), [0.48, 1]],
    ],
  },
  g: {
    width: 0.52,
    lines: [
      arc(0.26, 0.67, 0.26, 0.29, 0, PI * 2, 20),
      [[0.52, 0.38], [0.52, 1.12], ...arc(0.27, 1.12, 0.25, 0.24, 0, PI * 0.84, 8)],
    ],
  },
}

const NAME = Array.from('Horus Yeung')
const SPACE = 0.34
const GAP = 0.17

/** Ready-made letters for anyone who would rather not draw. */
export const PRESETS = {
  Quick: { slant: 0.3, width: 1.15, weight: 5, wobble: 0.3 },
  Bold: { slant: 0, width: 1.1, weight: 24, wobble: 0.1 },
  Shaky: { slant: -0.08, width: 0.85, weight: 7, wobble: 1.5 },
}
export type Preset = keyof typeof PRESETS

export function presetStrokes(preset: Preset, padWidth: number, padHeight: number): Stroke[] {
  const { slant, width, weight, wobble } = PRESETS[preset]
  const size = padHeight * 0.64
  const left = padWidth / 2 - 0.35 * size * width
  const top = padHeight * 0.16
  return GLYPHS.H.lines.map(([from, to]) => {
    const points = Array.from({ length: 25 }, (_, i): Point => {
      const u = mix(from[0], to[0], i / 24)
      const v = mix(from[1], to[1], i / 24)
      return [
        left + (u * width + (0.5 - v) * slant) * size + sin(i * 1.1 + from[0] * 4) * wobble * 4,
        top + v * size + cos(i * 1.4 + from[0]) * wobble * 3.4,
      ]
    })
    // A quick stroke thins out towards its end.
    const widths = points.map((_, i) => weight * (preset === 'Quick' ? 1.3 - i / 40 : 1))
    return { points, widths }
  })
}

export type Reading = {
  hand: Hand
  /** The visitor's own letter on a 1 by 1 square, for the start of the name */
  letter: Point[][]
  words: string
}

/** Works out how a letter was drawn. Returns null while it is too small to tell. */
export function readHand(strokes: Stroke[]): Reading | null {
  const all = strokes.flatMap(({ points }) => points)
  if (all.length < 2) return null
  const xs = all.map(([x]) => x)
  const ys = all.map(([, y]) => y)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  const width = Math.max(...xs) - left
  const height = Math.max(...ys) - top
  if (height < 30) return null

  const ends = strokes.map(({ points }) => ({ points, from: points[0], to: points.at(-1)! }))
  const leans = ends
    .filter(({ from, to }) => Math.abs(to[1] - from[1]) > height * 0.4)
    .map(({ from, to }) => -(to[0] - from[0]) / (to[1] - from[1]))
  const slant = leans.length ? leans.reduce((sum, lean) => sum + lean, 0) / leans.length : 0

  // How far each point strays from a straight line between the ends of its stroke
  let stray = 0
  let measured = 0
  for (const { points, from, to } of ends) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    if (length < height * 0.2) continue
    for (const [x, y] of points) {
      const area = (to[0] - from[0]) * (from[1] - y) - (from[0] - x) * (to[1] - from[1])
      stray += Math.abs(area) / length
      measured++
    }
  }
  const widths = strokes.flatMap((stroke) => stroke.widths)
  const weight = widths.reduce((sum, value) => sum + value, 0) / widths.length / height

  const hand: Hand = {
    slant: clamp(slant, -0.6, 0.6),
    width: clamp((width - Math.abs(slant) * height) / height / 0.7, 0.55, 1.7),
    weight: clamp(weight, 0.025, 0.2),
    wobble: clamp((stray / Math.max(1, measured) / height) * 30, 0, 1.8),
  }
  return {
    hand,
    letter: strokes.map(({ points }) =>
      points
        .filter((_, i) => i % 2 === 0 || i === points.length - 1)
        .map(([x, y]): Point => [(x - left) / Math.max(1, width), (y - top) / height]),
    ),
    words: describe(hand),
  }
}

function describe({ slant, width, weight, wobble }: Hand) {
  let lean = 'Upright'
  if (Math.abs(slant) >= 0.06) lean = slant > 0 ? 'Leaning forward' : 'Leaning back'
  const words = [lean]
  if (width > 1.15) words.push('wide')
  if (width < 0.85) words.push('narrow')
  if (weight > 0.11) words.push('heavy')
  if (weight < 0.055) words.push('light')
  if (wobble > 0.7) words.push('a little shaky')
  if (wobble < 0.2) words.push('steady')
  const last = words.pop()
  return words.length ? `${words.join(', ')} and ${last}.` : `${last}.`
}

function drawLine(g: CanvasRenderingContext2D, { points, widths }: Stroke) {
  if (points.length < 2) {
    g.beginPath()
    g.arc(points[0][0], points[0][1], (widths[0] || 6) / 2, 0, 7)
    g.fill()
    return
  }
  const between = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]
    const to = points[i]
    g.lineWidth = widths[i] ?? widths[0]
    g.beginPath()
    g.moveTo(...(i > 1 ? between(points[i - 2], from) : from))
    g.quadraticCurveTo(...from, ...between(from, to))
    if (i === points.length - 1) g.lineTo(...to)
    g.stroke()
  }
}

type Colors = { ink: string; line: string }

export function drawPad(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: Stroke[],
  { ink, line }: Colors,
) {
  g.lineCap = 'butt'
  g.strokeStyle = line
  g.lineWidth = 1
  g.setLineDash([4, 6])
  for (const y of [0.16, 0.8]) {
    g.beginPath()
    g.moveTo(width * 0.2, height * y)
    g.lineTo(width * 0.8, height * y)
    g.stroke()
  }
  g.lineCap = g.lineJoin = 'round'
  g.strokeStyle = g.fillStyle = ink
  if (strokes.length) {
    g.setLineDash([])
    for (const stroke of strokes) drawLine(g, stroke)
    return
  }
  // A dotted letter to follow
  g.globalAlpha = 0.28
  g.lineWidth = 3
  g.setLineDash([2, 10])
  for (const points of GLYPHS.H.lines) {
    g.beginPath()
    for (const [x, y] of points)
      g.lineTo(width / 2 + (x - 0.35) * height * 0.62, height * (0.16 + y * 0.64))
    g.stroke()
  }
  g.setLineDash([])
  g.globalAlpha = 1
}

/** Short lines get extra points, so a wobble bends them too. */
const dense = (line: Point[]) =>
  line.length >= 4
    ? line
    : line.flatMap((point, j): Point[] =>
        j
          ? Array.from({ length: 6 }, (_, n): Point => {
              const t = (n + 1) / 6
              return [mix(line[j - 1][0], point[0], t), mix(line[j - 1][1], point[1], t)]
            })
          : [point],
      )

/** Writes the name. `wave` runs from 0 to 1 as each letter in turn takes over the new hand. */
export function drawName(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  {
    from,
    to,
    letter,
    wave,
    ink,
  }: {
    from: Hand
    to: Hand
    letter: Point[][] | null
    wave: number
    ink: string
  },
) {
  const letters = NAME.map((character, i) => {
    const t = clamp((wave * (NAME.length + 4)) / 4 - i / 4)
    const e = ease.out(t)
    return {
      glyph: GLYPHS[character] as Glyph | undefined,
      slant: mix(from.slant, to.slant, e),
      width: mix(from.width, to.width, e),
      weight: mix(from.weight, to.weight, e),
      wobble: mix(from.wobble, to.wobble, e),
      hop: sin(t * PI),
    }
  })
  const total = letters.reduce(
    (sum, { glyph, width: wide }) => sum + (glyph ? glyph.width * wide + GAP : SPACE),
    0,
  )
  const size = Math.min(height * 0.6, (width - 44) / total)
  const top = height * 0.1
  let x = (width - total * size) / 2 + (GAP * size) / 2
  g.strokeStyle = g.fillStyle = ink
  g.lineCap = g.lineJoin = 'round'
  letters.forEach(({ glyph, slant, width: wide, weight, wobble, hop }, i) => {
    if (!glyph) {
      x += SPACE * size
      return
    }
    const random = parkMiller(i * 17 + 5)
    const phase = [random() * 6, random() * 6]
    const y = top - hop * size * 0.1
    g.lineWidth = Math.max(1.2, weight * size)
    if (i === 0 && letter && wave > 0.12) {
      // The visitor's own H goes straight into the name.
      for (const line of letter)
        drawLine(g, {
          points: line.map(([u, v]) => [x + u * glyph.width * wide * size, y + v * size]),
          widths: [g.lineWidth],
        })
    } else {
      glyph.lines.forEach((line, k) => {
        g.beginPath()
        for (const [u, v] of dense(line))
          g.lineTo(
            x +
              (u * wide + (0.5 - v) * slant + sin(v * 5.2 + phase[0] + k) * wobble * 0.055) * size,
            y + (v + sin(u * 6.1 + phase[1] + k * 2) * wobble * 0.05) * size,
          )
        g.stroke()
      })
    }
    x += (glyph.width * wide + GAP) * size
  })
}
