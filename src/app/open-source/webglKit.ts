export type Vec = [number, number, number]

export type ViewSize = { width: number; height: number; density: number }

/**
 * A WebGL canvas that stays as sharp as the screen. `fail` runs when the browser has no WebGL or
 * takes the context away, so the panel can go on without its picture.
 */
export function openView(
  canvas: HTMLCanvasElement,
  options: WebGLContextAttributes,
  draw: () => void,
  fail: () => void,
) {
  const gl = canvas.getContext('webgl', options)
  if (!gl || gl.isContextLost()) {
    fail()
    return null
  }
  const size: ViewSize = { width: 0, height: 0, density: 1 }
  const fit = () => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const density = Math.min(2, window.devicePixelRatio || 1)
    if (width === size.width && height === size.height && density === size.density) return
    Object.assign(size, { width, height, density })
    canvas.width = Math.round(width * density)
    canvas.height = Math.round(height * density)
    gl.viewport(0, 0, canvas.width, canvas.height)
    draw()
  }
  const resizes = new ResizeObserver(fit)
  resizes.observe(canvas)
  window.addEventListener('resize', fit)
  canvas.addEventListener('webglcontextlost', fail)
  return {
    gl,
    size,
    fit,
    destroy() {
      resizes.disconnect()
      window.removeEventListener('resize', fit)
      canvas.removeEventListener('webglcontextlost', fail)
      // Browsers allow only a few contexts, so a canvas that left the page gives its own back.
      window.setTimeout(() => {
        if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
      })
    },
  }
}

export function createProgram(gl: WebGLRenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    // It lives on for as long as the program does.
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  return program
}
