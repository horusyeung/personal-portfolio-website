import {
  clamp,
  mix,
  prefersReducedMotion,
  seededRandom,
  smoothstep,
} from '@/components/examples/demoKit'
import { AMBIENT_SECONDS, createBreeze, createLoop, createSpring } from '@/components/panelKit'
import {
  CREASES,
  foldSheet,
  onFlatSheet,
  SHEET_POSITIONS,
  TRIANGLES,
  type Crease,
} from './craneGeometry'
import { createProgram, openView, type Vec } from './webglKit'

const TEXTURE = 1024
const DEGREE = Math.PI / 180
/** The six groups of creases differ in more than their color. */
const DASHES = [[], [], [], [20, 12], [3, 11], [10, 10]]

const VERTEX = `attribute vec4 p;attribute vec3 n;attribute vec2 u;varying vec3 vn;varying vec2 vu;
void main(){gl_Position=p;vn=n;vu=u;}`
const FRAGMENT = `precision mediump float;varying vec3 vn;varying vec2 vu;
uniform sampler2D blue;uniform sampler2D white;uniform float hide;
void main(){
  vec3 n=normalize(vn);bool inside=n.z<0.;if(inside)n=-n;
  vec3 l=normalize(vec3(-.42,.72,.56));float d=max(dot(n,l),0.);float up=n.y*.5+.5;
  vec4 o=texture2D(white,vu);vec4 t=inside?mix(texture2D(blue,vu),o,hide):o;
  vec3 shade=mix(vec3(.50,.56,.68),vec3(1.),clamp(.10+.26*up+.66*d,0.,.985));
  if(inside)shade=mix(mix(vec3(.62,.66,.78),vec3(1.08),clamp(.34+.2*up+.62*d,0.,1.)),shade,hide);
  gl_FragColor=vec4(t.rgb*shade,1.);
}`

/** The two sides of the sheet: blue with every crease inside, white outside. */
function createPaper() {
  const sides = [0, 1].map(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = TEXTURE
    return canvas
  })
  const random = seededRandom(26)
  const fibers = Array.from({ length: 2600 }, () => {
    const [x, y] = [random() * TEXTURE, random() * TEXTURE]
    const length = random() * 14 + 3
    const angle = random() * 6.28
    return {
      x,
      y,
      dx: Math.cos(angle) * length,
      dy: Math.sin(angle) * length,
      light: random() > 0.5,
    }
  })
  const fill = (c: CanvasRenderingContext2D, paper: string, fiber: (light: boolean) => string) => {
    c.fillStyle = paper
    c.fillRect(0, 0, TEXTURE, TEXTURE)
    c.setLineDash([])
    c.lineWidth = 1.4
    for (const light of [true, false]) {
      c.strokeStyle = fiber(light)
      c.beginPath()
      for (const f of fibers) {
        if (f.light !== light) continue
        c.moveTo(f.x, f.y)
        c.lineTo(f.x + f.dx, f.y + f.dy)
      }
      c.stroke()
    }
  }
  const line = (
    c: CanvasRenderingContext2D,
    creases: Crease[],
    color: string,
    width: number,
    dash: number[] = [],
  ) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.lineCap = 'round'
    c.setLineDash(dash)
    c.beginPath()
    for (const [a, b] of creases) {
      c.moveTo(((a[0] + 1) / 2) * TEXTURE, ((a[1] + 1) / 2) * TEXTURE)
      c.lineTo(((b[0] + 1) / 2) * TEXTURE, ((b[1] + 1) / 2) * TEXTURE)
    }
    c.stroke()
  }
  return (picked: number, near: number) => {
    const [inside, outside] = sides.map((canvas) => canvas.getContext('2d'))
    if (!inside || !outside) return sides
    fill(inside, '#0b63c4', (light) => (light ? 'rgb(255 255 255 / 4.5%)' : 'rgb(0 20 70 / 7%)'))
    CREASES.forEach((creases, i) => {
      if (i === picked) return
      const strength = picked < 0 ? 0.88 : i === near ? 0.8 : 0.34
      line(inside, creases, `rgb(255 255 255 / ${strength})`, i === near ? 6 : 3.4, DASHES[i])
    })
    fill(outside, '#fff', () => 'rgb(60 70 100 / 5%)')
    CREASES.forEach((creases, i) => {
      if (i !== picked) line(outside, creases, 'rgb(90 100 130 / 30%)', 3)
    })
    if (picked >= 0) {
      line(inside, CREASES[picked], 'rgb(0 30 90 / 35%)', 20)
      line(inside, CREASES[picked], '#fff', 10)
      line(outside, CREASES[picked], '#0071e3', 15)
    }
    inside.setLineDash([])
    inside.strokeStyle = 'rgb(255 255 255 / 50%)'
    inside.lineWidth = 5
    inside.strokeRect(2, 2, TEXTURE - 4, TEXTURE - 4)
    return sides
  }
}

type Camera = {
  turn: (point: Vec) => Vec
  /** Its place on the canvas in CSS pixels, how close it is and how much that enlarges it. */
  place: (point: Vec) => [number, number, number, number]
}

/**
 * A paper crane that opens into the sheet it was folded from. It sways a little after it opens or
 * is let go, then rests: the loop sleeps whenever nothing moves.
 */
export function createCrane(
  canvas: HTMLCanvasElement,
  grip: HTMLElement,
  shadow: HTMLElement,
  onFail: () => void,
) {
  const view = openView(
    canvas,
    { antialias: true, alpha: true, premultipliedAlpha: true },
    () => draw(),
    onFail,
  )
  if (!view) return null
  const { gl, size } = view

  const program = createProgram(gl, VERTEX, FRAGMENT)
  const attribute = (name: string, width: number, stride: number, offset: number) => {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, width, gl.FLOAT, false, stride, offset)
  }
  const sheetBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, sheetBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, SHEET_POSITIONS, gl.STATIC_DRAW)
  attribute('u', 2, 0, 0)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  attribute('p', 4, 28, 0)
  attribute('n', 3, 28, 16)
  gl.uniform1i(gl.getUniformLocation(program, 'blue'), 0)
  gl.uniform1i(gl.getUniformLocation(program, 'white'), 1)
  const hide = gl.getUniformLocation(program, 'hide')
  const sharper = gl.getExtension('EXT_texture_filter_anisotropic')
  const textures = [0, 1].map((unit) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    return texture
  })
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)

  const paper = createPaper()
  let picked = -1
  let near = -1
  function print() {
    paper(picked, near).forEach((side, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, side)
      gl.generateMipmap(gl.TEXTURE_2D)
    })
  }

  // ── Drawing ───────────────────────────────────────────────────────────────

  /** 0 is the crane, 1 the flat sheet. */
  const open = createSpring(0, 15, 6.8)
  const corners = new Float32Array(TRIANGLES.length * 3 * 7)
  let time = 0
  const breeze = createBreeze()
  /** Fades the swaying in and out again. */
  const sway = () => {
    if (prefersReducedMotion()) return 0
    const { age } = breeze
    return smoothstep(0, 0.8, age) * (1 - smoothstep(AMBIENT_SECONDS - 1.4, AMBIENT_SECONDS, age))
  }

  function createCamera(at: number): Camera {
    const opened = smoothstep(0.3, 0.92, at)
    const wind = sway() * (1 - opened)
    const yaw = mix(-33 + Math.sin(time * 0.55) * 7 * wind, -45, opened) * DEGREE
    const pitch = mix(17 + Math.sin(time * 0.8) * 1.5 * wind, -87, opened) * DEGREE
    const lean = mix(0, 1.6, opened) * DEGREE
    const near01 = mix(1.72, 0.9, smoothstep(0, 0.18, at))
    const scale = paperSize() * mix(near01, 0.95, smoothstep(0.5, 1, at))
    const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)]
    const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)]
    const [cl, sl] = [Math.cos(lean), Math.sin(lean)]
    const lift = mix(0.3, 0, opened)
    const turn = ([x, y, z]: Vec): Vec => {
      const x1 = x * cy + z * sy
      const z1 = -x * sy + z * cy
      const y1 = y * cp - z1 * sp
      return [x1 * cl - y1 * sl, x1 * sl + y1 * cl, y * sp + z1 * cp]
    }
    return {
      turn,
      place([px, py, pz]) {
        const [x, y, z] = turn([px, py + lift, pz])
        const closer = 6.2 / (6.2 - z)
        return [
          size.width / 2 + x * scale * closer,
          size.height / 2 - y * scale * closer,
          z,
          closer,
        ]
      },
    }
  }
  const paperSize = () => Math.min(size.width * 0.42, size.height * 0.44)

  function draw() {
    const { width, height } = size
    if (!width || !height) return
    const at = clamp(open.value)
    const camera = createCamera(at)
    const flap = (Math.sin(time * 1.7) * 0.035 - 0.01) * (1 - smoothstep(0, 0.12, at)) * sway()
    const quarters = foldSheet(at, flap)
    let o = 0
    for (const { quarter, names } of TRIANGLES) {
      const [a, b, c] = names.map((name) => quarters[quarter][name])
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const normal = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ]
      const length = -Math.hypot(...normal) || 1
      const facing = camera.turn(normal.map((n) => n / length) as Vec)
      for (const point of [a, b, c]) {
        const [x, y, z, closer] = camera.place(point)
        const w = 1 / closer
        corners.set(
          [((x / width) * 2 - 1) * w, (1 - (y / height) * 2) * w, -z * 0.2 * w, w, ...facing],
          o,
        )
        o += 7
      }
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(hide, smoothstep(0.52, 0.6, 1 - at))
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLES, 0, TRIANGLES.length * 3)

    const [tipX, tipY] = camera.place(quarters[0].C1)
    // Keep the 56px grab target inside the clipped stage even on a narrow phone.
    const x = clamp(tipX, 28, width - 28)
    const y = clamp(tipY, 28, height - 28)
    grip.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    const opened = smoothstep(0.3, 0.9, at)
    const spread = paperSize() * mix(2.3, 1.9, opened)
    shadow.style.width = `${spread}px`
    shadow.style.height = `${spread * mix(0.2, 0.12, opened)}px`
    shadow.style.transform = `translate(-50%, ${paperSize() * mix(0.78, 0.98, opened)}px)`
    shadow.style.opacity = String(mix(1, 0.55, opened))
  }

  const loop = createLoop((seconds) => {
    // A view transition can defer React’s cleanup until after the canvas leaves the page.
    if (!canvas.isConnected) return false
    if (prefersReducedMotion()) {
      settle()
      return false
    }
    time += seconds
    const folding = open.step(seconds)
    draw()
    return folding || (open.value < 0.95 && !breeze.over)
  })
  function settle() {
    breeze.end()
    open.hold(open.target)
    draw()
  }
  function move() {
    if (prefersReducedMotion()) settle()
    else loop.start()
  }

  print()
  view.fit()
  move()

  /** The hand moves up and to the left to open the crane. */
  const pull = (x: number, y: number) =>
    (-x * 0.55 - y * 0.83) / (Math.min(size.width, size.height) * 0.78)
  let grabbedAt = 0

  return {
    get target() {
      return open.target
    },
    /** Folds or opens the paper, as far as `to`. */
    fold(to: number, velocity?: number) {
      // A new breeze, unless the last one is still blowing
      if (breeze.over) breeze.begin()
      open.to(clamp(to), velocity)
      move()
    },
    pick(index: number) {
      picked = index
      print()
      draw()
    },
    /** Shows which crease is under the pointer. */
    point(index: number) {
      if (index === near) return
      near = index
      print()
      draw()
    },
    grab() {
      grabbedAt = clamp(open.value)
      open.hold(grabbedAt)
    },
    drag(x: number, y: number) {
      open.hold(clamp(grabbedAt + pull(x, y)))
      if (prefersReducedMotion()) draw()
      else loop.start()
    },
    /** Pixels per second when the hand lets go. Returns whether the paper opens. */
    release(x: number, y: number) {
      const velocity = clamp(pull(x, y), -3, 3)
      const opens = open.value + velocity * 0.25 > 0.5
      this.fold(opens ? 1 : 0, velocity)
      return opens
    },
    /** The group of creases at a place on the open sheet, or -1. */
    creaseAt(x: number, y: number) {
      if (open.value < 0.93) return -1
      const camera = createCamera(clamp(open.value))
      let best = 20
      let found = -1
      CREASES.forEach((creases, group) => {
        for (const [from, to] of creases) {
          const [ax, ay] = camera.place(onFlatSheet(from))
          const [bx, by] = camera.place(onFlatSheet(to))
          const [vx, vy] = [bx - ax, by - ay]
          const t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))
          // The short creases are harder to hit.
          const distance = Math.hypot(x - ax - vx * t, y - ay - vy * t) - (group > 2 ? 2.5 : 0)
          if (distance < best) {
            best = distance
            found = group
          }
        }
      })
      return found
    },
    destroy() {
      loop.stop()
      textures.forEach((texture) => gl.deleteTexture(texture))
      gl.deleteBuffer(buffer)
      gl.deleteBuffer(sheetBuffer)
      gl.deleteProgram(program)
      view.destroy()
    },
  }
}

export type CraneView = NonNullable<ReturnType<typeof createCrane>>
