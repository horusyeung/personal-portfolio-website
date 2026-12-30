import {
  clamp,
  fitCanvas,
  mix,
  prefersReducedMotion,
  seededRandom,
  smoothstep,
} from '@/components/examples/demoKit'
import {
  AMBIENT_SECONDS,
  createBreeze,
  createLoop,
  createSpring,
  type Spring,
} from '@/components/panelKit'
import type { RepositoryTree } from './treeData'

type Kind = RepositoryTree['plant']
type Context = CanvasRenderingContext2D

const ease = (value: number) => smoothstep(0, 1, value)

const PALETTE: Record<Kind, string[]> = {
  oak: ['#1f4a23', '#2c6630', '#3c8238', '#559c42', '#7ab950', '#a3d267'],
  maple: ['#6d1f10', '#93290f', '#bb3a12', '#db5519', '#f07b27', '#f9a545'],
  cherry: ['#a8607a', '#c97f97', '#e2a0b4', '#f1bccb', '#f9d6df', '#fff0f4'],
  fir: ['#123a2a', '#1a4d36', '#246344', '#317a52', '#439364', '#5dab78'],
}
const BARK: Record<Exclude<Kind, 'fir'>, [string, string]> = {
  oak: ['#5f4631', '#97734f'],
  cherry: ['#5a4038', '#8d6a5e'],
  maple: ['#5b4535', '#8f7058'],
}

// ── Leaves, painted once ────────────────────────────────────────────────────

const SPRITE_SCALE = 3

function sprite(width: number, height: number, paint: (context: Context) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width * SPRITE_SCALE
  canvas.height = height * SPRITE_SCALE
  const context = canvas.getContext('2d')
  if (context) {
    context.scale(SPRITE_SCALE, SPRITE_SCALE)
    paint(context)
  }
  return canvas
}

const paintLeaves = () => ({
  oak: PALETTE.oak.map((color, i) =>
    sprite(16, 12, (c) => {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0.5, 6)
      c.bezierCurveTo(4, 0, 11, -0.4, 15.5, 6)
      c.bezierCurveTo(11, 12.4, 4, 12, 0.5, 6)
      c.fill()
      c.strokeStyle = PALETTE.oak[Math.max(0, i - 1)]
      c.lineWidth = 0.7
      c.beginPath()
      c.moveTo(1, 6)
      c.lineTo(14, 6)
      c.stroke()
    }),
  ),
  maple: PALETTE.maple.map((color) =>
    sprite(16, 16, (c) => {
      c.fillStyle = color
      c.beginPath()
      for (let k = 0; k <= 10; k++) {
        const angle = -2.5 + (k / 10) * 5
        const reach = k % 2 ? 3.1 : [6, 7.4, 8, 7.4, 6, 5][k / 2]
        c.lineTo(7 + Math.cos(angle) * reach, 8 + Math.sin(angle) * reach)
      }
      c.lineTo(1, 8)
      c.fill()
    }),
  ),
  cherry: PALETTE.cherry.map((color, i) =>
    sprite(14, 14, (c) => {
      c.fillStyle = color
      for (let k = 0; k < 5; k++) {
        const angle = k * 1.2566
        c.beginPath()
        c.ellipse(7 + Math.cos(angle) * 3.3, 7 + Math.sin(angle) * 3.3, 3.2, 2.5, angle, 0, 7)
        c.fill()
      }
      c.fillStyle = i > 2 ? '#d8678a' : PALETTE.cherry[0]
      c.beginPath()
      c.arc(7, 7, 1.2, 0, 7)
      c.fill()
    }),
  ),
  green: PALETTE.oak.map((color) =>
    sprite(16, 12, (c) => {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0.5, 6)
      c.quadraticCurveTo(8, -1.5, 15.5, 6)
      c.quadraticCurveTo(8, 13.5, 0.5, 6)
      c.fill()
    }),
  ),
  // One bough: a stem with needles, pointing right
  fir: PALETTE.fir.map((_, i) =>
    sprite(100, 44, (c) => {
      const random = seededRandom(i + 40)
      c.lineCap = 'round'
      for (let k = 0; k < 150; k++) {
        const t = k / 150
        const x = 2 + t * 92
        const y = 14 + t * t * 14
        const side = k % 2 ? 1 : -1
        const length = (1 - t * 0.75) * (13 + random() * 6)
        const shade = random() > 0.6 ? 1 : random() < 0.3 ? -1 : 0
        c.strokeStyle = PALETTE.fir[clamp(i + shade, 0, 5)]
        c.lineWidth = 1.5
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + length * 0.75, y + side * length * (side > 0 ? 0.8 : 0.42))
        c.stroke()
      }
    }),
  ),
})

// ── Skeletons ───────────────────────────────────────────────────────────────

/** When in a plant's growth each level of branches appears. */
const BIRTH = [0, 0.14, 0.27, 0.4, 0.56, 0.7, 0.82]

type Branch = {
  parent: number
  depth: number
  angle: number
  length: number
  width: number
  birth: number
  bow: number
  phase: number
  // Where it is in the current frame
  fromX: number
  fromY: number
  x: number
  y: number
  turned: number
  grown: number
  thick: number
}

type Leaf = {
  branch: number
  along: number
  angle: number
  distance: number
  size: number
  shade: number
  birth: number
  /** Leaves on a young trunk fall once the crown is there. */
  end: number
  back: boolean
}

type Shape = {
  levels: number
  length: number
  width: number
  keep: number
  spread: number
  three: number
  leaves: number
  puff: number
  size: number
}

function growBranches(seed: number, shape: Shape) {
  const random = seededRandom(seed)
  const branches: Branch[] = []
  const leaves: Leaf[] = []
  const add = (parent: number, depth: number, angle: number, length: number, width: number) => {
    const id = branches.length
    const birth = BIRTH[depth] + random() * 0.05
    branches.push({
      parent,
      depth,
      angle,
      length,
      width,
      birth,
      bow: (random() - 0.5) * 0.3,
      phase: random() * 6,
      fromX: 0,
      fromY: 0,
      x: 0,
      y: 0,
      turned: 0,
      grown: 0,
      thick: 0,
    })
    const last = depth >= shape.levels - 1
    if (depth >= 1) {
      for (let i = 0; i < (last ? shape.leaves : 3); i++) {
        leaves.push({
          branch: id,
          along: last ? 0.2 + random() * 0.95 : 0.35 + random() * 0.65,
          angle: random() * 6.283,
          distance: last ? 3 + random() * shape.puff : 2,
          size: (0.75 + random() * 0.5) * shape.size,
          shade: random(),
          birth: birth + 0.07 + random() * 0.1,
          end: last ? 9 : BIRTH[depth] + 0.36 + random() * 0.12,
          back: random() < 0.42,
        })
      }
    }
    if (depth >= shape.levels) return
    const forks = depth === 0 ? 3 : random() < shape.three ? 3 : 2
    for (let i = 0; i < forks; i++) {
      const side = forks === 3 ? i - 1 : i ? 1 : -1
      const spread = (shape.spread + random() * 0.22) * side + (random() - 0.5) * 0.16
      add(
        id,
        depth + 1,
        spread,
        length * (shape.keep + random() * 0.12) * (side ? 0.96 : 1.02),
        width * (side ? 0.6 : 0.7),
      )
    }
  }
  add(-1, 0, 0.02, shape.length, shape.width)
  return { branches, leaves }
}

type Root = {
  parent: number
  depth: number
  angle: number
  length: number
  birth: number
  bow: number
}

function growRoots(seed: number) {
  const random = seededRandom(seed)
  const roots: Root[] = []
  const add = (parent: number, depth: number, angle: number, length: number) => {
    const id = roots.length
    roots.push({
      parent,
      depth,
      angle,
      length,
      birth: depth * 0.16 + random() * 0.05,
      bow: (random() - 0.5) * 0.7,
    })
    if (depth >= 3) return
    for (const side of [-1, 1]) {
      add(
        id,
        depth + 1,
        angle * 0.75 + side * (0.3 + random() * 0.35),
        length * (0.62 + random() * 0.2),
      )
    }
  }
  for (const angle of [-1.12, -0.5, 0.06, 0.6, 1.2]) add(-1, 0, angle, 34 + random() * 12)
  return roots
}

const growTrees = () => ({
  oak: growBranches(11, {
    levels: 5,
    length: 74,
    width: 21,
    keep: 0.68,
    spread: 0.52,
    three: 0.55,
    leaves: 7,
    puff: 17,
    size: 1.02,
  }),
  cherry: growBranches(29, {
    levels: 5,
    length: 60,
    width: 15,
    keep: 0.72,
    spread: 0.6,
    three: 0.35,
    leaves: 9,
    puff: 15,
    size: 0.86,
  }),
  maple: growBranches(5, {
    levels: 5,
    length: 52,
    width: 14,
    keep: 0.75,
    spread: 0.55,
    three: 0.4,
    leaves: 7,
    puff: 16,
    size: 1,
  }),
})

// ── The bed ─────────────────────────────────────────────────────────────────

type Plant = {
  kind: Kind
  roots: Root[]
  growth: Spring
  x: number
  sway: number
  swaySpeed: number
}

type FallingLeaf = {
  picture: HTMLCanvasElement
  x: number
  y: number
  angle: number
  speedX: number
  speedY: number
  spin: number
  phase: number
}

export const PLANTS_AT = [0.21, 0.44, 0.64, 0.86]
export const GROUND_FROM_BOTTOM = 104

/** A cut through a garden bed. It moves for a few seconds after a touch and then rests. */
export function createGarden(canvas: HTMLCanvasElement, kinds: Kind[], sizes: number[]) {
  const leaves = paintLeaves()
  const trees = growTrees()
  const plants: Plant[] = kinds.map((kind, i) => ({
    kind,
    roots: growRoots(i * 7 + 3),
    growth: createSpring(sizes[i], 32, 8.5),
    x: 0,
    sway: 0,
    swaySpeed: 0,
  }))
  const pebbles = Array.from({ length: 90 }, (_, i) => {
    const random = seededRandom(i + 200)
    return { x: random(), y: random(), size: 1 + random() * 4.4, tone: random(), a: random() * 3 }
  })
  const blades = Array.from({ length: 330 }, (_, i) => {
    const random = seededRandom(i + 900)
    return {
      x: (i + random()) / 330,
      height: 5 + random() * 11,
      lean: (random() - 0.5) * 9,
      shade: Math.floor(random() * 4) + 1,
    }
  })
  let falling: FallingLeaf[] = []
  let time = 0
  const wind = createBreeze()
  /** How much everything moves by itself: 1, then fading to 0 so the garden comes to rest. */
  let breeze = 0
  let ground = 0
  let unit = 1
  let density = 1

  function limb(
    c: Context,
    [x0, y0, x1, y1]: [number, number, number, number],
    bow: number,
    from: number,
    to: number,
  ) {
    const dx = x1 - x0
    const dy = y1 - y0
    const middleX = (x0 + x1) / 2 - dy * bow
    const middleY = (y0 + y1) / 2 + dx * bow
    const length = Math.hypot(dx, dy) || 1
    const nx = -dy / length
    const ny = dx / length
    const half = (from + to) / 4
    c.beginPath()
    c.moveTo(x0 + (nx * from) / 2, y0 + (ny * from) / 2)
    c.quadraticCurveTo(
      middleX + nx * half,
      middleY + ny * half,
      x1 + (nx * to) / 2,
      y1 + (ny * to) / 2,
    )
    c.arc(x1, y1, to / 2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true)
    c.quadraticCurveTo(
      middleX - nx * half,
      middleY - ny * half,
      x0 - (nx * from) / 2,
      y0 - (ny * from) / 2,
    )
    c.fill()
  }

  /** Setting the whole matrix is much faster than save and restore for thousands of leaves. */
  function stamp(
    c: Context,
    picture: HTMLCanvasElement,
    x: number,
    y: number,
    angle: number,
    scaleX: number,
    scaleY: number,
    originX: number,
    originY: number,
  ) {
    const cos = Math.cos(angle) * density
    const sin = Math.sin(angle) * density
    c.setTransform(
      cos * scaleX,
      sin * scaleX,
      -sin * scaleY,
      cos * scaleY,
      density * x,
      density * y,
    )
    c.drawImage(
      picture,
      -originX,
      -originY,
      picture.width / SPRITE_SCALE,
      picture.height / SPRITE_SCALE,
    )
  }
  const resetTransform = (c: Context) => c.setTransform(density, 0, 0, density, 0, 0)

  function drawTree(c: Context, plant: Plant, kind: Exclude<Kind, 'fir'>) {
    const { branches, leaves: foliage } = trees[kind]
    const x0 = plant.x
    const growth = plant.growth.value / 2
    const scale = mix(0.62, 1, ease(growth)) * unit
    const thickness = 0.1 + 0.9 * Math.max(0, growth) ** 1.5
    const [bark, light] = BARK[kind]

    for (const branch of branches) {
      const parent = branches[branch.parent] as Branch | undefined
      branch.grown =
        ease((growth - branch.birth) / 0.3) * (parent ? Math.min(1, parent.grown * 1.4) : 1)
      if (branch.grown <= 0.002) continue
      branch.fromX = parent ? parent.x : x0
      branch.fromY = parent ? parent.y : ground + 2
      branch.turned =
        (parent ? parent.turned : -Math.PI / 2) +
        branch.angle +
        plant.sway * (0.05 + branch.depth * 0.022) +
        Math.sin(time * 1.25 + branch.phase + x0 * 0.01) * 0.006 * (1 + branch.depth) * breeze
      const length = branch.length * scale * branch.grown
      branch.x = branch.fromX + Math.cos(branch.turned) * length
      branch.y = branch.fromY + Math.sin(branch.turned) * length
      branch.thick = Math.max(1, branch.width * thickness * unit * (0.45 + 0.55 * branch.grown))
    }

    const top = ground - (kind === 'oak' ? 172 : 160) * scale * (0.5 + growth * 0.5)
    const reach = 96 * scale
    const drawLeaves = (back: boolean) => {
      for (const leaf of foliage) {
        if (leaf.back !== back) continue
        const branch = branches[leaf.branch]
        if (branch.grown <= 0.05) continue
        const grown = ease((growth - leaf.birth) / 0.1) * (1 - ease((growth - leaf.end) / 0.12))
        if (grown <= 0.03) continue
        const x =
          branch.fromX +
          (branch.x - branch.fromX) * leaf.along +
          Math.cos(leaf.angle) * leaf.distance * scale
        const y =
          branch.fromY +
          (branch.y - branch.fromY) * leaf.along +
          Math.sin(leaf.angle) * leaf.distance * scale
        const flutter =
          Math.sin(time * 2.6 + leaf.angle * 3) *
          (0.06 * breeze + Math.min(0.4, Math.abs(plant.swaySpeed) * 0.12))
        const young = leaf.end < 9
        const light = clamp(
          0.52 -
            (y - top) / (reach * 2.4) -
            (x - x0) / (reach * 4.2) +
            (leaf.shade - 0.5) * 0.55 -
            (back ? 0.26 : 0),
          0,
          0.999,
        )
        const blossom = kind === 'cherry' && !(young && leaf.shade < 0.55)
        const pictures = kind === 'cherry' && !blossom ? leaves.green : leaves[kind]
        const picture = pictures[Math.min(5, Math.floor((young ? 0.35 + light * 0.6 : light) * 6))]
        const size = leaf.size * grown * (young ? 1.25 : 1) * Math.max(0.8, unit)
        const angle =
          (young ? branch.turned + (leaf.angle > 3.14 ? 0.8 : -0.8) : leaf.angle) + flutter
        stamp(
          c,
          picture,
          x,
          y,
          angle,
          size,
          size,
          blossom ? 7 : 1,
          picture.height / SPRITE_SCALE / 2,
        )
      }
      resetTransform(c)
    }

    drawLeaves(true)
    for (const branch of branches) {
      if (branch.grown <= 0.02) continue
      const { fromX, fromY, x, y, thick, bow } = branch
      const taper = branch.depth === 0 ? 0.74 : 0.66
      c.fillStyle = bark
      if (branch.depth === 0) {
        const flare = thick * 0.55
        c.beginPath()
        c.moveTo(fromX - thick / 2 - flare, ground + 3)
        c.quadraticCurveTo(fromX - thick / 2, ground - 3, fromX - thick / 2, ground - thick * 0.9)
        c.lineTo(fromX + thick / 2, ground - thick * 0.9)
        c.quadraticCurveTo(fromX + thick / 2, ground - 3, fromX + thick / 2 + flare, ground + 3)
        c.fill()
      }
      limb(c, [fromX, fromY, x, y], bow * 0.35, thick, thick * taper)
      if (thick > 2.4) {
        c.fillStyle = light
        const offset = thick * 0.2
        limb(
          c,
          [fromX - offset, fromY, x - offset * taper, y],
          bow * 0.35,
          thick * 0.36,
          thick * taper * 0.36,
        )
      }
    }
    drawLeaves(false)
  }

  function drawFir(c: Context, plant: Plant) {
    const growth = Math.max(0, plant.growth.value / 2)
    const tall = 262 * (ease(growth * 0.94 + 0.03) * 0.72 + growth * 0.28) * unit
    if (tall < 3) return
    const lean = plant.sway * 0.07
    const at = (t: number): [number, number, number] => {
      const bend = lean * t * t
      return [plant.x + Math.sin(bend) * tall * t, ground - Math.cos(bend) * tall * t, bend]
    }
    const [tipX, tipY] = at(1)
    c.fillStyle = '#5b4433'
    limb(c, [plant.x, ground + 2, tipX, tipY], 0, Math.max(1.6, 13 * growth ** 1.4 * unit), 1)
    const rows = Math.round(9 + 15 * growth)
    const random = seededRandom(77)
    for (let i = 0; i <= rows; i++) {
      const height = 0.13 + 0.85 * (i / rows) ** 0.94
      const [x, y, bend] = at(height)
      const length = Math.max(7 * unit, (1 - height) * tall * 0.44 + 5 * unit)
      for (let j = 0; j < 7; j++) {
        const turn = (j / 7) * Math.PI * 2 + i * 2.4
        const front = Math.sin(turn)
        const side = Math.cos(turn) < 0 ? -1 : 1
        const size =
          (length * (0.34 + 0.66 * Math.abs(Math.cos(turn))) * (0.72 + random() * 0.4)) / 94
        const light = clamp(
          0.42 + front * 0.2 - side * 0.13 + height * 0.24 + (random() - 0.5) * 0.24,
          0,
          0.99,
        )
        const angle =
          bend +
          side * (0.12 - height * 0.5 + front * 0.13 + (random() - 0.5) * 0.12) +
          Math.sin(time * 1.2 + i * 0.5 + j) * 0.012 * breeze +
          plant.sway * 0.03
        stamp(
          c,
          leaves.fir[Math.floor(light * 6)],
          x,
          y,
          angle,
          side * size,
          size * 1.05 + 0.03,
          2,
          14,
        )
      }
    }
    resetTransform(c)
  }

  function drawRoots(c: Context, plant: Plant) {
    const growth = Math.max(0, plant.growth.value / 2)
    const scale = mix(0.5, 1, growth) * unit
    const strength = (0.25 + 0.75 * growth) * unit
    const seedDepth = plant.growth.value < 0.6 ? 14 * (1 - plant.growth.value / 0.6) : 0
    const points: { x: number; y: number; grown: number }[] = []
    c.fillStyle = 'rgb(214 184 146 / 0.8)'
    for (const root of plant.roots) {
      const parent = points[root.parent]
      const grown = ease((growth - root.birth * 0.9) / 0.35) * (parent ? parent.grown : 1)
      const angle = Math.PI / 2 - root.angle
      const fromX = parent ? parent.x : plant.x
      const fromY = parent ? parent.y : ground + seedDepth
      const length = root.length * scale * grown
      const point = {
        x: fromX + Math.cos(angle) * length * 1.35,
        y: fromY + Math.sin(angle) * length * 0.72,
        grown,
      }
      points.push(point)
      if (grown <= 0.03) continue
      limb(
        c,
        [fromX, fromY, point.x, point.y],
        root.bow * 0.3,
        Math.max(0.8, (5.4 - root.depth * 1.3) * strength),
        Math.max(0.6, (3.6 - root.depth) * strength),
      )
    }
  }

  function drawSeed(c: Context, plant: Plant) {
    const size = plant.growth.value
    const visible = 1 - ease((size - 0.3) / 0.5)
    if (visible <= 0) return
    const { x } = plant
    const y = ground + 24
    c.save()
    c.globalAlpha = visible
    const halo = c.createRadialGradient(x, y, 4, x, y, 40)
    halo.addColorStop(0, 'rgb(255 214 150 / 0.34)')
    halo.addColorStop(1, 'rgb(255 214 150 / 0)')
    c.fillStyle = halo
    c.fillRect(x - 40, y - 40, 80, 80)
    c.translate(x, y)
    c.rotate(-0.5)
    c.scale(1.3, 1.3)
    // A maple key: one round seed, one wing
    c.fillStyle = 'rgb(222 176 112 / 0.9)'
    c.beginPath()
    c.moveTo(3, -4)
    c.bezierCurveTo(14, -15, 30, -13, 33, -4)
    c.bezierCurveTo(26, 2, 12, 4, 3, 4)
    c.fill()
    c.strokeStyle = 'rgb(140 92 44 / 0.7)'
    c.lineWidth = 0.8
    for (let i = 0; i < 5; i++) {
      c.beginPath()
      c.moveTo(5, -1)
      c.quadraticCurveTo(16, -6 + i, 30 - i * 2, -9 + i * 2.6)
      c.stroke()
    }
    const shine = c.createRadialGradient(-3, -4, 1, 0, 0, 10)
    shine.addColorStop(0, '#e8b36c')
    shine.addColorStop(1, '#8a5423')
    c.fillStyle = shine
    c.beginPath()
    c.ellipse(-1, 0, 9, 7, 0, 0, 7)
    c.fill()
    if (size > 0.02) {
      const sprout = ease(size / 0.45)
      resetTransform(c)
      c.strokeStyle = '#9fc46a'
      c.lineWidth = 2.4
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(x, y - 6)
      c.quadraticCurveTo(x + 7 * (1 - sprout), y - 18, x, y - 6 - 24 * sprout)
      c.stroke()
    }
    c.restore()
  }

  function drawSoil(c: Context, width: number, height: number) {
    const corner = 22
    c.beginPath()
    c.moveTo(0, ground)
    for (let x = 0; x <= width; x += 20) c.lineTo(x, ground + Math.sin(x * 0.021) * 1.6)
    c.lineTo(width, ground)
    c.lineTo(width, height - corner)
    c.arcTo(width, height, width - corner, height, corner)
    c.lineTo(corner, height)
    c.arcTo(0, height, 0, height - corner, corner)
    c.closePath()
    const soil = c.createLinearGradient(0, ground, 0, height)
    soil.addColorStop(0, '#3d2919')
    soil.addColorStop(0.2, '#5a3d27')
    soil.addColorStop(0.62, '#6f4e34')
    soil.addColorStop(1, '#4d3423')
    c.fillStyle = soil
    c.fill()
    c.clip()
    for (const pebble of pebbles) {
      c.fillStyle =
        pebble.tone > 0.72
          ? 'rgb(196 176 152 / 0.55)'
          : pebble.tone > 0.4
            ? 'rgb(38 23 13 / 0.42)'
            : 'rgb(148 110 76 / 0.45)'
      c.beginPath()
      c.ellipse(
        pebble.x * width,
        ground + 12 + pebble.y * (height - ground - 14),
        pebble.size * 1.3,
        pebble.size * 0.85,
        pebble.a,
        0,
        7,
      )
      c.fill()
    }
  }

  function drawGrass(c: Context, width: number) {
    c.lineCap = 'round'
    c.lineWidth = 1.7
    const step = width > 700 ? 1 : 3
    for (let i = 0; i < blades.length; i += step) {
      const blade = blades[i]
      const x = blade.x * width
      const pull = plants.reduce(
        (sum, plant) => sum + plant.sway * Math.max(0, 1 - Math.abs(x - plant.x) / 160),
        0,
      )
      const lean = blade.lean + Math.sin(time * 1.6 + x * 0.03) * 1.6 * breeze + pull * 5
      c.strokeStyle = PALETTE.oak[blade.shade]
      c.beginPath()
      c.moveTo(x, ground + 3)
      c.quadraticCurveTo(
        x + lean * 0.3,
        ground - blade.height * 0.6,
        x + lean,
        ground - blade.height,
      )
      c.stroke()
    }
  }

  const surface = fitCanvas(canvas, (c, size) => {
    density = size.density
    ground = size.height - GROUND_FROM_BOTTOM
    unit = clamp(size.width / 500, 0.56, 0.86)
    plants.forEach((plant, i) => (plant.x = PLANTS_AT[i] * size.width))

    c.save()
    drawSoil(c, size.width, size.height)
    for (const plant of plants) drawRoots(c, plant)
    for (const plant of plants) drawSeed(c, plant)
    c.restore()
    for (const plant of plants) {
      const shade = Math.max(0, plant.growth.value / 2) ** 1.1
      c.fillStyle = `rgb(0 0 0 / ${0.3 * shade})`
      c.beginPath()
      c.ellipse(plant.x, ground + 3, 78 * shade * unit, 5, 0, 0, 7)
      c.fill()
    }
    drawGrass(c, size.width)
    for (const plant of plants) {
      if (plant.growth.value < 0.04) continue
      if (plant.kind === 'fir') drawFir(c, plant)
      else drawTree(c, plant, plant.kind)
    }
    for (const leaf of falling) {
      stamp(
        c,
        leaf.picture,
        leaf.x,
        leaf.y,
        leaf.angle,
        0.8,
        0.8 * Math.cos(leaf.angle * 1.7),
        7,
        6,
      )
    }
    resetTransform(c)
  })

  // ── Movement ──────────────────────────────────────────────────────────────

  function settleNow() {
    for (const plant of plants) {
      plant.growth.hold(plant.growth.target)
      plant.sway = 0
      plant.swaySpeed = 0
    }
    falling = []
    breeze = 0
  }

  const loop = createLoop((seconds) => {
    // A view transition can defer React’s cleanup until after the canvas leaves the page.
    if (!canvas.isConnected) return false
    if (prefersReducedMotion()) {
      settleNow()
      surface.redraw()
      return false
    }
    time += seconds
    breeze = clamp(AMBIENT_SECONDS - wind.age)
    const parts = Math.ceil(seconds / 0.05)
    const part = seconds / parts
    let moving = breeze > 0
    for (const plant of plants) {
      if (plant.growth.step(seconds)) moving = true
      for (let i = 0; i < parts; i++) {
        plant.swaySpeed += (-26 * plant.sway - 2.3 * plant.swaySpeed) * part
        plant.sway = clamp(plant.sway + plant.swaySpeed * part, -3, 3)
      }
      if (Math.abs(plant.sway) > 0.004 || Math.abs(plant.swaySpeed) > 0.02) moving = true
      else plant.sway = plant.swaySpeed = 0
      const { kind } = plant
      if (
        kind !== 'fir' &&
        Math.abs(plant.swaySpeed) > 5 &&
        plant.growth.value > 0.8 &&
        falling.length < 46 &&
        Math.random() < seconds * 26 * plant.growth.value
      ) {
        const from = trees[kind].branches.filter(({ grown, depth }) => grown > 0.5 && depth > 1)
        const branch = from[Math.floor(Math.random() * from.length)] as Branch | undefined
        if (branch) {
          falling.push({
            picture: leaves[kind][2 + Math.floor(Math.random() * 4)],
            x: branch.x,
            y: branch.y,
            angle: Math.random() * 6,
            speedX: plant.swaySpeed * 9,
            speedY: 6,
            spin: (Math.random() - 0.5) * 7,
            phase: Math.random() * 6,
          })
        }
      }
    }
    for (const leaf of falling) {
      leaf.speedY = Math.min(46, leaf.speedY + 60 * seconds)
      leaf.speedX *= 1 - 0.9 * seconds
      leaf.x += (leaf.speedX + Math.sin(time * 3 + leaf.phase) * 26) * seconds
      leaf.y += leaf.speedY * seconds
      leaf.angle += leaf.spin * seconds
    }
    falling = falling.filter((leaf) => leaf.y < ground - 2)
    surface.redraw()
    return moving || falling.length > 0
  })

  const wake = () => {
    wind.begin()
    loop.start()
  }
  wake()

  return {
    /** The plant nearest to a point across the canvas. */
    nearest: (x: number) =>
      plants.reduce(
        (best, plant, i) => (Math.abs(plant.x - x) < Math.abs(plants[best].x - x) ? i : best),
        0,
      ),
    size: (index: number) => plants[index].growth.value,
    /** Grows or shrinks to a size on its own. */
    grow(index: number, size: number) {
      plants[index].growth.to(size)
      wake()
    },
    /** Follows a hand: `size` may be between two sizes, `lean` is how far it is pulled aside. */
    hold(index: number, size: number, lean: number) {
      const plant = plants[index]
      plant.growth.hold(size < 0 ? 0 : size > 2 ? 2 + 0.12 * Math.tanh((size - 2) * 2) : size)
      if (!prefersReducedMotion()) plant.sway = mix(plant.sway, clamp(lean, -2.4, 2.4), 0.25)
      plant.swaySpeed = 0
      surface.redraw()
      loop.start()
    },
    nudge(index: number) {
      plants[index].swaySpeed += 1.1
      wake()
    },
    /** A pointer that moves through the leaves takes them along. */
    brush(x: number, y: number, distance: number) {
      // WebKit reports a stationary pointer again as the panel scrolls into place.
      if (distance === 0 || y > ground + 20 || prefersReducedMotion()) return
      for (const plant of plants) {
        const near = Math.max(0, 1 - Math.abs(x - plant.x) / 170)
        plant.swaySpeed = clamp(plant.swaySpeed + distance * 0.05 * near, -9, 9)
      }
      wake()
    },
    destroy() {
      loop.stop()
      surface.destroy()
    },
  }
}

export type Garden = ReturnType<typeof createGarden>
