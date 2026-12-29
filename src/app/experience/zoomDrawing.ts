import {
  clamp,
  ease,
  mix,
  parkMiller,
  smoothstep,
  type CanvasSize,
} from '@/components/examples/demoKit'

/**
 * The drawing behind "Zoom from a pixel to the team". One number, 0 to 9, decides everything:
 * 0 to 5 zoom out of a sketch of the contact page into a service map, 5 to 9 are a separate
 * illustration of apps, people and markets.
 */
const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif'
const BLUE = '#0071e3'

// Drawing units per page pixel at each of the first six stops, and where each one looks.
const SCALES = [86, 13.4, 1.55, 0.36, 0.19, 0.027]
const CENTERS = [
  [743.5, 640.5],
  [743.5, 640.5],
  [720, 640],
  [720, 455],
  [720, 450],
  [720, 450],
]
const BUTTON = { x: 720 - 85, y: 640 - 22, width: 170, height: 44, label: 'Send Message' }

const SERVICES = Array.from({ length: 9 }, (_, index) => {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / 9
  return [Math.cos(angle) * 118, Math.sin(angle) * 74]
})
/** The one service I built, out of the nine I designed. */
const BUILT = 2

const PEOPLE = Array.from({ length: 22 }, (_, index) => {
  const ring = index < 5 ? 0 : index < 12 ? 1 : 2
  const angle =
    ((index - [0, 5, 12][ring]) / [5, 7, 10][ring]) * Math.PI * 2 + ring * 0.4 - Math.PI / 2
  return [Math.cos(angle) * [24, 56, 92][ring] * 1.25, Math.sin(angle) * [18, 44, 74][ring]]
})
const TEAM = 5
const ME = 2

const randomDelay = parkMiller(7)
/** 1,005 dots in 15 groups, one group per market. */
const USERS = Array.from({ length: 1005 }, (_, index) => {
  const market = index % 15
  const place = Math.floor(index / 15)
  const radius = Math.sqrt(place + 0.5) * 2.05
  const angle = place * 2.39996
  return [
    -116 + (market % 5) * 58 + Math.cos(angle) * radius,
    -58 + Math.floor(market / 5) * 58 + Math.sin(angle) * radius,
    randomDelay(),
  ]
})

/** Reads the button back pixel by pixel, after really drawing it at its normal size. */
function readButton() {
  const canvas = document.createElement('canvas')
  canvas.width = BUTTON.width
  canvas.height = BUTTON.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return () => null
  context.fillStyle = BLUE
  context.fillRect(0, 0, BUTTON.width, BUTTON.height)
  context.fillStyle = '#fff'
  context.font = `500 17px ${FONT}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(BUTTON.label, BUTTON.width / 2, BUTTON.height / 2 + 0.5)
  const { data } = context.getImageData(0, 0, BUTTON.width, BUTTON.height)
  return (pageX: number, pageY: number) => {
    const x = Math.floor(pageX - BUTTON.x)
    const y = Math.floor(pageY - BUTTON.y)
    if (x < 0 || y < 0 || x >= BUTTON.width || y >= BUTTON.height) return null
    const at = (y * BUTTON.width + x) * 4
    return [data[at], data[at + 1], data[at + 2]]
  }
}

export function createZoomDrawing() {
  const pixelAt = readButton()

  return (
    canvas: HTMLCanvasElement,
    g: CanvasRenderingContext2D,
    size: CanvasSize,
    zoom: number,
  ) => {
    const css = getComputedStyle(canvas)
    const color = (name: string) => css.getPropertyValue(`--ex-${name}`).trim()
    const ink = color('ink')
    const sub = color('sub')
    const line = color('line')
    const raise = color('raise')
    const background = color('bg')
    const accent = color('link')
    const box = (x: number, y: number, width: number, height: number, radius: number) => {
      g.beginPath()
      g.roundRect(x, y, width, height, radius)
    }
    const type = (weight: number, pixels: number, align: CanvasTextAlign) => {
      g.font = `${weight} ${pixels}px ${FONT}`
      g.textAlign = align
      g.textBaseline = 'middle'
    }

    // Everything is composed on 300 x 200 units around the middle.
    const unit = Math.min(size.height / 200, size.width / 300)
    g.translate(size.width / 2, size.height / 2)
    g.scale(unit, unit)

    if (zoom < 6) drawPage()
    drawApps()
    drawPeople()

    function drawPage() {
      const from = Math.min(4, Math.floor(zoom))
      const to = from + 1
      const progress = Math.min(1, zoom - from)
      const scale =
        zoom >= 5
          ? SCALES[5] * (1 - (zoom - 5) * 0.55)
          : Math.exp(mix(Math.log(SCALES[from]), Math.log(SCALES[to]), progress))
      // Moving the center with the visible area keeps the target still while it shrinks.
      const pan =
        progress === 0
          ? 0
          : clamp((1 / SCALES[from] - 1 / scale) / (1 / SCALES[from] - 1 / SCALES[to]))
      const centerX = mix(CENTERS[from][0], CENTERS[to][0], pan)
      const centerY = mix(CENTERS[from][1], CENTERS[to][1], pan)
      const X = (x: number) => (x - centerX) * scale
      const Y = (y: number) => (y - centerY) * scale

      g.save()
      g.globalAlpha = 1 - smoothstep(5.3, 5.85, zoom)

      const map = smoothstep(4.25, 4.95, zoom)
      if (map > 0) {
        const shrink = scale / SCALES[5]
        g.save()
        g.globalAlpha *= map
        SERVICES.forEach(([x, y], index) => {
          const grown = clamp(map * 2.2 - index * 0.12)
          g.strokeStyle = index === BUILT ? accent : line
          g.lineWidth = index === BUILT ? 1.6 : 1
          g.beginPath()
          g.moveTo(x * 0.24 * shrink, y * 0.3 * shrink)
          g.lineTo(mix(x * 0.24, x, grown) * shrink, mix(y * 0.3, y, grown) * shrink)
          g.stroke()
        })
        SERVICES.forEach(([x, y], index) => {
          g.fillStyle = index === BUILT ? BLUE : raise
          box((x - 15) * shrink, (y - 11) * shrink, 30 * shrink, 22 * shrink, 6 * shrink)
          g.fill()
          g.fillStyle = index === BUILT ? '#fff' : sub
          for (let row = 0; row < 3; row++) {
            box(
              (x - 9) * shrink,
              (y - 5 + row * 4.2) * shrink,
              (row === 2 ? 10 : 18) * shrink,
              1.7 * shrink,
              0.8 * shrink,
            )
            g.fill()
          }
        })
        g.restore()
      }

      if (zoom > 2.4) {
        g.save()
        g.globalAlpha *= smoothstep(2.4, 3.2, zoom)
        g.fillStyle = background
        g.strokeStyle = line
        g.lineWidth = 1
        box(X(0), Y(0), 1440 * scale, 900 * scale, 22 * scale)
        g.fill()
        g.stroke()
        g.fillStyle = line
        g.fillRect(X(0), Y(56), 1440 * scale, Math.max(0.4, 2 * scale))
        for (let link = 0; link < 4; link++) {
          g.fillStyle = link === 3 ? ink : sub
          box(X(545 + link * 96), Y(24), 62 * scale, 9 * scale, 4 * scale)
          g.fill()
        }
        g.fillStyle = ink
        type(700, 56 * scale, 'center')
        g.fillText('Get in Touch', X(720), Y(142))
        g.restore()
      }

      if (zoom > 1.5) {
        g.save()
        g.globalAlpha *= smoothstep(1.5, 2.5, zoom)
        g.fillStyle = color('panel')
        box(X(470), Y(215), 500 * scale, 480 * scale, 26 * scale)
        g.fill()
        let y = 252
        for (const [name, height] of [
          ['Name', 48],
          ['Email', 48],
          ['Message', 118],
        ] as const) {
          g.fillStyle = sub
          type(500, 15 * scale, 'left')
          g.textBaseline = 'alphabetic'
          g.fillText(name, X(500), Y(y))
          g.fillStyle = background
          g.strokeStyle = line
          g.lineWidth = Math.max(0.4, 1.5 * scale)
          box(X(500), Y(y + 10), 440 * scale, height * scale, 12 * scale)
          g.fill()
          g.stroke()
          y += height + 46
        }
        g.restore()
      }

      g.save()
      g.fillStyle = BLUE
      box(X(BUTTON.x), Y(BUTTON.y), BUTTON.width * scale, BUTTON.height * scale, 22 * scale)
      g.fill()
      g.clip()
      g.fillStyle = '#fff'
      type(500, 17 * scale, 'center')
      g.fillText(BUTTON.label, X(720), Y(640.5))
      g.restore()

      if (zoom < 1.9) drawPixels(scale, X, Y, Math.floor(centerX), Math.floor(centerY))
      g.restore()
    }

    function drawPixels(
      scale: number,
      X: (x: number) => number,
      Y: (y: number) => number,
      middleX: number,
      middleY: number,
    ) {
      const visible = 1 - smoothstep(1.25, 1.9, zoom)
      const lights = 1 - smoothstep(0.3, 0.95, zoom)
      const columns = Math.ceil(170 / scale) + 1
      const rows = Math.ceil(110 / scale) + 1
      const gap = Math.min(scale * 0.07, 1)
      for (let row = -rows; row <= rows; row++) {
        for (let column = -columns; column <= columns; column++) {
          const pixel = pixelAt(middleX + column, middleY + row)
          if (!pixel) continue
          const x = X(middleX + column)
          const y = Y(middleY + row)
          g.globalAlpha = visible * (1 - lights)
          g.fillStyle = `rgb(${pixel})`
          g.fillRect(x + gap / 2, y + gap / 2, scale - gap, scale - gap)
          if (lights <= 0) continue
          g.globalAlpha = visible
          g.fillStyle = '#050506'
          g.fillRect(x, y, scale, scale)
          g.globalAlpha = visible * lights
          const subpixels = ['255 59 48', '48 209 88', '10 110 255']
          subpixels.forEach((light, index) => {
            const brightness = 0.06 + 0.94 * (pixel[index] / 255) ** 1.4
            g.fillStyle = `rgb(${light} / ${brightness})`
            box(
              x + scale * (0.07 + index * 0.3),
              y + scale * 0.08,
              scale * 0.24,
              scale * 0.84,
              scale * 0.07,
            )
            g.fill()
          })
        }
      }
    }

    function drawApps() {
      const visible =
        smoothstep(5.45, 6, zoom) *
        (1 - 0.82 * smoothstep(6.3, 7, zoom)) *
        (1 - smoothstep(7.4, 7.9, zoom))
      if (visible <= 0) return
      const scale = 1.35 - 0.35 * smoothstep(5.4, 6, zoom) - 0.1 * smoothstep(6.2, 7, zoom)
      g.save()
      g.scale(scale, scale)
      for (let app = 0; app < 12; app++) {
        const column = app % 4
        const row = Math.floor(app / 4)
        const x = -99 + column * 66
        const y = -58 + row * 58
        const distance = (Math.abs(column - 1.5) + Math.abs(row - 1)) * 0.22
        g.globalAlpha = visible * clamp((zoom - 5.45) * 3.2 - distance)
        if (app >= 10) drawPhone(x, y)
        else drawBrowser(x, y, app)
      }
      g.restore()
    }

    function drawPhone(x: number, y: number) {
      g.fillStyle = raise
      box(x - 12, y - 24, 24, 48, 5)
      g.fill()
      g.fillStyle = sub
      box(x - 7, y - 16, 14, 9, 2)
      g.fill()
      g.fillStyle = line
      for (let row = 0; row < 3; row++) {
        box(x - 7, y - 3 + row * 7, 14, 4, 1.5)
        g.fill()
      }
    }

    function drawBrowser(x: number, y: number, app: number) {
      g.fillStyle = raise
      box(x - 28, y - 22, 56, 44, 4)
      g.fill()
      g.fillStyle = line
      g.fillRect(x - 28, y - 14, 56, 0.8)
      for (let dot = 0; dot < 3; dot++) {
        g.beginPath()
        g.arc(x - 24 + dot * 4, y - 18, 1.1, 0, Math.PI * 2)
        g.fill()
      }
      const random = parkMiller(app + 3)
      random()
      g.fillStyle = sub
      if (app % 3 === 0) {
        g.beginPath()
        for (let point = 0; point <= 6; point++)
          g.lineTo(x - 21 + point * 7, y + 12 - random() * 17)
        g.strokeStyle = sub
        g.lineWidth = 1.4
        g.stroke()
      } else if (app % 3 === 1) {
        for (let bar = 0; bar < 5; bar++) {
          const height = 5 + random() * 17
          g.fillRect(x - 19 + bar * 8.4, y + 15 - height, 5, height)
        }
      } else {
        for (let row = 0; row < 4; row++) {
          box(x - 21, y - 8 + row * 6.6, 14 + random() * 26, 2.6, 1.2)
          g.fill()
        }
      }
    }

    function drawPeople() {
      const team = smoothstep(6.35, 7, zoom)
      if (team <= 0) return
      const everyone = smoothstep(7.2, 8, zoom)
      const far = smoothstep(8.15, 9, zoom)
      const together = 1 - far * 0.97
      PEOPLE.forEach(([x, y], index) => {
        const first = index < TEAM
        const visible = first ? team : clamp(everyone * 2 - (index - TEAM) * 0.055)
        if (visible <= 0) return
        const startX = first ? -92 + index * 46 : x * 1.5
        const startY = first ? (index % 2 ? 6 : -6) : y * 1.5
        const centerX = mix(startX, x, everyone) * together
        const centerY = mix(startY, y, everyone) * together
        const radius = mix(first ? 17 : 9, first ? 8.5 : 7, everyone) * (1 - far * 0.7)
        g.globalAlpha = visible * (1 - smoothstep(0.55, 1, far))
        g.fillStyle = index === ME ? BLUE : first ? ink : sub
        g.beginPath()
        g.arc(centerX, centerY, radius, 0, Math.PI * 2)
        g.fill()
        if (index !== ME || everyone >= 0.6) return
        g.globalAlpha *= 1 - everyone / 0.6
        g.fillStyle = '#fff'
        type(600, 11, 'center')
        g.fillText('Me', centerX, centerY + 0.5)
      })
      if (far <= 0) return
      g.fillStyle = ink
      for (const [x, y, delay] of USERS) {
        const visible = clamp(far * 1.7 - delay * 0.7)
        if (visible <= 0) continue
        const spread = ease.out(visible)
        g.globalAlpha = visible * 0.95
        g.beginPath()
        g.arc(x * spread, y * spread, 0.82, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}
