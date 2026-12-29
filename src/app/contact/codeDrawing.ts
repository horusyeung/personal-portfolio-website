import {
  clamp,
  ease,
  fitCanvas,
  mix,
  parkMiller,
  prefersReducedMotion,
  smoothstep,
} from '@/components/examples/demoKit'
import { createBreeze, createLoop, tween } from '@/components/panelKit'

/** The dots on the contact card. They drift until someone asks for the code they make up. */
export type CodeView = {
  /** Gathers the dots into the code, or lets them go again. */
  show: (on: boolean) => void
  /** Drifts for a few more seconds. */
  drift: () => void
  destroy: () => void
}

/** The white border a scanner needs around the code, in modules. */
const QUIET = 4

export function createCodeView(canvas: HTMLCanvasElement, code: boolean[][]): CodeView {
  const modules = code.length + QUIET * 2
  const random = parkMiller(11)
  const dots = code.flatMap((row, y) =>
    row.flatMap((dark, x) =>
      dark ? { x: x + QUIET, y: y + QUIET, angle: random() * Math.PI * 2, delay: random() } : [],
    ),
  )
  // 0 is a slow tide of dots, 1 is the finished code.
  let gathered = 0
  let time = 0
  const breeze = createBreeze()
  let stopTween = () => {}

  const surface = fitCanvas(canvas, (g, { width, density }) => {
    // Whole screen pixels per module, so the finished code has hard edges.
    const unit = Math.max(1, Math.floor((width * density) / modules)) / density
    const inset = Math.round(((width - unit * modules) / 2) * density) / density
    const white = smoothstep(0.15, 0.7, gathered)
    g.fillStyle = `rgba(255,255,255,${white})`
    g.fillRect(0, 0, width, width)
    for (const dot of dots) {
      const place = ease.inOut(clamp(gathered * 1.5 - dot.delay * 0.5))
      const x = inset + dot.x * unit
      const y = inset + dot.y * unit
      if (place >= 1) {
        g.fillStyle = '#000'
        g.fillRect(x, y, unit, unit)
        continue
      }
      const wave =
        Math.sin(dot.x * 0.16 + time * 0.8) + Math.sin(dot.y * 0.13 - time * 0.6 + dot.x * 0.05)
      const side = unit * mix(0.32 + (0.3 * (wave + 2)) / 4, 1, place)
      const light = mix(150 + 40 * wave, 0, white)
      const [red, green, blue] = [light * 0.5, light * 0.82, Math.min(255, light * 1.5)]
      g.fillStyle = `rgba(${mix(red, 0, place)},${mix(green, 0, place)},${mix(blue, 0, place)},${mix(0.45 + 0.2 * wave, 1, place)})`
      const cornerX = mix(x + Math.cos(dot.angle + wave) * 7, x, place) + (unit - side) / 2
      const cornerY = mix(y + wave * 9, y, place) + (unit - side) / 2
      if (place < 0.5) {
        g.beginPath()
        g.arc(cornerX + side / 2, cornerY + side / 2, side / 2 + 0.3, 0, Math.PI * 2)
        g.fill()
      } else g.fillRect(cornerX, cornerY, side, side)
    }
  })

  const loop = createLoop((seconds) => {
    if (prefersReducedMotion() || gathered >= 1) return false
    time += seconds
    surface.redraw()
    return !breeze.over
  })
  const drift = () => {
    breeze.begin()
    loop.start()
  }
  drift()

  return {
    show(on) {
      const from = gathered
      stopTween()
      stopTween = tween(on ? 1100 : 700, (progress) => {
        gathered = mix(from, on ? 1 : 0, progress)
        surface.redraw()
      })
      if (!on) drift()
    },
    drift,
    destroy() {
      stopTween()
      loop.stop()
      surface.destroy()
    },
  }
}
