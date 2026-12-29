import {
  clamp,
  ease,
  fitCanvas,
  isDarkTheme,
  mix,
  prefersReducedMotion,
  seededRandom,
  type CanvasSize,
} from '@/components/examples/demoKit'
import { AMBIENT_SECONDS, createBreeze, createLoop } from '@/components/panelKit'

type Stamp = () => void

/** The paper notice behind "Take an email tab": strips of paper that sway, stretch and tear. */
export type Notice = {
  /** Takes hold of the tab at this place. False if there is none. */
  grab: (x: number, y: number) => boolean
  drag: (x: number, y: number) => void
  /** Only a fresh, deliberate tear returns a stamp for a successful copy. */
  release: (undo: boolean) => Stamp | undefined
  /** Starts an automatic pull and returns a stamp for that tab. */
  pull: () => Stamp | undefined
  reset: () => void
  destroy: () => void
}

type Point = { x: number; y: number; lastX: number; lastY: number }
type Tab = {
  index: number
  x: number
  points: Point[]
  /** The torn edge: how far each fibre sticks out. */
  edge: number[]
  phase: number
  art: HTMLCanvasElement
  /** 0 is whole, 1 lets go. */
  torn: number
  side: number
  gone: boolean
  /** Where a torn tab comes to rest, once nobody holds it. */
  resting: boolean
  leaving: boolean
  opacity: number
  stamped: boolean
  stamp: number
}

const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif'
const PAPER = '#f7f5ef'
const INK = '#1d1d1f'
const TOP = 130
const LENGTH = 134
const NODES = 13
const GAP = LENGTH / (NODES - 1)
const REST_Y = 308
/** Kept free on both sides, for the paper's shadow. */
const MARGIN = 20
/** The paper always moves in steps of this many seconds, however fast the screen refreshes. */
const STEP = 1 / 120
const FADE_SECONDS = 0.26

export function createNotice(
  canvas: HTMLCanvasElement,
  email: string,
  /** Called whenever a tab comes off or goes back. */
  onChange: (someAreGone: boolean) => void,
): Notice {
  let tabs: Tab[] = []
  let width = 0
  let left = 0
  let tabWidth = 40
  let held: Tab | null = null
  let grip = 0
  let hand = { x: 0, y: 0 }
  let freshlyTorn = false
  let auto: { x: number; y: number; seconds: number } | null = null
  const breeze = createBreeze()
  let time = 0
  let owed = 0

  const pointsAt = (place: (k: number) => [number, number]) =>
    Array.from({ length: NODES }, (_, k): Point => {
      const [x, y] = place(k)
      return { x, y, lastX: x, lastY: y }
    })
  const hanging = (x: number) => pointsAt((k) => [x, TOP + k * GAP])
  /** Lying flat, so the address reads from left to right. */
  const restingPlace = (k: number) =>
    [width / 2 - 42 + LENGTH / 2 - k * GAP, REST_Y - Math.sin((k / (NODES - 1)) * Math.PI) * 5] as [
      number,
      number,
    ]

  const drawArt = (index: number, density: number) => {
    const art = document.createElement('canvas')
    art.width = tabWidth * density
    art.height = LENGTH * density
    const g = art.getContext('2d')
    if (!g) return art
    const random = seededRandom(31 + index)
    g.scale(density, density)
    g.fillStyle = PAPER
    g.fillRect(0, 0, tabWidth, LENGTH)
    g.globalAlpha = 0.05
    g.strokeStyle = '#6b5a34'
    for (let i = 0; i < 26; i++) {
      const x = random() * tabWidth
      const y = random() * LENGTH
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + random() * 7 - 3, y + random() * 7 - 3)
      g.stroke()
    }
    g.globalAlpha = 1
    g.fillStyle = INK
    g.translate(tabWidth / 2, LENGTH / 2)
    g.rotate(-Math.PI / 2)
    g.font = `500 12px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(email, 0, 0.5, LENGTH - 14)
    return art
  }

  const makeTab = (index: number, density: number): Tab => {
    const random = seededRandom(97 + index * 13)
    const x = left + tabWidth * (index + 0.5)
    return {
      index,
      x,
      points: hanging(x),
      edge: Array.from({ length: 12 }, () => random() * 6 - 1),
      phase: random() * 6,
      art: drawArt(index, density),
      torn: 0,
      side: 0,
      gone: false,
      resting: false,
      leaving: false,
      opacity: 1,
      stamped: false,
      stamp: 0,
    }
  }

  const build = (size: CanvasSize) => {
    const missing = new Set(tabs.filter(({ gone }) => gone).map(({ index }) => index))
    width = size.width
    const room = width - MARGIN * 2
    const count = room < 372 ? 7 : room < 552 ? 9 : 11
    tabWidth = Math.min(40, Math.floor(room / count))
    left = Math.round((width - tabWidth * count) / 2)
    held = auto = null
    tabs = Array.from({ length: count }, (_, index) => {
      const tab = makeTab(index, size.density)
      if (missing.has(index)) Object.assign(tab, { gone: true, opacity: 0 })
      return tab
    })
    // A narrower notice may no longer have the only tab that was torn off.
    onChange(tabs.some(({ gone }) => gone))
  }

  const tear = (tab: Tab) => {
    tab.gone = true
    tab.torn = 1
    freshlyTorn = true
    for (const other of tabs) if (other !== tab && other.gone) other.leaving = true
    onChange(true)
  }

  /** One step of the paper: gravity, air, the hand, then the length and stiffness of the strip. */
  const simulate = (tab: Tab, air: number) => {
    const { points } = tab
    points.forEach((point, k) => {
      const speedX = (point.x - point.lastX) * 0.975
      const speedY = (point.y - point.lastY) * 0.975
      point.lastX = point.x
      point.lastY = point.y
      point.x += speedX + Math.sin(time * 1.3 + tab.phase + k * 0.3) * 0.0011 * k * air
      point.y += speedY + (tab.resting ? 0 : 0.16)
    })
    const keepApart = (reach: number, strength: number) => {
      for (let k = 0; k + reach < NODES; k++) {
        const a = points[k]
        const b = points[k + reach]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const distance = Math.hypot(dx, dy) || 0.01
        const push = ((distance - GAP * reach) / distance) * strength
        a.x += dx * push
        a.y += dy * push
        b.x -= dx * push
        b.y -= dy * push
      }
    }
    for (let i = 0; i < 9; i++) {
      if (!tab.gone) {
        points[0].x = tab.x + tab.torn * tabWidth * 0.18 * tab.side
        points[0].y = TOP + tab.torn * 12
      }
      if (tab === held) {
        const point = points[grip]
        point.x = mix(point.x, hand.x, 0.75)
        point.y = mix(point.y, hand.y, 0.75)
      }
      if (tab.resting) {
        points.forEach((point, k) => {
          const [x, y] = restingPlace(k)
          point.x = mix(point.x, x, 0.022)
          point.y = mix(point.y, y, 0.022)
        })
      }
      keepApart(1, 0.5)
      keepApart(2, 0.42)
    }
  }

  /** Everything where it ends up, at once. */
  const settle = () => {
    for (const tab of tabs) {
      if (tab.leaving) tab.opacity = 0
      if (tab.stamped) tab.stamp = 1
      if (tab === held) continue
      if (!tab.gone) {
        tab.torn = 0
        tab.points = hanging(tab.x)
      } else if (tab.resting) tab.points = pointsAt(restingPlace)
    }
  }

  const loop = createLoop((seconds, passed) => {
    const reduced = prefersReducedMotion()
    time += seconds

    if (auto && held) {
      auto.seconds += reduced ? 1 : passed
      const progress = ease.inOut(clamp(auto.seconds / 0.62))
      hand = { x: auto.x + progress * 26, y: auto.y + progress * 66 }
      if (auto.seconds > 0.78) {
        if (!held.gone) tear(held)
        letGo()
      }
    }
    if (held && !held.gone) {
      const pull = Math.hypot(hand.x - held.x, hand.y - TOP) - grip * GAP
      held.side = hand.x > held.x ? 1 : -1
      held.torn = Math.max(held.torn, clamp((pull - 12) / 46))
      if (held.torn >= 1) tear(held)
    }

    owed += seconds
    // Someone who prefers less motion still sees the tab follow their own hand, and nothing else.
    const moving = reduced ? tabs.filter((tab) => tab === held) : tabs
    const air = reduced ? 0 : clamp(AMBIENT_SECONDS - 1 - breeze.age)
    for (; owed >= STEP; owed -= STEP) {
      for (const tab of moving) if (tab.opacity > 0) simulate(tab, air)
    }
    for (const tab of tabs) {
      if (tab.leaving) tab.opacity = Math.max(0, tab.opacity - passed / FADE_SECONDS)
      if (tab.stamped && tab.gone) tab.stamp = Math.min(1, tab.stamp + passed * 5)
      if (tab !== held && !tab.gone) tab.torn = Math.max(0, tab.torn - passed / FADE_SECONDS)
    }
    if (reduced) settle()
    surface.redraw()
    return held !== null || (!reduced && !breeze.over)
  })
  const wake = () => {
    breeze.begin()
    loop.start()
  }

  // A clipboard write may finish during a different pull or after a resize.
  const stampFor = (tab: Tab) => () => {
    if (tabs[tab.index] !== tab) return
    tab.stamped = true
    wake()
  }

  const letGo = () => {
    if (held?.gone) held.resting = true
    held = auto = null
  }
  const take = (tab: Tab, point: number) => {
    held = tab
    grip = point
    freshlyTorn = false
    tab.resting = false
    wake()
  }

  const surface = fitCanvas(canvas, (g, size) => {
    if (size.width !== width) build(size)
    drawNotice(g)
    for (const tab of tabs) if (tab.gone) drawGapLeftBy(g, tab)
    // The tab in the hand lies on top of the others.
    for (const tab of [...tabs].sort((a, b) => Number(a === held) - Number(b === held))) {
      if (tab.opacity > 0) drawTab(g, tab, size)
    }
  })

  function drawNotice(g: CanvasRenderingContext2D) {
    const paperWidth = tabWidth * tabs.length
    g.save()
    g.shadowColor = 'rgba(0,0,0,.38)'
    g.shadowBlur = 22
    g.shadowOffsetY = 8
    g.fillStyle = PAPER
    g.fillRect(left, 14, paperWidth, TOP - 14)
    g.restore()
    const shade = g.createLinearGradient(0, 14, 0, TOP)
    shade.addColorStop(0, 'rgba(255,255,255,.5)')
    shade.addColorStop(1, 'rgba(120,110,80,.1)')
    g.fillStyle = shade
    g.fillRect(left, 14, paperWidth, TOP - 14)
    if (!isDarkTheme()) {
      g.strokeStyle = 'rgba(0,0,0,.08)'
      g.strokeRect(left + 0.5, 14.5, paperWidth - 1, TOP - 14)
    }

    const large = Math.min(27, paperWidth / 14.4)
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillStyle = INK
    g.font = `700 ${large}px ${FONT}`
    g.fillText('Need someone who', left + 20, 40 + large * 0.45)
    g.fillText('still writes the code?', left + 20, 40 + large * 1.55)
    g.fillStyle = '#5f5f65'
    g.font = `400 ${Math.min(15, paperWidth / 25)}px ${FONT}`
    g.fillText('Horus Yeung, full stack developer, Vancouver', left + 20, 42 + large * 2.75)

    const middle = width / 2
    g.fillStyle = 'rgba(0,0,0,.25)'
    g.beginPath()
    g.ellipse(middle + 3, 22, 8, 5, 0, 0, Math.PI * 2)
    g.fill()
    const pin = g.createRadialGradient(middle - 3, 11, 1, middle, 15, 9)
    pin.addColorStop(0, '#7fc4ff')
    pin.addColorStop(0.5, '#0071e3')
    pin.addColorStop(1, '#003f80')
    g.fillStyle = pin
    g.beginPath()
    g.arc(middle, 15, 8, 0, Math.PI * 2)
    g.fill()
  }

  function drawGapLeftBy(g: CanvasRenderingContext2D, tab: Tab) {
    const from = left + tab.index * tabWidth
    g.fillStyle = PAPER
    g.beginPath()
    g.moveTo(from, TOP - 0.5)
    tab.edge.forEach((fibre, k) =>
      g.lineTo(from + ((k + 0.5) / tab.edge.length) * tabWidth, TOP + 1 + fibre * 0.6),
    )
    g.lineTo(from + tabWidth, TOP - 0.5)
    g.fill()
  }

  function drawTab(g: CanvasRenderingContext2D, tab: Tab, size: CanvasSize) {
    const { points, art } = tab
    const lean = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2
    g.save()
    g.globalAlpha = tab.opacity
    if (tab === held || tab.gone) {
      // One shadow for the whole strip. A shadow per slice would look like pleats.
      g.save()
      g.shadowColor = 'rgba(0,0,0,.34)'
      g.shadowBlur = 14
      g.shadowOffsetY = 7
      g.strokeStyle = PAPER
      g.lineWidth = tabWidth - 2
      g.lineJoin = 'round'
      g.beginPath()
      points.forEach((point) => g.lineTo(point.x, point.y))
      g.stroke()
      g.restore()
    }
    // The strip is drawn in slices, so the paper can bend.
    const slice = art.height / (NODES - 1)
    for (let k = 0; k < NODES - 1; k++) {
      const [a, b] = [points[k], points[k + 1]]
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const tilt = clamp((b.x - a.x) / length, -1, 1)
      g.save()
      g.translate(a.x, a.y)
      g.rotate(lean(a, b))
      g.drawImage(art, 0, k * slice, art.width, slice, -tabWidth / 2, -0.4, tabWidth, length + 0.9)
      g.fillStyle = tilt > 0 ? `rgba(0,0,0,${tilt * 0.22})` : `rgba(255,255,255,${-tilt * 0.3})`
      g.fillRect(-tabWidth / 2, -0.4, tabWidth, length + 0.9)
      g.restore()
    }

    const [head, next] = points
    if (tab.gone) {
      g.save()
      g.translate(head.x, head.y)
      g.rotate(lean(head, next))
      g.fillStyle = PAPER
      g.beginPath()
      g.moveTo(-tabWidth / 2, 1)
      tab.edge.forEach((fibre, k) =>
        g.lineTo(-tabWidth / 2 + ((k + 0.5) / tab.edge.length) * tabWidth, -2 - (5 - fibre) * 0.7),
      )
      g.lineTo(tabWidth / 2, 1)
      g.fill()
      g.restore()
    } else {
      // Fibres stretch across the part that has already let go.
      g.strokeStyle = PAPER
      g.lineWidth = 0.8
      for (let k = 0; k < 9 * tab.torn; k++) {
        const across = tab.side * (tabWidth / 2 - ((k + 0.5) / 9) * tabWidth)
        g.beginPath()
        g.moveTo(tab.x + across, TOP - 1)
        g.lineTo(head.x + across + ((k % 3) - 1) * 1.5, head.y + 1)
        g.stroke()
      }
      if (tab.index > 0) {
        g.strokeStyle = 'rgba(90,80,50,.34)'
        g.lineWidth = 1
        g.setLineDash([3, 3])
        g.beginPath()
        points.forEach((point) => g.lineTo(point.x - tabWidth / 2, point.y))
        g.stroke()
        g.setLineDash([])
      }
    }

    if (tab.gone && tab.stamp > 0) {
      const scale = 1 + (1 - tab.stamp) * 0.7
      g.translate(clamp(head.x + 44, 40, size.width - 40), clamp(head.y, 20, size.height - 18))
      g.rotate(-0.05)
      g.scale(scale, scale)
      g.globalAlpha = tab.stamp * tab.opacity
      g.fillStyle = '#0071e3'
      g.beginPath()
      g.roundRect(-34, -13, 68, 26, 13)
      g.fill()
      g.fillStyle = '#fff'
      g.font = `600 13px ${FONT}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('Copied', 0, 0.5)
    }
    g.restore()
  }

  const nearest = (tab: Tab, x: number, y: number) => {
    const distances = tab.points.map((point) => Math.hypot(point.x - x, point.y - y))
    const distance = Math.min(...distances)
    return { distance, point: distances.indexOf(distance) }
  }
  const reset = () => {
    for (const tab of tabs) {
      Object.assign(tab, {
        points: hanging(tab.x),
        torn: 0,
        gone: false,
        resting: false,
        leaving: false,
        opacity: 1,
        stamped: false,
        stamp: 0,
      })
    }
    held = auto = null
    onChange(false)
    wake()
  }

  wake()

  return {
    grab(x, y) {
      if (held) return false
      const whole = tabs.find(
        (tab) =>
          !tab.gone && Math.abs(x - tab.x) < tabWidth / 2 && y > TOP - 6 && y < TOP + LENGTH + 10,
      )
      const tab =
        whole ??
        tabs.find(
          (it) => it.gone && !it.leaving && it.opacity > 0 && nearest(it, x, y).distance < 26,
        )
      if (!tab) return false
      hand = { x, y }
      const { point } = nearest(tab, x, y)
      // Held close to the paper, a strip would tear at the slightest move.
      take(tab, whole ? Math.max(3, point) : point)
      return true
    },
    drag(x, y) {
      hand = {
        x: clamp(x, 6, surface.size.width - 6),
        y: Math.min(y, surface.size.height - 6),
      }
    },
    release(undo) {
      const tab = held
      const tore = freshlyTorn && tab !== null
      letGo()
      if (tore && undo) {
        Object.assign(tab, { gone: false, torn: 0, resting: false, points: hanging(tab.x) })
        onChange(tabs.some(({ gone }) => gone))
      }
      wake()
      return tore && !undo ? stampFor(tab) : undefined
    },
    pull() {
      if (held) return auto ? stampFor(held) : undefined
      if (!tabs.length) return
      const whole = tabs.filter(({ gone }) => !gone)
      if (!whole.length) reset()
      const choices = whole.length ? whole : tabs
      const tab = choices.find(({ index }) => index >= Math.floor(tabs.length / 2)) ?? choices[0]
      if (prefersReducedMotion()) {
        tear(tab)
        tab.resting = true
        wake()
      } else {
        take(tab, NODES - 3)
        auto = { x: tab.x, y: TOP + grip * GAP, seconds: 0 }
        hand = { x: auto.x, y: auto.y }
      }
      return stampFor(tab)
    },
    reset,
    destroy() {
      loop.stop()
      surface.destroy()
    },
  }
}
