const WIDTH = 1000
const HEIGHT = 566
const HORIZON = 449

const SUNNY = {
  sky: ['#5e5889', '#eb8273', '#ffb176', '#ffdd9b', '#562740'],
  glow: '#fffac7',
  cloud: '#fff4cf28',
  hills: ['#dd8a76', '#a45657', '#854056', '#6d3f57'],
  hillTop: 320,
  skyline: ['#713b50', '#3b2640'],
  wallLight: '#ffc28c42',
  water: ['#ffac9177', '#2e213a'],
  sparkle: '#fff8da57',
}
const RAINY = {
  sky: ['#12203e', '#31537d', '#92b5cf', '#c4e9f8', '#142b49'],
  glow: '#c2ddff',
  cloud: '#daeaff26',
  hills: ['#84a3c2', '#5d7fa2', '#3e6287', '#2a4563'],
  hillTop: 267,
  skyline: ['#1e3652', '#102039'],
  wallLight: '#deecff2b',
  water: ['#b3daef99', '#0b2139'],
  sparkle: '#c6e2ff54',
}

/** Any number maps to the same value between 0 and 1 every time. */
const scatter = (n: number) => {
  const k = Math.sin(n * 137.8 + 13) * 31679
  return k - Math.floor(k)
}

/** Hong Kong at sunset or Vancouver in the rain, drawn once at 1000 by 566. */
export function paintLandscape(canvas: HTMLCanvasElement, sunny: boolean) {
  const g = canvas.getContext('2d')
  if (!g) return
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const look = sunny ? SUNNY : RAINY

  const sky = g.createLinearGradient(0, 0, 0, HEIGHT)
  look.sky.forEach((color, i) => sky.addColorStop([0, 0.35, 0.56, 0.76, 1][i], color))
  g.fillStyle = sky
  g.fillRect(0, 0, WIDTH, HEIGHT)
  const glow = g.createRadialGradient(690, 221, 0, 690, 221, 300)
  glow.addColorStop(0, look.glow)
  glow.addColorStop(1, '#ffffff00')
  g.fillStyle = glow
  g.fillRect(380, 0, 620, 520)
  if (sunny) {
    g.fillStyle = '#fffbd8'
    g.beginPath()
    g.arc(690, 221, 54, 0, 2 * Math.PI)
    g.fill()
  }

  g.fillStyle = look.cloud
  for (let i = 0; i < 45; i++) {
    g.beginPath()
    g.ellipse(
      WIDTH * scatter(i + 4),
      scatter(i + 552) * 310,
      scatter(i + 120) * 210 + 30,
      scatter(i + 172) * 6,
      0,
      0,
      Math.PI * 2,
    )
    g.fill()
  }

  look.hills.forEach((color, i) => {
    g.beginPath()
    g.moveTo(0, 440)
    for (let x = 0; x <= WIDTH; x += 3) {
      let y =
        look.hillTop +
        i * 25 +
        Math.sin(x / 171 + i) * 36 +
        Math.sin(x / 78 + 2 * i) * 19 +
        Math.sin(x / 27 + i) * 5 +
        scatter(x) * 5
      if (!sunny) y -= Math.abs(Math.sin(x / 48 + i)) * 32
      g.lineTo(x, y)
    }
    g.lineTo(WIDTH, 460)
    g.lineTo(0, 460)
    g.fillStyle = color
    g.fill()
  })

  const building = (x: number, width: number, height: number, color: string) => {
    const top = HORIZON - height
    g.fillStyle = color
    g.fillRect(x, top, width, height)
    g.fillStyle = look.wallLight
    g.fillRect(x + width * 0.75, top, width * 0.25, height)
    for (let column = x + 2; column < x + width - 2; column += 5)
      for (let row = top + 4; row < HORIZON - 2; row += 6) {
        if (scatter(row * 3 + column) < 0.54) continue
        g.fillStyle = scatter(row * column + 9) > 0.53 ? '#ffe8ad99' : '#d1e5ff4a'
        g.fillRect(column, row, 2, 2)
      }
  }
  look.skyline.forEach((color, layer) => {
    for (let i = 0; i < 70; i++) {
      const height = 8 + Math.floor(scatter(i + 22 * layer + 3) * (layer ? 38 : 92))
      building(i * 15, Math.floor(13 + scatter(i + 135) * 18), height, color)
    }
  })
  if (sunny) {
    building(537, 38, 182, '#512c4b')
    building(547, 27, 216, '#542a40')
    g.strokeStyle = '#fddaa6'
    g.lineWidth = 2
    g.stroke(new Path2D('M548 449L573 385L538 313L573 257M571 242L571 210M550 235L550 210'))
    building(811, 44, 239, '#653955')
    building(815, 36, 249, '#693d57')
  } else {
    g.strokeStyle = '#11243e'
    g.lineWidth = 7
    g.stroke(new Path2D('M0 425Q550 356 1000 399'))
    g.lineWidth = 3
    for (const x of [391, 758]) {
      g.fillStyle = '#132b49'
      g.fillRect(x, 251, 10, 200)
      g.beginPath()
      g.moveTo(x - 183, 367)
      g.quadraticCurveTo(x - 60, 341, x + 5, 251)
      g.quadraticCurveTo(x + 80, 346, x + 184, 367)
      g.stroke()
    }
  }

  const water = g.createLinearGradient(0, 448, 0, HEIGHT)
  water.addColorStop(0, look.water[0])
  water.addColorStop(1, look.water[1])
  g.fillStyle = water
  g.fillRect(0, 448, WIDTH, 118)
  g.fillStyle = look.sparkle
  for (let i = 0; i < 870; i++) {
    g.fillRect(
      scatter(i) * WIDTH,
      448 + scatter(i + 15) * 115,
      scatter(i + 47) * 21 + 1,
      scatter(i + 853) * 1.5,
    )
  }
  if (sunny) return
  g.strokeStyle = '#e9f4ff33'
  g.lineWidth = 1
  for (let i = 0; i < 360; i++) {
    const x = scatter(i) * 1020
    const y = scatter(i + 52) * 580
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x - 6, y + 25)
    g.stroke()
  }
}
