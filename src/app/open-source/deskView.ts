import { clamp, mix, prefersReducedMotion } from '@/components/examples/demoKit'
import { createLoop } from '@/components/panelKit'
import { buildDesk } from './deskCloud'
import { createProgram, openView, type Vec } from './webglKit'

/** One thing on the desk and how the camera looks at it. */
export type DeskStop = { at: Vec; yaw: number; pitch: number; distance: number }

const FRONT = { yaw: -14, pitch: 15, distance: 1.86 }
/** The point the camera turns around. */
const CENTER_HEIGHT = 0.15
const SMALL = 620

const VERTEX = `attribute vec3 p;attribute vec3 f;attribute vec3 c;attribute vec2 m;
uniform mat3 r;uniform vec3 look;uniform float dist,focal,deep,dpr;uniform vec2 res,off;uniform vec3 glow;
varying vec3 vc;
void main(){
  vec3 q=mix(f,p,deep);vec3 v=r*(q-look);float z=dist-v.z;
  float g=m.y>2.5?glow.z:m.y>1.5?glow.y:m.y>.5?glow.x:0.;
  gl_Position=vec4((v.xy*focal/z+off)*2./res*z,(z-.4)*.45*z*.2-z*.5,z);
  gl_PointSize=max(1.,(.0088*m.x*focal/mix(${FRONT.distance},z,deep)+.35)*dpr);
  vc=c*(1.+g*.16)+vec3(.02,.07,.16)*g;
}`
const FRAGMENT = `precision mediump float;varying vec3 vc;
void main(){vec2 d=gl_PointCoord-.5;if(dot(d,d)>.25)discard;gl_FragColor=vec4(vc,1.);}`

/** The camera's axes, as rows. */
function axes(yaw: number, pitch: number) {
  const [y, p] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180]
  const [cy, sy, cp, sp] = [Math.cos(y), Math.sin(y), Math.cos(p), Math.sin(p)]
  return [cy, 0, sy, sy * sp, cp, -cy * sp, -sy * cp, sp, cy * cp]
}
const see = (m: number[], [x, y, z]: Vec) =>
  [0, 3, 6].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z) as Vec

/**
 * A desk to turn and walk up to. It starts as a flat photo and gains its depth on `enter`. The
 * loop sleeps whenever nothing moves.
 */
export function createDesk(
  canvas: HTMLCanvasElement,
  stops: DeskStop[],
  rings: HTMLElement[],
  onFail: () => void,
) {
  const view = openView(canvas, { antialias: false, alpha: true }, () => draw(), onFail)
  if (!view) return null
  const { gl, size } = view

  // ── Points ────────────────────────────────────────────────────────────────

  const { positions, colors, marks } = buildDesk(canvas.clientWidth < SMALL ? 1.35 : 1)
  const count = positions.length / 3
  const solid = new Float32Array(positions)
  /** The photo: every point pushed along its line of sight onto one plane. */
  const flat = new Float32Array(count * 3)
  const front = axes(FRONT.yaw, FRONT.pitch)
  for (let i = 0; i < count * 3; i += 3) {
    solid[i + 1] -= CENTER_HEIGHT
    const [x, y, z] = see(front, [solid[i], solid[i + 1], solid[i + 2]])
    const scale = FRONT.distance / (FRONT.distance - z)
    for (let axis = 0; axis < 3; axis++) {
      flat[i + axis] =
        front[axis] * x * scale + front[axis + 3] * y * scale + front[axis + 6] * z * 0.002
    }
  }

  const program = createProgram(gl, VERTEX, FRAGMENT)
  const buffers = (
    [
      ['p', solid, 3],
      ['f', flat, 3],
      ['c', new Float32Array(colors), 3],
      ['m', new Float32Array(marks), 2],
    ] as const
  ).map(([name, data, width]) => {
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, width, gl.FLOAT, false, 0, 0)
    return buffer
  })
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const at = {
    r: uniform('r'),
    look: uniform('look'),
    dist: uniform('dist'),
    focal: uniform('focal'),
    deep: uniform('deep'),
    dpr: uniform('dpr'),
    res: uniform('res'),
    off: uniform('off'),
    glow: uniform('glow'),
  }
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)

  // ── Camera ────────────────────────────────────────────────────────────────

  const camera = { ...FRONT, x: 0, y: 0, z: 0 }
  const goal = { ...camera }
  const glow: Vec = [0, 0, 0]
  let depth = 0
  let entered = false
  let chosen = -1
  let held = false
  let from = { yaw: 0, pitch: 0 }
  /** Degrees per second, after the hand lets go. */
  let speed = { yaw: 0, pitch: 0 }

  function draw() {
    const { width, height, density } = size
    if (!width || !height) return
    const m = axes(camera.yaw, camera.pitch)
    const focal = width < SMALL ? width * 0.98 : Math.min(width * 0.92, height * 1.78)
    stops.forEach((stop, i) => {
      const [x, y, z] = see(m, [
        stop.at[0] - camera.x,
        stop.at[1] - CENTER_HEIGHT - camera.y,
        stop.at[2] - camera.z,
      ])
      const away = camera.distance - z
      const left = width / 2 + (x * focal) / away
      const top = height / 2 - (y * focal) / away - height * 0.02
      const offCenter = Math.hypot(
        (left - width / 2) / (width * 0.2),
        (top - height / 2) / (height * 0.62),
      )
      const near = clamp(1.25 - offCenter + (FRONT.distance - away) * 0.35) * depth
      const strength = chosen === i ? 1 : near
      glow[i] = strength * 0.72 * (chosen >= 0 && chosen !== i ? 0.25 : 1)
      rings[i].style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
      rings[i].style.setProperty('--near', strength.toFixed(3))
    })
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    // WebGL wants the matrix by column.
    gl.uniformMatrix3fv(at.r, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]])
    gl.uniform3f(at.look, camera.x, camera.y, camera.z)
    gl.uniform1f(at.dist, camera.distance)
    gl.uniform1f(at.focal, focal)
    gl.uniform1f(at.deep, depth)
    gl.uniform1f(at.dpr, density)
    gl.uniform2f(at.res, width, height)
    gl.uniform2f(at.off, 0, height * 0.02)
    gl.uniform3f(at.glow, ...glow)
    gl.drawArrays(gl.POINTS, 0, count)
  }

  const loop = createLoop((seconds, passed) => {
    // A view transition can defer React’s cleanup until after the canvas leaves the page.
    if (!canvas.isConnected) return false
    if (prefersReducedMotion()) {
      settle()
      return false
    }
    if (entered) depth = Math.min(1, depth + passed / 1.1)
    if (!held && (speed.yaw || speed.pitch)) {
      goal.yaw += speed.yaw * seconds
      goal.pitch = clamp(goal.pitch + speed.pitch * seconds, 4, 62)
      const fade = Math.exp(-seconds * 2.6)
      speed = { yaw: speed.yaw * fade, pitch: speed.pitch * fade }
      if (Math.hypot(speed.yaw, speed.pitch) < 0.4) speed = { yaw: 0, pitch: 0 }
    }
    let far = 0
    for (const name of Object.keys(camera) as (keyof typeof camera)[]) {
      const angle = name === 'yaw' || name === 'pitch'
      const follow = 1 - Math.exp(-seconds * (angle ? (held ? 26 : 5) : 4.5))
      camera[name] = mix(camera[name], goal[name], follow)
      far = Math.max(far, Math.abs(goal[name] - camera[name]) / (angle ? 60 : 1))
    }
    const moving = far > 0.0005 || depth !== (entered ? 1 : 0) || Boolean(speed.yaw || speed.pitch)
    if (!moving) Object.assign(camera, goal)
    draw()
    return moving
  })

  function settle() {
    speed = { yaw: 0, pitch: 0 }
    depth = entered ? 1 : 0
    Object.assign(camera, goal)
    draw()
  }
  function move() {
    if (prefersReducedMotion()) settle()
    else loop.start()
  }

  view.fit()

  return {
    /** The photo becomes a desk. */
    enter() {
      if (entered) return
      entered = true
      Object.assign(goal, { yaw: -30, pitch: 21 })
      move()
    },
    visit(index: number) {
      chosen = index
      speed = { yaw: 0, pitch: 0 }
      const { at: spot, yaw, pitch, distance } = stops[index]
      Object.assign(goal, {
        // The short way round, however often the desk was turned
        yaw: yaw + Math.round((goal.yaw - yaw) / 360) * 360,
        pitch,
        distance,
        x: spot[0] * 0.86,
        y: (spot[1] - CENTER_HEIGHT) * 0.8,
        z: spot[2] * 0.5,
      })
      move()
    },
    leave() {
      chosen = -1
      Object.assign(goal, { distance: FRONT.distance, x: 0, y: 0, z: 0, pitch: 21 })
      move()
    },
    turn(yaw: number, pitch: number) {
      speed = { yaw: 0, pitch: 0 }
      goal.yaw += yaw
      goal.pitch = clamp(goal.pitch + pitch, 4, 62)
      move()
    },
    grab() {
      held = true
      speed = { yaw: 0, pitch: 0 }
      from = { yaw: goal.yaw, pitch: goal.pitch }
    },
    /** How far the hand is from where it grabbed the desk. */
    drag(x: number, y: number) {
      goal.yaw = from.yaw + (x * 150) / Math.min(760, size.width)
      goal.pitch = clamp(from.pitch + y * 0.16, 4, 62)
      move()
    },
    /** Pixels per second at the moment of letting go. */
    release(x: number, y: number) {
      held = false
      speed = {
        yaw: clamp((x * 150) / Math.min(760, size.width), -260, 260),
        pitch: clamp(y * 0.16, -60, 60),
      }
      move()
    },
    destroy() {
      loop.stop()
      buffers.forEach((buffer) => gl.deleteBuffer(buffer))
      gl.deleteProgram(program)
      view.destroy()
    },
  }
}

export type DeskView = NonNullable<ReturnType<typeof createDesk>>
