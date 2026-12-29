import { mix, seededRandom } from '@/components/examples/demoKit'
import type { Vec } from './webglKit'

/** The parts of the desk that light up when their story is near. */
const SCREEN = 1
const NOTEBOOK = 2
const PHONES = 3

const SUN: Vec = [0.42, 0.78, 0.46]
const LAMP: Vec = [-0.4, 0.38, -0.04]
const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif'

/** Soft shadows on the wood: where, how wide, how deep and how dark. */
const SHADOWS = [
  [0, -0.2, 0.17, 0.1, 0.62],
  [0, 0.13, 0.25, 0.085, 0.5],
  [0.3, 0.14, 0.045, 0.05, 0.55],
  [0.5, 0.13, 0.17, 0.13, 0.35],
  [0.3, -0.12, 0.07, 0.06, 0.6],
  [-0.62, -0.22, 0.11, 0.1, 0.6],
  [0.64, -0.2, 0.12, 0.11, 0.7],
  [-0.44, 0.09, 0.15, 0.07, 0.5],
]

/** A small drawing whose pixels color the points of a surface. */
function picture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return (): Vec => [1, 1, 1]
  draw(context)
  const { data } = context.getImageData(0, 0, width, height)
  return (across: number, down: number): Vec => {
    const x = Math.min(width - 1, Math.floor(across * width))
    const y = Math.min(height - 1, Math.floor(down * height))
    const at = (y * width + x) * 4
    return [data[at] / 255, data[at + 1] / 255, data[at + 2] / 255]
  }
}

const webPage = () =>
  picture(640, 372, (c) => {
    c.fillStyle = '#fbfbfd'
    c.fillRect(0, 0, 640, 372)
    c.fillStyle = '#e9e9ee'
    c.fillRect(0, 0, 640, 26)
    for (const [i, color] of ['#ff5f57', '#febc2e', '#28c840'].entries()) {
      c.fillStyle = color
      c.beginPath()
      c.arc(18 + i * 18, 13, 5, 0, 7)
      c.fill()
    }
    c.fillStyle = '#1d1d1f'
    c.font = `700 74px ${FONT}`
    c.fillText('0.7 seconds', 44, 142)
    c.fillStyle = '#6e6e73'
    c.font = `400 27px ${FONT}`
    c.fillText('The page is ready.', 48, 188)
    c.fillStyle = '#d6d6dc'
    c.fillRect(48, 226, 544, 22)
    c.fillStyle = '#0071e3'
    c.fillRect(48, 226, 109, 22)
    c.fillStyle = '#e6e6ea'
    for (let i = 0; i < 3; i++) c.fillRect(48 + i * 186, 276, 172, 70)
  })

const notes = (seed: number, sketch: boolean) =>
  picture(300, 420, (c) => {
    const random = seededRandom(seed)
    c.fillStyle = '#fdfcf7'
    c.fillRect(0, 0, 300, 420)
    c.strokeStyle = '#cfdcec'
    for (let y = 56; y < 420; y += 27) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(300, y)
      c.stroke()
    }
    c.strokeStyle = '#26324a'
    c.lineWidth = 3.4
    c.lineCap = 'round'
    for (let y = 52; y < (sketch ? 230 : 360); y += 27) {
      const end = 120 + random() * 150
      for (let x = 26; x < end;) {
        const word = 14 + random() * 34
        c.beginPath()
        c.moveTo(x, y)
        for (let k = 0; k <= word; k += 5) c.lineTo(x + k, y - 4 - random() * 9)
        c.stroke()
        x += word + 11
      }
    }
    if (!sketch) return
    c.strokeStyle = '#0071e3'
    c.lineWidth = 5
    c.strokeRect(44, 262, 86, 62)
    c.strokeRect(178, 262, 86, 62)
    c.beginPath()
    c.moveTo(132, 293)
    c.lineTo(174, 293)
    c.stroke()
  })

const phoneApp = (blue: boolean) =>
  picture(120, 250, (c) => {
    c.fillStyle = blue ? '#0b63c4' : '#ffffff'
    c.fillRect(0, 0, 120, 250)
    c.fillStyle = blue ? '#ffffff' : '#1d1d1f'
    c.font = `700 25px ${FONT}`
    c.fillText(blue ? 'Horus' : 'Hello', 13, 54)
    for (let k = 0; k < 4; k++) {
      if (blue) {
        c.globalAlpha = 0.9
        c.fillRect(14, 84 + k * 36, 92 - k * 13, 22)
        continue
      }
      c.fillStyle = ['#0071e3', '#34c759', '#ff9f0a', '#d1d1d6'][k]
      c.fillRect(14, 78 + k * 40, 28, 28)
      c.fillStyle = '#d1d1d6'
      c.fillRect(52, 87 + k * 40, 52, 9)
    }
  })

/** Turns around the vertical axis. */
function turn(angle: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return (x: number, z: number) => [x * cos + z * sin, -x * sin + z * cos]
}

/**
 * A desk drawn as a cloud of colored points, with its light already worked in. A higher `coarse`
 * leaves more room between the points, for smaller screens.
 */
export function buildDesk(coarse: number) {
  const random = seededRandom(31)
  const positions: number[] = []
  const colors: number[] = []
  /** For each point its size and the part it belongs to. */
  const marks: number[] = []

  function put(at: Vec, normal: Vec, color: Vec, part = 0, size = 1, glow = 0) {
    positions.push(...at)
    marks.push(size, part)
    if (glow) {
      for (const channel of color) colors.push(Math.min(1, channel * glow))
      return
    }
    const sun = Math.max(0, normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2])
    const [x, y, z] = [LAMP[0] - at[0], LAMP[1] - at[1], LAMP[2] - at[2]]
    const square = x * x + y * y + z * z
    const facing = (normal[0] * x + normal[1] * y + normal[2] * z) / Math.sqrt(square)
    const lamp = at[1] > LAMP[1] ? 0 : (Math.max(0, facing) * 0.13) / (square + 0.05)
    const sky = 0.34 + 0.12 * normal[1]
    const grain = 0.965 + random() * 0.07
    colors.push(
      Math.min(1, color[0] * (sky + sun * 0.62 + lamp * 1.05) * grain),
      Math.min(1, color[1] * (sky * 1.02 + sun * 0.6 + lamp * 0.84) * grain),
      Math.min(1, color[2] * (sky * 1.12 + sun * 0.58 + lamp * 0.56) * grain),
    )
  }

  type Paint = Vec | ((across: number, down: number, x: number, z: number) => Vec)

  /** A flat surface: one corner, its two edges and the way it faces. */
  function sheet(
    corner: Vec,
    u: Vec,
    v: Vec,
    normal: Vec,
    step: number,
    color: Paint,
    part = 0,
    glow = 0,
  ) {
    const columns = Math.max(1, Math.round(Math.hypot(...u) / step))
    const rows = Math.max(1, Math.round(Math.hypot(...v) / step))
    const loose = glow ? 0.16 : 0.5
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        const a = (i + 0.5 + (random() - 0.5) * loose) / columns
        const b = (j + 0.5 + (random() - 0.5) * loose) / rows
        const x = corner[0] + u[0] * a + v[0] * b
        const z = corner[2] + u[2] * a + v[2] * b
        put(
          [x, corner[1] + u[1] * a + v[1] * b, z],
          normal,
          typeof color === 'function' ? color(a, b, x, z) : color,
          part,
          step / 0.005,
          glow,
        )
      }
    }
  }

  function box(
    [x, y, z]: Vec,
    [width, height, depth]: Vec,
    angle: number,
    step: number,
    color: Vec,
    part = 0,
  ) {
    const rotate = turn(angle)
    const along = (dx: number, dy: number, dz: number): Vec => {
      const [a, b] = rotate(dx, dz)
      return [a, dy, b]
    }
    const at = (dx: number, dy: number, dz: number): Vec => {
      const [a, b] = rotate(dx, dz)
      return [x + a, y + dy, z + b]
    }
    const [w, d] = [width / 2, depth / 2]
    const up: Vec = [0, height, 0]
    sheet(at(-w, height, -d), along(width, 0, 0), along(0, 0, depth), [0, 1, 0], step, color, part)
    sheet(at(-w, 0, d), along(width, 0, 0), up, along(0, 0, 1), step, color, part)
    sheet(at(-w, 0, -d), along(width, 0, 0), up, along(0, 0, -1), step, color, part)
    sheet(at(-w, 0, -d), along(0, 0, depth), up, along(-1, 0, 0), step, color, part)
    sheet(at(w, 0, -d), along(0, 0, depth), up, along(1, 0, 0), step, color, part)
  }

  function tube(
    from: Vec,
    to: Vec,
    [start, end]: [number, number],
    step: number,
    color: Vec | ((along: number, around: number) => Vec),
    part = 0,
  ) {
    const axis = to.map((value, i) => value - from[i]) as Vec
    const length = Math.hypot(...axis)
    const [x, y, z] = axis.map((value) => value / length)
    const side: Vec = Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const cross: Vec = [
      y * side[2] - z * side[1],
      z * side[0] - x * side[2],
      x * side[1] - y * side[0],
    ]
    const e = cross.map((value) => value / Math.hypot(...cross))
    const f = [y * e[2] - z * e[1], z * e[0] - x * e[2], x * e[1] - y * e[0]]
    const rings = Math.max(2, Math.round(length / step))
    for (let i = 0; i < rings; i++) {
      const along = (i + random()) / rings
      const radius = mix(start, end, along)
      const points = Math.max(5, Math.round((6.283 * radius) / step))
      for (let j = 0; j < points; j++) {
        const around = ((j + random() * 0.6) / points) * 6.283
        const normal = [0, 1, 2].map((k) => e[k] * Math.cos(around) + f[k] * Math.sin(around))
        put(
          [0, 1, 2].map((k) => from[k] + axis[k] * along + normal[k] * radius) as Vec,
          normal as Vec,
          typeof color === 'function' ? color(along, around) : color,
          part,
          step / 0.005,
        )
      }
    }
  }

  function disc([x, y, z]: Vec, radius: number, step: number, color: Vec, rim = color) {
    const points = Math.round((Math.PI * radius * radius) / (step * step))
    for (let i = 0; i < points; i++) {
      const out = Math.sqrt((i + 0.5) / points)
      const angle = i * 2.39996
      put(
        [x + out * radius * Math.cos(angle), y, z + out * radius * Math.sin(angle)],
        [0, 1, 0],
        out > 0.9 ? rim : color,
        0,
        step / 0.005,
      )
    }
  }

  // ── The table ─────────────────────────────────────────────────────────────

  const wood = (_a: number, _b: number, x: number, z: number): Vec => {
    const grain =
      Math.sin(z * 95 + Math.sin(x * 3.1 + z * 9) * 2.6) * 0.5 + Math.sin(z * 260 + x * 5) * 0.25
    let light = 0.86 + grain * 0.09
    for (const [cx, cz, rx, rz, dark] of SHADOWS) {
      const distance = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2
      light *= 1 - dark * Math.exp(-(distance ** 1.4) * 0.8)
    }
    return [0.86 * light, 0.62 * light, 0.42 * light]
  }
  const edge = (across: number): Vec => {
    const light = 0.8 + 0.1 * Math.sin(across * 60)
    return [0.8 * light, 0.56 * light, 0.37 * light]
  }
  const thick: Vec = [0, 0.034, 0]
  const wide: Vec = [1.64, 0, 0]
  const deep: Vec = [0, 0, 0.78]
  sheet([-0.82, 0, -0.39], wide, deep, [0, 1, 0], 0.0052 * coarse, wood)
  sheet([-0.82, -0.034, 0.39], wide, thick, [0, 0, 1], 0.005 * coarse, edge)
  sheet([-0.82, -0.034, -0.39], wide, thick, [0, 0, -1], 0.006 * coarse, edge)
  sheet([-0.82, -0.034, -0.39], deep, thick, [-1, 0, 0], 0.005 * coarse, edge)
  sheet([0.82, -0.034, -0.39], deep, thick, [1, 0, 0], 0.005 * coarse, edge)
  sheet([-0.82, -0.034, -0.39], wide, deep, [0, -1, 0], 0.012 * coarse, [0.4, 0.29, 0.2])
  for (const x of [-0.72, 0.72]) {
    for (const z of [-0.31, 0.31]) {
      tube(
        [x, -0.034, z],
        [x * 1.05, -0.72, z * 1.08],
        [0.019, 0.013],
        0.008 * coarse,
        [0.23, 0.23, 0.25],
      )
    }
  }
  // The floor falls apart at its edge.
  for (let i = 0; i < 15000 / coarse; i++) {
    const radius = random() ** 0.72 * 1.25
    const angle = random() * 6.283
    if (random() < (radius / 1.25) ** 2.4) continue
    const x = radius * Math.cos(angle)
    const z = radius * Math.sin(angle) * 0.72
    const shade = 1 - 0.55 * Math.exp(-((x / 0.8) ** 4 + (z / 0.42) ** 4))
    const light = (0.62 + 0.05 * Math.sin(x * 40)) * shade
    put([x, -0.72 + random() * 0.004, z], [0, 1, 0], [light, light * 0.98, light * 0.95], 0, 2.1)
  }

  // ── The screen ────────────────────────────────────────────────────────────

  const [w, h, bottom, back] = [0.66, 0.384, 0.12, -0.17]
  const [left, frame] = [-w / 2 - 0.011, w + 0.022]
  const bezel: Vec = [0.11, 0.11, 0.12]
  const shell: Vec = [0.74, 0.75, 0.78]
  sheet(
    [-w / 2, bottom + h, back],
    [w, 0, 0],
    [0, -h, 0],
    [0, 0, 1],
    0.0026 * coarse,
    webPage(),
    SCREEN,
    0.96,
  )
  for (const y of [bottom + h, bottom - 0.011]) {
    sheet(
      [left, y, back + 0.001],
      [frame, 0, 0],
      [0, 0.011, 0],
      [0, 0, 1],
      0.004 * coarse,
      bezel,
      SCREEN,
    )
  }
  for (const x of [left, w / 2]) {
    sheet(
      [x, bottom, back + 0.001],
      [0.011, 0, 0],
      [0, h, 0],
      [0, 0, 1],
      0.004 * coarse,
      bezel,
      SCREEN,
    )
  }
  const tall: Vec = [0, h + 0.022, 0]
  sheet(
    [left, bottom - 0.011, back - 0.022],
    [frame, 0, 0],
    tall,
    [0, 0, -1],
    0.0056 * coarse,
    shell,
    SCREEN,
  )
  for (const side of [-1, 1]) {
    sheet(
      [side * (w / 2 + 0.011), bottom - 0.011, back - 0.022],
      [0, 0, 0.023],
      tall,
      [side, 0, 0],
      0.005 * coarse,
      shell,
      SCREEN,
    )
  }
  sheet(
    [left, bottom + h + 0.011, back - 0.022],
    [frame, 0, 0],
    [0, 0, 0.023],
    [0, 1, 0],
    0.005 * coarse,
    shell,
    SCREEN,
  )
  box([0, 0.006, -0.215], [0.13, 0.2, 0.014], 0, 0.005 * coarse, shell, SCREEN)
  box([0, 0, -0.2], [0.24, 0.008, 0.17], 0, 0.005 * coarse, shell, SCREEN)

  // ── Keyboard and mouse ────────────────────────────────────────────────────

  box([0, 0, 0.13], [0.43, 0.012, 0.135], 0, 0.0045 * coarse, [0.8, 0.81, 0.83])
  for (const [row, keys] of [14, 14, 13, 12, 8].entries()) {
    let x = -0.205
    for (let key = 0; key < keys; key++) {
      const last = row === 4
      const width = !last ? 0.41 / keys : key === 3 ? 0.41 - 7 * 0.0265 - 0.02 : 0.0265
      box(
        [x + width / 2, 0.012, 0.078 + row * 0.026],
        [width - 0.005, 0.005, 0.021],
        0,
        0.0034 * coarse,
        [0.97, 0.97, 0.98],
      )
      x += width
    }
  }
  for (let i = 0; i < 1900 / coarse; i++) {
    const up = Math.acos(random())
    const angle = random() * 6.283
    const normal: Vec = [
      Math.sin(up) * Math.cos(angle),
      Math.cos(up),
      Math.sin(up) * Math.sin(angle),
    ]
    put(
      [0.3 + normal[0] * 0.03, normal[1] * 0.028, 0.14 + normal[2] * 0.052],
      normal,
      [0.95, 0.95, 0.96],
    )
  }

  // ── The notebook and pen ──────────────────────────────────────────────────

  const lying = -0.24
  const rotate = turn(lying)
  const [bookX, bookZ] = [0.5, 0.125]
  for (const [i, page] of [notes(2, false), notes(3, true)].entries()) {
    const corner = rotate(i ? 0.004 : -0.154, -0.108)
    const u = rotate(0.15, 0)
    const v = rotate(0, 0.216)
    const columns = Math.round(0.15 / (0.0036 * coarse))
    const rows = Math.round(0.216 / (0.0036 * coarse))
    for (let a = 0; a < columns; a++) {
      for (let b = 0; b < rows; b++) {
        const s = (a + random()) / columns
        const t = (b + random()) / rows
        const fromSpine = i ? s : 1 - s
        const curve = Math.sin(Math.min(1, fromSpine * 1.5 + 0.12) * Math.PI)
        put(
          [
            bookX + corner[0] + u[0] * s + v[0] * t,
            0.008 + 0.013 * curve * (1 - fromSpine * 0.4),
            bookZ + corner[1] + u[1] * s + v[1] * t,
          ],
          [i ? -0.12 : 0.12, 0.98, 0],
          page(s, t),
          NOTEBOOK,
          0.75,
        )
      }
    }
  }
  box(
    [bookX, 0, bookZ],
    [0.316, 0.006, 0.224],
    lying,
    0.0045 * coarse,
    [0.16, 0.18, 0.24],
    NOTEBOOK,
  )
  const [penX, penZ] = rotate(0.06, 0.02)
  const [tipX, tipZ] = rotate(0.14, 0.13)
  tube(
    [bookX + penX, 0.031, bookZ + penZ],
    [bookX + tipX, 0.026, bookZ + tipZ],
    [0.0052, 0.0052],
    0.0034,
    (along) => (along > 0.92 || along < 0.08 ? [0.85, 0.85, 0.88] : [0.09, 0.34, 0.75]),
    NOTEBOOK,
  )

  // ── Two phones on a wooden rail ───────────────────────────────────────────

  for (const [i, x] of [-0.5, -0.385].entries()) {
    const app = phoneApp(i === 1)
    const lean = 0.3
    const width = 0.077
    const up: Vec = [0, Math.cos(lean) * 0.158, -Math.sin(lean) * 0.158]
    const normal: Vec = [0, Math.sin(lean), Math.cos(lean)]
    const corner: Vec = [x - width / 2, 0.012, 0.115]
    const thin: Vec = [0, normal[1] * 0.009, normal[2] * 0.009]
    const behind: Vec = [corner[0], corner[1] - thin[1], corner[2] - thin[2]]
    sheet(
      [corner[0], corner[1] + up[1], corner[2] + up[2]],
      [width, 0, 0],
      [0, -up[1], -up[2]],
      normal,
      0.0021 * coarse,
      (a, b) => (a < 0.045 || a > 0.955 || b < 0.022 || b > 0.978 ? [0.05, 0.05, 0.06] : app(a, b)),
      PHONES,
      0.95,
    )
    sheet(
      behind,
      [width, 0, 0],
      up,
      [0, -normal[1], -normal[2]],
      0.0045 * coarse,
      i ? [0.2, 0.22, 0.27] : [0.82, 0.82, 0.85],
      PHONES,
    )
    for (const side of [0, 1]) {
      sheet(
        [behind[0] + width * side, behind[1], behind[2]],
        thin,
        up,
        [side ? 1 : -1, 0, 0],
        0.0035 * coarse,
        [0.55, 0.56, 0.6],
        PHONES,
      )
    }
  }
  box([-0.44, 0, 0.1], [0.27, 0.02, 0.055], 0, 0.0045 * coarse, [0.5, 0.33, 0.2], PHONES)

  // ── Mug, lamp and plant ───────────────────────────────────────────────────

  const china: Vec = [0.93, 0.93, 0.92]
  tube([0.31, 0.002, -0.12], [0.31, 0.096, -0.12], [0.037, 0.041], 0.0042 * coarse, china)
  tube([0.31, 0.006, -0.12], [0.31, 0.096, -0.12], [0.034, 0.038], 0.006 * coarse, [0.6, 0.6, 0.6])
  disc([0.31, 0.08, -0.12], 0.036, 0.0045 * coarse, [0.2, 0.11, 0.06], [0.45, 0.28, 0.16])
  const handle = (i: number): Vec => {
    const angle = -1.35 + (i / 9) * 2.7
    return [0.347 + 0.027 * Math.cos(angle), 0.05 + 0.029 * Math.sin(angle), -0.12]
  }
  for (let i = 0; i < 9; i++) {
    tube(handle(i), handle(i + 1), [0.0055, 0.0055], 0.004 * coarse, china)
  }

  const metal: Vec = [0.13, 0.13, 0.14]
  tube([-0.62, 0, -0.22], [-0.62, 0.016, -0.22], [0.085, 0.083], 0.005 * coarse, metal)
  disc([-0.62, 0.017, -0.22], 0.083, 0.005 * coarse, [0.2, 0.2, 0.21])
  tube([-0.62, 0.016, -0.22], [-0.7, 0.3, -0.24], [0.008, 0.008], 0.0045 * coarse, metal)
  tube([-0.7, 0.3, -0.24], [-0.43, 0.47, -0.09], [0.008, 0.008], 0.0045 * coarse, metal)
  tube([-0.44, 0.5, -0.095], [-0.4, 0.4, -0.045], [0.03, 0.082], 0.005 * coarse, metal)
  for (let i = 0; i < 900; i++) {
    const out = 0.07 * Math.sqrt(random())
    const angle = random() * 6.283
    const across = out * Math.cos(angle)
    put(
      [-0.402 + across, 0.408 + across * 0.3, -0.05 + out * Math.sin(angle)],
      [0, -1, 0],
      [1, 0.9, 0.7],
      0,
      1.3,
      1,
    )
  }

  tube(
    [0.64, 0, -0.2],
    [0.64, 0.105, -0.2],
    [0.05, 0.066],
    0.0048 * coarse,
    (_along, around): Vec => [0.8 + 0.03 * Math.sin(around * 9), 0.79, 0.76],
  )
  disc([0.64, 0.096, -0.2], 0.062, 0.006 * coarse, [0.24, 0.17, 0.12])
  for (let leaf = 0; leaf < 26; leaf++) {
    const angle = leaf * 2.4 + random() * 0.5
    const reach = 0.07 + random() * 0.11
    const height = 0.13 + random() * 0.2
    const broad = 0.016 + random() * 0.012
    const green = 0.42 + random() * 0.3
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    for (let i = 0; i < Math.round(330 / coarse); i++) {
      const t = random()
      const s = (random() - 0.5) * 2
      const side = s * (broad * Math.sin(Math.PI * t ** 0.75) + 0.0015)
      const out = reach * t * t + 0.012
      const light = green * (Math.abs(s) < 0.1 ? 1.25 : 1)
      put(
        [
          0.64 + cos * out - sin * side,
          0.1 + height * Math.sin(t * 1.9) - Math.abs(s) * 0.004,
          -0.2 + sin * out + cos * side,
        ],
        [cos * 0.35, 0.8, sin * 0.35 + s * 0.2],
        [light * 0.5, light * 0.95, light * 0.42],
        0,
        0.95,
      )
    }
  }

  // Loose points around the edges of the table
  for (let i = 0; i < 900 / coarse; i++) {
    const side = random() * 4
    const s = random() * 2 - 1
    const x = side < 2 ? s * 0.84 : (side < 3 ? -1 : 1) * (0.82 + random() * random() * 0.1)
    const z = side < 2 ? (side < 1 ? -1 : 1) * (0.39 + random() * random() * 0.09) : s * 0.4
    put([x, -0.02 - random() * 0.05 + random() * 0.03, z], [0, 1, 0], [0.8, 0.6, 0.42], 0, 0.7)
  }

  return { positions, colors, marks }
}
