import { clamp, fitCanvas, mix, prefersReducedMotion, seededRandom } from './demoKit'

type Point = readonly [x: number, y: number]
type Stop = readonly [position: number, color: string]
type Place = (u: number, v: number) => Point

type TowerWindow = {
  index: number
  column: number
  row: number
  corners: Point[]
  x: number
  y: number
  on: boolean
  /** 0 is dark, 1 is fully lit */
  glow: number
  /** When it switches on or off, on the tower's own clock */
  switchAt: number
  failAt: number
  failing: boolean
  /** A single window strikes like an old tube light; larger groups fade in smoothly. */
  strikes: boolean
  interior: number
  tone: number
  shade: number
  wait: number
}

export const WINDOW_COUNT = 100
const STRIKE = [0, 0.75, 0.12, 0.9, 0.25, 0.6, 1]
const SWITCH_SECONDS = 0.34
/** The cars pull up and a fault glows steadily this long after the last action. */
const REST_AFTER_MS = 4500
/** Jump past every pending switch when a frame or the whole sequence must settle. */
const PAST_EVERY_DELAY = 9

/** Square to quadrilateral, so the windows sit in true perspective. */
function perspective([p0, p1, p2, p3]: Point[]): Place {
  const dx1 = p1[0] - p2[0]
  const dx2 = p3[0] - p2[0]
  const sx = p0[0] - p1[0] + p2[0] - p3[0]
  const dy1 = p1[1] - p2[1]
  const dy2 = p3[1] - p2[1]
  const sy = p0[1] - p1[1] + p2[1] - p3[1]
  const denominator = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / denominator
  const h = (dx1 * sy - sx * dy1) / denominator
  const a = p1[0] - p0[0] + g * p1[0]
  const b = p3[0] - p0[0] + h * p3[0]
  const d = p1[1] - p0[1] + g * p1[1]
  const e = p3[1] - p0[1] + h * p3[1]
  return (u, v) => {
    const w = g * u + h * v + 1
    return [(a * u + b * v + p0[0]) / w, (d * u + e * v + p0[1]) / w]
  }
}

function geometryFor(width: number) {
  const scale = Math.min(1, width / 330)
  const left = (width - 326 * scale) / 2
  const at = (x: number, y: number): Point => [left + x * scale, y]
  const front = [at(0, 296), at(252, 262), at(252, 636), at(0, 622)]
  const side = [at(252, 262), at(322, 288), at(322, 624), at(252, 636)]
  return { front, side, onFront: perspective(front), onSide: perspective(side), horizon: 604 }
}
type Geometry = ReturnType<typeof geometryFor>

function shape(c: CanvasRenderingContext2D, points: Point[]) {
  c.beginPath()
  points.forEach(([x, y], index) => (index ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
}

function linear(
  c: CanvasRenderingContext2D,
  [x0, y0, x1, y1]: [number, number, number, number],
  ...stops: Stop[]
) {
  const gradient = c.createLinearGradient(x0, y0, x1, y1)
  for (const [position, color] of stops) gradient.addColorStop(position, color)
  return gradient
}

function radial(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  ...stops: Stop[]
) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius)
  for (const [position, color] of stops) gradient.addColorStop(position, color)
  return gradient
}

/** Maps a 100 by 118 unit window onto its place in the wall. */
function enter(c: CanvasRenderingContext2D, { corners: [a, b, , d] }: TowerWindow) {
  c.transform(
    (b[0] - a[0]) / 100,
    (b[1] - a[1]) / 100,
    (d[0] - a[0]) / 118,
    (d[1] - a[1]) / 118,
    a[0],
    a[1],
  )
}

/** Everything that never changes: sky, hills, city, street and the dark tower. Painted once. */
function paintBackdrop(
  { front, side, onFront, onSide, horizon }: Geometry,
  windows: TowerWindow[],
  width: number,
  height: number,
  density: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  const c = canvas.getContext('2d')
  if (!c) return canvas
  c.scale(density, density)
  const random = seededRandom(9)

  c.fillStyle = linear(
    c,
    [0, 0, 0, horizon],
    [0, '#050914'],
    [0.45, '#0c1730'],
    [0.8, '#1d2c4a'],
    [1, '#3a4560'],
  )
  c.fillRect(0, 0, width, height)
  for (let i = 0; i < 150; i++) {
    const y = random() ** 1.6 * horizon * 0.72
    c.fillStyle = `rgba(226,234,255,${0.12 + random() * 0.6 * (1 - y / horizon)})`
    const size = random() < 0.1 ? 1.5 : 0.8
    c.fillRect(random() * width, y, size, size)
  }

  const [moonX, moonY, moon] = [width - 26, 236, 11]
  c.fillStyle = radial(
    c,
    moonX,
    moonY,
    moon * 7,
    [0, 'rgba(190,208,255,.26)'],
    [0.3, 'rgba(170,190,240,.09)'],
    [1, 'rgba(170,190,240,0)'],
  )
  c.fillRect(moonX - moon * 7, moonY - moon * 7, moon * 14, moon * 14)
  c.fillStyle = linear(
    c,
    [moonX - moon, moonY - moon, moonX + moon, moonY + moon],
    [0, '#fdfdf8'],
    [1, '#c9d2e4'],
  )
  c.beginPath()
  c.arc(moonX, moonY, moon, 0, 7)
  c.fill()
  c.fillStyle = 'rgba(150,164,194,.34)'
  for (const [x, y, size] of [
    [-0.3, -0.2, 0.24],
    [0.25, 0.1, 0.3],
    [-0.1, 0.45, 0.18],
    [0.35, -0.42, 0.13],
  ]) {
    c.beginPath()
    c.arc(moonX + x * moon, moonY + y * moon, size * moon, 0, 7)
    c.fill()
  }

  const ridge = (base: number, rise: number, seed: number, fill: CanvasGradient) => {
    const bump = seededRandom(seed)
    c.beginPath()
    c.moveTo(-10, horizon + 2)
    let y = base
    for (let x = -10; x <= width + 26; x += 26) {
      y = mix(y, base - rise * bump(), 0.55)
      c.lineTo(x, y)
    }
    c.lineTo(width + 26, horizon + 2)
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
  ridge(
    horizon - 74,
    66,
    5,
    linear(c, [0, horizon - 150, 0, horizon], [0, '#1c2a47'], [1, '#2c3a57']),
  )
  ridge(
    horizon - 44,
    40,
    12,
    linear(c, [0, horizon - 90, 0, horizon], [0, '#131e35'], [1, '#1f2b45']),
  )

  for (const { top, wall, lit } of [
    { top: 96, wall: '#111a2d', lit: 0.2 },
    { top: 58, wall: '#0b1220', lit: 0.34 },
  ]) {
    for (let x = -8; x < width;) {
      const wide = 20 + random() * 44
      const tall = 16 + random() * random() * top * 1.5
      c.fillStyle = wall
      c.fillRect(x, horizon - tall, wide, tall + 2)
      c.fillStyle = 'rgba(190,206,240,.1)'
      c.fillRect(x, horizon - tall, wide, 1)
      for (let y = horizon - tall + 6; y < horizon - 5; y += 7)
        for (let dot = x + 4; dot < x + wide - 4; dot += 6)
          if (random() < lit * 0.4) {
            c.fillStyle = `rgba(176,196,236,${0.14 + random() * 0.3})`
            c.fillRect(dot, y, 2, 2.6)
          }
      x += wide + random() * 6
    }
  }

  const [topLeft, topRight, bottomRight, bottomLeft] = front
  c.fillStyle = linear(c, [0, horizon, 0, height], [0, '#0d1424'], [0.2, '#0a101d'], [1, '#111a2c'])
  c.fillRect(0, horizon, width, height - horizon)
  c.fillStyle = 'rgba(150,172,220,.18)'
  c.fillRect(0, horizon, width, 1.2)
  // The moonlight falls from the right, so the tower throws its shadow to the left.
  c.fillStyle = 'rgba(2,5,12,.5)'
  shape(c, [
    bottomLeft,
    bottomRight,
    [bottomRight[0] - 40, height + 20],
    [bottomLeft[0] - 150, height + 20],
  ])
  c.fill()
  for (let i = 0; i < 70; i++) {
    const y = horizon + 6 + random() * (height - horizon)
    c.fillStyle = `rgba(170,190,235,${random() * 0.07})`
    c.fillRect(random() * width, y, 20 + random() * 90, 1)
  }

  // Roof
  const [roofX, roofY] = topRight
  const k = 0.62
  c.strokeStyle = '#46587a'
  c.lineWidth = 2 * k
  c.beginPath()
  c.moveTo(roofX - 74 * k, roofY - 24 * k)
  c.lineTo(roofX - 74 * k, roofY - 50 * k)
  c.stroke()
  c.fillStyle = '#1a2438'
  shape(c, [
    [roofX - 128 * k, roofY - 14 * k],
    [roofX - 38 * k, roofY - 30 * k],
    [roofX - 38 * k, roofY + 4],
    [roofX - 128 * k, roofY + 20 * k],
  ])
  c.fill()
  c.fillStyle = '#3c4c6b'
  shape(c, [
    [roofX - 38 * k, roofY - 30 * k],
    [roofX + 8 * k, roofY - 12 * k],
    [roofX + 8 * k, roofY + 8],
    [roofX - 38 * k, roofY + 4],
  ])
  c.fill()

  // Side wall, moonlit
  const line = (from: Point, to: Point) => {
    c.beginPath()
    c.moveTo(...from)
    c.lineTo(...to)
    c.stroke()
  }
  c.fillStyle = linear(c, [topRight[0], 0, side[1][0], 0], [0, '#4a5b7d'], [1, '#33425f'])
  shape(c, side)
  c.fill()
  c.lineWidth = 1.4
  c.strokeStyle = 'rgba(12,18,32,.38)'
  for (let i = 1; i < 6; i++) line(onSide(i / 6, 0), onSide(i / 6, 1))
  c.strokeStyle = 'rgba(12,18,32,.26)'
  for (let i = 1; i < 11; i++) {
    const v = 0.045 + (i - 0.18) * 0.0865
    line(onSide(0, v), onSide(1, v))
  }
  shape(c, side)
  c.fillStyle = linear(
    c,
    [0, side[1][1], 0, side[2][1]],
    [0, 'rgba(8,13,26,0)'],
    [0.6, 'rgba(8,13,26,.12)'],
    [1, 'rgba(8,13,26,.62)'],
  )
  c.fill()

  // Front wall, in shade
  const panel = (left: number, top: number, right: number, bottom: number, fill: string) => {
    shape(c, [
      onFront(left, top),
      onFront(right, top),
      onFront(right, bottom),
      onFront(left, bottom),
    ])
    c.fillStyle = fill
    c.fill()
  }
  c.fillStyle = linear(c, [topLeft[0], 0, topRight[0], 0], [0, '#1a2336'], [1, '#26324a'])
  shape(c, front)
  c.fill()
  for (let i = 0; i <= 10; i++) {
    const v = 0.028 + i * 0.0865
    panel(0, v, 1, v + 0.009, 'rgba(134,156,204,.2)')
    panel(0, v + 0.009, 1, v + 0.015, 'rgba(3,6,14,.5)')
  }
  for (let i = 0; i <= 10; i++) {
    const u = 0.0385 + i * 0.0905
    panel(u, 0.028, u + 0.012, 0.9, 'rgba(128,150,198,.09)')
  }
  for (const item of windows) {
    const { shade } = item
    c.save()
    enter(c, item)
    c.fillStyle = '#070c17'
    c.fillRect(-7, -7, 114, 132)
    c.fillStyle = linear(
      c,
      [0, 0, 0, 118],
      [0, `rgb(${22 + shade * 12},${33 + shade * 14},${56 + shade * 20})`],
      [1, '#0c1424'],
    )
    c.fillRect(0, 0, 100, 118)
    c.fillStyle = `rgba(178,200,250,${0.05 + shade * 0.07})`
    c.beginPath()
    c.moveTo(0, 60 + shade * 30)
    c.lineTo(62, 0)
    c.lineTo(96, 0)
    c.lineTo(0, 98)
    c.fill()
    c.fillStyle = '#0a101e'
    c.fillRect(48, 0, 4, 118)
    c.fillStyle = 'rgba(160,182,230,.42)'
    c.fillRect(-9, 121, 118, 6)
    c.restore()
  }

  // Parapet, lobby and the bright near corner
  panel(-0.006, -0.012, 1, 0.013, '#35435f')
  shape(c, [onSide(0, -0.012), onSide(1.012, -0.012), onSide(1.012, 0.013), onSide(0, 0.013)])
  c.fillStyle = '#6d80a6'
  c.fill()
  panel(0.05, 0.925, 0.95, 1, '#0a111f')
  for (let i = 0; i < 9; i++) {
    const u = 0.06 + i * 0.098
    panel(u, 0.934, u + 0.086, 1, i === 4 ? '#50617f' : '#1c2940')
  }
  shape(c, [
    onFront(0.4, 0.915),
    onFront(0.62, 0.915),
    onFront(0.625, 0.928),
    onFront(0.395, 0.928),
  ])
  c.fillStyle = '#7587ab'
  c.fill()
  c.strokeStyle = 'rgba(176,198,246,.5)'
  c.lineWidth = 1.2
  line(topRight, bottomRight)
  return canvas
}

/** Someone lives behind each lit window: blinds, a person, a lamp, a plant, shelves or curtains. */
function paintRoom(c: CanvasRenderingContext2D, item: TowerWindow) {
  const { failing, tone, interior } = item
  c.save()
  enter(c, item)
  c.globalAlpha = Math.min(1, item.glow)
  c.fillStyle = failing
    ? linear(c, [0, 0, 0, 118], [0, '#ff8a7a'], [0.5, '#f0392b'], [1, '#8e120b'])
    : linear(
        c,
        [0, 0, 0, 118],
        [0, '#fff3dc'],
        [0.34, tone > 0.5 ? '#ffd49a' : '#ffe0b4'],
        [1, tone > 0.5 ? '#d98a45' : '#e6a465'],
      )
  c.fillRect(0, 0, 100, 118)
  c.beginPath()
  c.rect(0, 0, 100, 118)
  c.clip()
  c.fillStyle = failing ? 'rgba(70,4,0,.75)' : 'rgba(92,48,14,.78)'
  if (interior === 0) {
    for (let y = 4; y < 58; y += 9) c.fillRect(0, y, 100, 4.6)
  } else if (interior === 1) {
    c.beginPath()
    c.arc(66, 58, 11, 0, 7)
    c.fill()
    c.beginPath()
    c.moveTo(42, 120)
    c.quadraticCurveTo(44, 74, 66, 72)
    c.quadraticCurveTo(90, 74, 92, 120)
    c.fill()
  } else if (interior === 2) {
    c.fillRect(25, 0, 2, 32)
    c.beginPath()
    c.moveTo(14, 46)
    c.lineTo(20, 32)
    c.lineTo(33, 32)
    c.lineTo(39, 46)
    c.fill()
    c.fillRect(56, 84, 44, 5)
    c.fillRect(64, 64, 26, 17)
  } else if (interior === 3) {
    c.fillRect(66, 92, 22, 26)
    for (const [x, y] of [
      [50, 58],
      [62, 44],
      [78, 40],
      [92, 50],
      [100, 66],
    ]) {
      c.beginPath()
      c.moveTo(77, 94)
      c.quadraticCurveTo((77 + x) / 2 - 7, y + 12, x, y)
      c.quadraticCurveTo((77 + x) / 2 + 9, y + 26, 77, 94)
      c.fill()
    }
  } else if (interior === 4) {
    for (const y of [34, 66, 98]) c.fillRect(56, y, 44, 4)
    for (let i = 0; i < 6; i++) {
      const tall = 17 + (i % 3) * 4
      c.fillRect(59 + i * 6.4, 66 - tall, 4.6, tall)
    }
    for (let i = 0; i < 4; i++) c.fillRect(62 + i * 7, 79, 5, 19)
  } else if (interior === 5) {
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(30, 40, 8, 118)
    c.lineTo(0, 118)
    c.moveTo(100, 0)
    c.quadraticCurveTo(70, 40, 92, 118)
    c.lineTo(100, 118)
    c.fill()
  }
  c.fillStyle = failing ? '#4a0703' : '#4c2c11'
  c.fillRect(48, 0, 4, 118)
  c.fillStyle = 'rgba(0,0,0,.2)'
  c.fillRect(0, 0, 100, 3)
  c.restore()
}

function glowSprite(rgb: string) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 128
  const c = sprite.getContext('2d')
  if (!c) return sprite
  c.fillStyle = radial(
    c,
    64,
    64,
    64,
    [0, `rgba(${rgb},.62)`],
    [0.24, `rgba(${rgb},.26)`],
    [0.6, `rgba(${rgb},.07)`],
    [1, `rgba(${rgb},0)`],
  )
  c.fillRect(0, 0, 128, 128)
  return sprite
}

/** One hundred windows at night. The component decides who is lit; this draws it. */
export function createTower(
  canvas: HTMLCanvasElement,
  { onLit, onWake }: { onLit: (lit: number) => void; onWake: () => void },
) {
  const random = seededRandom(41)
  const windows: TowerWindow[] = Array.from({ length: WINDOW_COUNT }, (_, index) => ({
    index,
    column: index % 10,
    row: Math.floor(index / 10),
    corners: [],
    x: 0,
    y: 0,
    on: false,
    glow: 0,
    switchAt: 0,
    failAt: Infinity,
    failing: false,
    strikes: false,
    interior: Math.floor(random() * 7),
    tone: random(),
    shade: random(),
    wait: random(),
  }))
  const cars = [
    { x: 0.1, speed: 0.045 },
    { x: 0.72, speed: -0.034 },
  ]
  const warm = glowSprite('255,190,104')
  const hot = glowSprite('255,72,56')
  let clock = 0
  let restsAt = performance.now() + REST_AFTER_MS
  let everyone = false
  let geometry = geometryFor(330)
  let backdrop: HTMLCanvasElement | null = null
  let backdropFor = ''

  function prepare(width: number, height: number, density: number) {
    const key = `${width}x${height}@${density}`
    if (key === backdropFor) return
    geometry = geometryFor(width)
    const { onFront } = geometry
    for (const item of windows) {
      const u = 0.058 + item.column * 0.0905
      const v = 0.045 + item.row * 0.0865
      item.corners = [
        onFront(u, v),
        onFront(u + 0.069, v),
        onFront(u + 0.069, v + 0.063),
        onFront(u, v + 0.063),
      ]
      item.x = (item.corners[0][0] + item.corners[2][0]) / 2
      item.y = (item.corners[0][1] + item.corners[2][1]) / 2
    }
    backdrop = paintBackdrop(geometry, windows, width, height, density)
    backdropFor = key
  }

  const view = fitCanvas(canvas, (c, { width, height, density }) => {
    prepare(width, height, density)
    if (backdrop) c.drawImage(backdrop, 0, 0, width, height)
    const lit = windows.filter(({ glow }) => glow > 0.01)
    const columns = Array<number>(10).fill(0)
    let total = 0
    for (const { failing, column, glow } of lit) {
      if (!failing) columns[column] += glow
      total += glow
    }
    const { front, onFront } = geometry
    c.globalCompositeOperation = 'screen'
    if (total > 2) {
      shape(c, front)
      c.fillStyle = `rgba(255,168,84,${Math.min(0.11, total * 0.0011)})`
      c.fill()
    }
    const halo = (item: TowerWindow, size: number, alpha: number) => {
      c.globalAlpha = item.glow * alpha
      c.drawImage(item.failing ? hot : warm, item.x - size / 2, item.y - size / 2, size, size)
    }
    const spread = mix(0.95, 0.3, Math.min(1, total / 60))
    for (const item of lit) halo(item, 74, item.failing ? 0.95 : spread)
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
    for (const item of lit) paintRoom(c, item)
    c.globalCompositeOperation = 'screen'
    for (const item of lit) halo(item, 44.4, item.failing ? 0.5 : 0.2)

    // Wet street
    const street = Math.max(front[3][1], front[2][1])
    c.save()
    c.beginPath()
    c.rect(0, street, width, height - street)
    c.clip()
    columns.forEach((strength, column) => {
      if (strength < 0.05) return
      const [x] = onFront(0.092 + column * 0.0905, 1)
      const alpha = Math.min(0.62, 0.1 + strength * 0.055)
      const wide = 23
      const tall = (height - street) * 2.3
      c.globalAlpha = Math.min(1, alpha * 1.9)
      c.drawImage(warm, x - wide, street - tall * 0.42, wide * 2, tall)
      c.globalAlpha = alpha * 0.8
      c.fillStyle = 'rgba(255,206,140,.5)'
      for (let k = 0; k < 6; k++) {
        const length = wide * (0.9 - k * 0.09)
        const y = street + 4 + k * (height - street) * 0.16
        c.fillRect(x - length / 2 + Math.sin(k * 2.4 + column) * 3, y, length, 1)
      }
    })
    c.restore()

    // Two cars, a long way below
    if (!prefersReducedMotion()) {
      cars.forEach((car, index) => {
        const x = car.x * width
        const y = height - (index ? 12 : 24)
        c.globalAlpha = 0.9
        c.drawImage(index ? hot : warm, x - 24, y - 15, 48, 30)
        c.fillStyle = index ? '#ff8578' : '#fff3d4'
        c.fillRect(x - 5, y - 1, 3, 2)
        c.fillRect(x + 3, y - 1, 3, 2)
      })
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  })

  /** One faulty window flickers. A whole tower only pulses slowly, so nothing big ever flashes. */
  function failingGlow({ index }: TowerWindow) {
    if (prefersReducedMotion()) return 1
    if (everyone) return 0.78 + 0.22 * Math.sin(clock * 4 + index * 1.7)
    const flicker = Math.sin(clock * 13 + index) * Math.sin(clock * 5.3 + index * 2)
    return flicker > -0.15 ? 1 : 0.32
  }

  /** Returns whether anything is still moving, so the loop can stop once nothing is. */
  function step(seconds: number, finishLighting = false) {
    // Falls from 1 to 0 over the last second, so nothing stops abruptly.
    const energy = clamp((restsAt - performance.now()) / 1000)
    let moving = energy > 0
    const still = finishLighting || energy === 0 || prefersReducedMotion()
    clock += still ? PAST_EVERY_DELAY : seconds
    let lit = 0
    for (const item of windows) {
      const age = clock - item.switchAt
      if (clock >= item.failAt) item.failing = true
      else if (item.failAt < Infinity) moving = true
      if (item.failing) item.glow = Math.max(failingGlow(item), 1 - energy)
      else if (item.on) {
        if (age < 0) item.glow = 0
        else if (still || age > SWITCH_SECONDS) item.glow = 1
        else if (item.strikes) item.glow = STRIKE[Math.floor((age / SWITCH_SECONDS) * 6)]
        else item.glow = age / SWITCH_SECONDS
        if (item.glow < 1) moving = true
      } else if (item.glow > 0) {
        if (age >= 0) item.glow = still ? 0 : Math.max(0, item.glow - seconds * 7)
        moving = true
      }
      if (item.on && !item.failing && age >= 0) lit++
    }
    for (const car of cars) {
      car.x += car.speed * seconds * energy
      if (car.x > 1.15) car.x = -0.15
      if (car.x < -0.15) car.x = 1.15
    }
    onLit(lit)
    if (!finishLighting) view.redraw()
    return moving
  }
  const settle = () => {
    if (prefersReducedMotion()) step(0)
  }
  // Only a visitor action buys more time. Timers continue the same sequence.
  const wake = (fromAction: boolean) => {
    if (fromAction) restsAt = performance.now() + REST_AFTER_MS
    onWake()
    settle()
  }

  return {
    step,
    settle,
    windows: windows as readonly Readonly<TowerWindow>[],
    light(index: number, { wait = 0, strikes = false, automatic = false } = {}) {
      Object.assign(windows[index], { on: true, strikes, switchAt: clock + wait })
      wake(!automatic)
    },
    fail(index: number) {
      windows[index].failing = true
      wake(false)
    },
    turnOff(index: number) {
      Object.assign(windows[index], {
        on: false,
        failing: false,
        failAt: Infinity,
        switchAt: clock,
      })
      wake(true)
    },
    /** The rest follow in rings around the first window. */
    lightRest(first: number, skipped: number | null) {
      const from = windows[first]
      let count = 0
      for (const item of windows) {
        if (item.on || item.index === skipped) continue
        const distance = Math.hypot(item.column - from.column, item.row - from.row)
        Object.assign(item, {
          on: true,
          strikes: false,
          switchAt: clock + distance * 0.11 + item.wait * 0.12,
        })
        count++
      }
      wake(true)
      return count
    },
    finishLighting() {
      // The story timer still runs off screen. Finish the count without painting a hidden frame.
      step(0, true)
    },
    lightEveryone() {
      everyone = true
      for (const item of windows)
        Object.assign(item, { on: true, strikes: false, switchAt: clock + item.wait * 0.5 })
      wake(true)
    },
    failEveryone() {
      for (const item of windows) item.failAt = clock + item.wait * 0.5
      wake(false)
    },
    /** All dark again, from the top floor down unless it happens at once. */
    clear(atOnce = false) {
      for (const item of windows)
        Object.assign(item, {
          on: false,
          failing: false,
          failAt: Infinity,
          switchAt: atOnce ? clock : clock + (9 - item.row) * 0.03,
        })
      everyone = false
      wake(!atOnce)
    },
    windowAt(x: number, y: number) {
      let nearest = 24
      let found: number | null = null
      for (const item of windows) {
        const distance = Math.hypot(item.x - x, item.y - y)
        if (distance >= nearest) continue
        nearest = distance
        found = item.index
      }
      return found
    },
    destroy: view.destroy,
  }
}

export type Tower = ReturnType<typeof createTower>
