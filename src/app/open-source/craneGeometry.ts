import { clamp, mix, smoothstep } from '@/components/examples/demoKit'
import type { Vec } from './webglKit'

/**
 * One square sheet, folded along the real creases of a paper crane. A quarter of it is folded in
 * closed form and mirrored. Sheet coordinates run from -1 to 1.
 */
export type Point = [number, number]
export type Crease = [Point, Point]

type Points = Record<string, Vec>
type Reach = { even: number; odd: number }

const HALF = Math.SQRT1_2
const EDGE = Math.SQRT2 - 1
const NARROW = Math.PI / 16
const DEGREE = Math.PI / 180
const ROWS = [0.14, 0.3, 0.47, 0.6488]
const LENGTHS = [1, 1 / Math.cos(NARROW), Math.hypot(1, EDGE), 1.2027, Math.SQRT2]
const ROOTS = ['M', 'J', 'P', 'K', 'O']

/** Which way each quarter faces. The first two hold the neck, the others the tail. */
const QUARTERS: Point[] = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]

/** How far along each layer a reverse fold cuts through. */
function reach(length: number, angle: number): Reach {
  const k = (1 / Math.tan(angle / 2)) * Math.tan(NARROW)
  return { even: length, odd: (length - (k * length) / (1 + k)) / Math.cos(NARROW) }
}
const LIMB = 0.93
const TIP = 0.27
const limb = (up: number, turn: number) => ({
  up: up * DEGREE,
  turn: turn * DEGREE,
  root: reach(LIMB, (90 + up) * DEGREE),
  tip: reach(TIP, 82 * DEGREE),
})
const NECK = limb(52, 82)
const TAIL = limb(34, 0)

const blend = (a: Vec, b: Vec, t: number): Vec => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

/** Every point of one quarter. `folded` runs from the flat sheet (0) to the crane (1). */
function quarter(folded: number, side: number, flap: number): Points {
  const stage = (from: number, to: number) => smoothstep(from, to, folded)
  const v: Points = {}

  // The square collapses into a smaller one, then its sides open into the long diamond.
  const lift = Math.min(89.9, 90 * stage(0, 0.3)) * DEGREE
  const a = Math.cos(lift) * HALF
  const b = Math.sin(lift)
  const tilt = Math.atan2(b, a) - Math.acos(clamp(HALF / Math.hypot(a, b), -1, 1))
  const swing = Math.max(45 * (1 - stage(0.24, 0.36)), 3.2 * (1 - stage(0.4, 0.5))) * DEGREE
  const middle: Vec = [
    Math.cos(tilt) * Math.cos(swing),
    -Math.sin(tilt),
    Math.cos(tilt) * Math.sin(swing),
  ]
  v.O = [0, 0, 0]
  v.C2 = [Math.SQRT2 * Math.cos(lift), -Math.SQRT2 * Math.sin(lift), 0]
  v.C1 = [0, -Math.SQRT2 * Math.sin(lift), Math.SQRT2 * Math.cos(lift)]
  v.X = v.C1.map((n) => (n * EDGE) / Math.SQRT2) as Vec
  v.M = middle
  v.P = middle.map((n) => n * (2 - Math.SQRT2)) as Vec
  v.K = middle.map((n) => n * 0.33182) as Vec
  const petal = Math.PI * stage(0.37, 0.58)
  if (petal > 0) {
    const c = Math.cos(petal / 2)
    const s = Math.sin(petal / 2)
    const x = (2 * c * c * EDGE) / (EDGE * EDGE + c * c)
    const r = c > 1e-4 ? (x * EDGE) / c : 0
    v.C1 = [0, v.X[1] - Math.cos(petal), Math.sin(petal)]
    v.M = [x, v.X[1] - r * c, r * s]
  }
  v.J = blend(v.M, v.P, 0.4802)
  v.G = blend(v.X, v.P, 0.4802)
  v.H = blend(v.C1, v.P, 0.6488)
  ROWS.forEach((row, i) => {
    v[`a${i}`] = blend(v.C1, v.M, row)
    v[`c${i}`] = blend(v.C1, v.X, row)
    v[`b${i}`] = i === 3 ? v.H : blend(v.C1, v.P, row)
  })

  // The narrow folds
  const slim = Math.PI * 0.97 * stage(0.56, 0.7)
  if (slim > 0) {
    const [ax, ay] = [Math.sin(NARROW), Math.cos(NARROW)]
    const dx = v.P[0]
    const dy = v.P[1] + Math.SQRT2
    const along = dx * ax + dy * ay
    const d = Math.hypot(dx - along * ax, dy - along * ay)
    v.P = [
      along * ax + d * ay * Math.cos(slim),
      -Math.SQRT2 + along * ay - d * ax * Math.cos(slim),
      d * Math.sin(slim),
    ]
  }

  const { up, turn, root, tip } = side > 0 ? NECK : TAIL
  ROOTS.forEach((name, i) => {
    const odd = i % 2 ? 'odd' : 'even'
    v[`n${i}`] = blend(v.C2, v[name], root[odd] / LENGTHS[i])
    v[`h${i}`] = blend(v.C2, v[name], tip[odd] / LENGTHS[i])
  })

  // The layers stay a hair apart, so they sort properly.
  const apart = stage(0.26, 0.4)
  if (apart > 0) {
    const narrow = stage(0.56, 0.7)
    const opened = stage(0.37, 0.58)
    const layers: Record<string, number> = {
      M: 0.05,
      J: mix(0.04, 0.03, narrow),
      P: mix(0.02, 0.075, narrow),
      K: mix(0.014, 0.058, narrow),
      X: mix(0.05, 0.02, opened),
      G: mix(mix(0.05, 0.022, opened), 0.06, narrow),
      H: mix(mix(0.06, 0.034, opened), 0.052, narrow),
      C1: mix(0.07, 0.03, opened),
    }
    for (const name in layers) v[name][2] += layers[name] * apart
    for (let i = 0; i < 4; i++) {
      v[`a${i}`][2] += mix(0.065, 0.045, opened) * apart
      v[`c${i}`][2] += mix(0.065, 0.02, opened) * apart
      if (i < 3) v[`b${i}`][2] += mix(0.065, 0.032, opened) * apart
    }
    ROOTS.forEach((name, i) => {
      const depth = ((layers[name] ?? 0) * apart) / LENGTHS[i]
      v[`n${i}`][2] += depth * LIMB
      v[`h${i}`][2] += depth * TIP
    })
  }

  // Neck, tail and head
  const nod = stage(0.82, 0.93)
  if (nod > 0 && turn) {
    v.C2 = [TIP * Math.sin(turn * nod), -Math.SQRT2 + TIP - TIP * Math.cos(turn * nod), v.C2[2]]
  }
  const raise = stage(0.68, 0.85)
  if (raise > 0) {
    const hinge = -Math.SQRT2 + LIMB
    const angle = -90 * DEGREE + (90 * DEGREE + up) * raise
    const [ca, sa] = [Math.cos(angle), Math.sin(angle)]
    const [c, s] = [Math.cos(Math.PI * raise), Math.sin(Math.PI * raise)]
    const reverse = (name: string, odd: boolean) => {
      const [x, y, z] = v[name]
      const length = hinge - y
      v[name] = [
        length * ca - x * c * sa,
        hinge + length * sa + x * c * ca,
        z * c + (odd ? x * s : 0),
      ]
    }
    for (let i = 0; i < 5; i++) reverse(`h${i}`, i % 2 === 1)
    reverse('C2', false)
  }

  // The wings bend out along a smooth curve and the body fills a little.
  const spread = stage(0.84, 1) + flap
  if (spread > 0.001) {
    const bend = (name: string) => {
      const [x, y, z] = v[name]
      const length = Math.max(0, y + EDGE)
      let height = 0
      let out = 0
      let angle = 0
      const steps = 14
      for (let i = 0; i < steps; i++) {
        const at = ((i + 0.5) / steps) * length
        angle = spread * (24 + 58 * smoothstep(0.08, 0.5, at) + 12 * at) * DEGREE
        height += (Math.cos(angle) * length) / steps
        out += (Math.sin(angle) * length) / steps
      }
      v[name] = [
        x,
        -EDGE + height - z * Math.sin(angle) * 0.6,
        out + z * Math.cos(angle) + 0.05 * spread,
      ]
    }
    for (let i = 0; i < 4; i++) {
      bend(`a${i}`)
      bend(`c${i}`)
      if (i < 3) bend(`b${i}`)
    }
    bend('C1')
    bend('H')
    const fill: Record<string, number> = {
      X: 0.075,
      G: 0.07,
      K: 0.055,
      M: 0.05,
      J: 0.05,
      P: 0.05,
      n0: 0.02,
      n1: 0.03,
      n2: 0.02,
      n3: 0.03,
    }
    for (const name in fill) v[name][2] += fill[name] * clamp(spread)
  }
  v.b3 = v.H
  return v
}

// ── The sheet: its triangles and its creases ────────────────────────────────

function facets() {
  const faces: string[][] = [
    ['O', 'K', 'G'],
    ['O', 'G', 'X'],
    ['K', 'P', 'G'],
    ['G', 'P', 'H'],
    ['X', 'G', 'H'],
    ['X', 'H', 'c3'],
    ['P', 'J', 'H'],
    ['J', 'a3', 'H'],
    ['J', 'M', 'a3'],
    ['C1', 'c0', 'b0'],
    ['C1', 'a0', 'b0'],
  ]
  const quad = (a: string, b: string, c: string, d: string) => faces.push([a, b, c], [a, c, d])
  for (let i = 0; i < 3; i++) {
    quad(`c${i}`, `b${i}`, `b${i + 1}`, `c${i + 1}`)
    quad(`a${i}`, `b${i}`, `b${i + 1}`, `a${i + 1}`)
  }
  for (let i = 0; i < 4; i++) {
    faces.push(['C2', `h${i}`, `h${i + 1}`])
    quad(`h${i}`, `n${i}`, `n${i + 1}`, `h${i + 1}`)
    quad(`n${i}`, ROOTS[i], ROOTS[i + 1], `n${i + 1}`)
  }
  return faces
}

/** Where each point lies on the flat sheet, turned so the sheet stands square. */
const FLAT = QUARTERS.map(([side, front]) => {
  const points: Record<string, Point> = {}
  const flat = quarter(0, side, 0)
  for (const name in flat) {
    const x = flat[name][0] * side
    const z = flat[name][2] * front
    points[name] = [(x + z) * HALF, (z - x) * HALF]
  }
  return points
})

/** Every triangle, wound so its white side faces the same way. */
export const TRIANGLES = FLAT.flatMap((points, at) =>
  facets().flatMap((names) => {
    const [a, b, c] = names.map((name) => points[name])
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-7) return []
    return [{ quarter: at, names: area > 0 ? names : [names[0], names[2], names[1]] }]
  }),
)

/** Where each corner of each triangle lies on the sheet, from 0 to 1. */
export const SHEET_POSITIONS = new Float32Array(
  TRIANGLES.flatMap(({ quarter: at, names }) =>
    names.flatMap((name) => FLAT[at][name].map((value) => (value + 1) / 2)),
  ),
)

/** The creases in six groups, in the order the panel tells about them. */
export const CREASES: Crease[][] = [[], [], [], [], [], []]
FLAT.forEach((points, at) => {
  const crease = (group: number, ...names: string[]) => {
    for (let i = 1; i < names.length; i++) {
      CREASES[group].push([points[names[i - 1]], points[names[i]]])
    }
  }
  crease(0, 'O', 'M')
  crease(1, 'O', 'C2')
  crease(1, 'O', 'C1')
  crease(2, 'C2', 'P')
  crease(2, 'C1', 'P')
  crease(3, 'X', 'P')
  crease(4, 'C2', 'J')
  crease(4, 'C2', 'K')
  crease(4, 'K', 'G', 'H', 'J')
  crease(5, 'n0', 'n1', 'n2', 'n3', 'n4')
  if (QUARTERS[at][0] > 0) crease(5, 'h0', 'h1', 'h2', 'h3', 'h4')
})

/** The four quarters in space. `open` runs from the crane (0) to the flat sheet (1). */
export function foldSheet(open: number, flap: number) {
  return QUARTERS.map(([side, front]) => {
    const points = quarter(1 - open, side, flap)
    for (const name in points) {
      // Two names can share one point, so each gets its own copy.
      const [x, y, z] = points[name]
      points[name] = [x * side, y, z * front]
    }
    return points
  })
}

/** Where a point of the flat sheet lies in space. */
export const onFlatSheet = ([a, b]: Point): Vec => [(a - b) * HALF, 0, (a + b) * HALF]
