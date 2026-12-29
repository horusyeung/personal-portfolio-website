/**
 * A QR encoder for one job: up to 180 bytes of text with medium error correction. That is always a
 * version 9 code, so its tables are the few constants below. It runs in the visitor's browser: no
 * service ever sees the details. The names follow ISO/IEC 18004.
 */
export const QR_SIZE = 53

const MAX_BYTES = 180
/** Data bytes in each of the five blocks. Every block gets 22 check bytes. */
const BLOCKS = [36, 36, 36, 37, 37]
const DATA_BYTES = 182
const CHECK_BYTES = 22
/** Medium correction with mask 6, and version 9. Both already carry their own check bits. */
const FORMAT = 0b100111110010111
const VERSION = 0b001001101010011001
const ALIGNMENT = [6, 26, 46]

// Arithmetic in GF(256), which the check bytes are calculated in.
const POWERS: number[] = []
const LOGS: number[] = []
for (let i = 0, value = 1; i < 255; i++) {
  POWERS[i] = value
  LOGS[value] = i
  value = (value << 1) ^ (value > 127 ? 0x11d : 0)
}
const multiply = (a: number, b: number) => (a && b ? POWERS[(LOGS[a] + LOGS[b]) % 255] : 0)

let generator = [1]
for (let i = 0; i < CHECK_BYTES; i++) {
  generator = [...generator, 0].map(
    (value, j) => value ^ multiply(generator[j - 1] ?? 0, POWERS[i]),
  )
}
const DIVISOR = generator.slice(1)

function checkBytes(data: number[]) {
  const rest = Array<number>(CHECK_BYTES).fill(0)
  for (const byte of data) {
    const factor = byte ^ rest.shift()!
    rest.push(0)
    DIVISOR.forEach((value, i) => (rest[i] ^= multiply(value, factor)))
  }
  return rest
}

/** The text as code words, in the order they are drawn. */
function codeWords(text: string) {
  const bytes = [...new TextEncoder().encode(text)]
  if (bytes.length > MAX_BYTES) throw new Error(`The QR code holds ${MAX_BYTES} bytes at most`)
  const bits = [0b0100, bytes.length, ...bytes]
    .map((value, i) => value.toString(2).padStart(i ? 8 : 4, '0'))
    .join('')
  const words = (bits + '0000').match(/.{8}/g)!.map((word) => parseInt(word, 2))
  for (let i = 0; words.length < DATA_BYTES; i++) words.push(i % 2 ? 0x11 : 0xec)

  let from = 0
  const blocks = BLOCKS.map((length) => words.slice(from, (from += length)))
  const interleave = (parts: number[][]) =>
    Array.from({ length: Math.max(...parts.map((part) => part.length)) }, (_, i) =>
      parts.flatMap((part) => part[i] ?? []),
    ).flat()
  return [...interleave(blocks), ...interleave(blocks.map(checkBytes))]
}

/** Rows of modules. True is dark. */
export function encodeQr(text: string) {
  const modules = Array.from({ length: QR_SIZE }, () => Array<boolean | undefined>(QR_SIZE))
  const set = (row: number, column: number, dark: boolean) => {
    if (row >= 0 && column >= 0 && row < QR_SIZE && column < QR_SIZE) modules[row][column] = dark
  }
  const last = QR_SIZE - 1

  for (let i = 0; i < QR_SIZE; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  const corners = [
    [3, 3],
    [3, last - 3],
    [last - 3, 3],
  ]
  for (const [row, column] of corners) {
    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const ring = Math.max(Math.abs(x), Math.abs(y))
        set(row + y, column + x, ring !== 2 && ring !== 4)
      }
    }
  }
  for (const row of ALIGNMENT) {
    for (const column of ALIGNMENT) {
      // Three of the nine places belong to the corners.
      if (corners.some(([y, x]) => Math.abs(y - row) < 5 && Math.abs(x - column) < 5)) continue
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          set(row + y, column + x, Math.max(Math.abs(x), Math.abs(y)) !== 1)
        }
      }
    }
  }
  for (let i = 0; i < 15; i++) {
    const dark = ((FORMAT >> i) & 1) === 1
    // Once around the first corner, once split over the other two.
    set(i < 6 ? i : i < 8 ? i + 1 : last - 14 + i, 8, dark)
    set(8, i < 8 ? last - i : i < 9 ? 7 : 14 - i, dark)
  }
  set(last - 7, 8, true)
  for (let i = 0; i < 18; i++) {
    const dark = ((VERSION >> i) & 1) === 1
    set(Math.floor(i / 3), last - 10 + (i % 3), dark)
    set(last - 10 + (i % 3), Math.floor(i / 3), dark)
  }

  const words = codeWords(text)
  let bit = 0
  let upward = true
  for (let right = last; right > 0; right -= 2) {
    // The vertical timing pattern takes a whole column.
    if (right === 6) right--
    for (let i = 0; i < QR_SIZE; i++) {
      const row = upward ? last - i : i
      for (const column of [right, right - 1]) {
        if (modules[row][column] !== undefined) continue
        const dark = ((words[bit >> 3] >> (7 - (bit & 7))) & 1) === 1
        const masked = (((row * column) % 2) + ((row * column) % 3)) % 2 === 0
        modules[row][column] = dark !== masked
        bit++
      }
    }
    upward = !upward
  }
  return modules as boolean[][]
}
