/**
 * Reads the text back out of a version 9 QR code. It shares nothing with the encoder, and it does no
 * error correction: one wrong module makes the text come out wrong, which is what a test wants.
 */
const MASKS = [
  (r: number, c: number) => (r + c) % 2,
  (r: number) => r % 2,
  (_: number, c: number) => c % 3,
  (r: number, c: number) => (r + c) % 3,
  (r: number, c: number) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2,
  (r: number, c: number) => ((r * c) % 2) + ((r * c) % 3),
  (r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2,
  (r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2,
]
/** Data bytes per block for low, medium, quartile and high correction, at version 9. */
const BLOCKS: Record<number, number[]> = {
  0b01: [116, 116],
  0b00: [36, 36, 36, 37, 37],
  0b11: [16, 16, 16, 16, 17, 17, 17, 17],
  0b10: [12, 12, 12, 12, 13, 13, 13, 13],
}

export function readQr(code: boolean[][]) {
  const size = code.length
  if (size !== 53) throw new Error(`Expected a version 9 code, got ${size} modules`)
  for (const [top, left] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    const finder = Array.from({ length: 7 }, (_, y) =>
      Array.from({ length: 7 }, (_, x) => (code[top + y][left + x] ? '#' : '.')).join(''),
    ).join('\n')
    if (finder !== '#######\n#.....#\n#.###.#\n#.###.#\n#.###.#\n#.....#\n#######')
      throw new Error(`No finder pattern at ${top}, ${left}:\n${finder}`)
  }

  // The five format bits that count sit in row 8, from the left edge, under a fixed mask.
  const format = [0, 1, 2, 3, 4].reduce((bits, c) => bits * 2 + Number(code[8][c]), 0) ^ 0b10101
  const mask = MASKS[format & 7]
  const blocks = BLOCKS[format >> 3]

  const reserved = (r: number, c: number) => {
    if (r === 6 || c === 6) return true
    if ((r < 9 && c < 9) || (r < 9 && c >= size - 8) || (r >= size - 8 && c < 9)) return true
    if ((r < 6 && c >= size - 11) || (r >= size - 11 && c < 6)) return true
    const near = (value: number) => [6, 26, 46].find((middle) => Math.abs(value - middle) <= 2)
    const [y, x] = [near(r), near(c)]
    const inCorner = (y === 6 && (x === 6 || x === 46)) || (y === 46 && x === 6)
    return y !== undefined && x !== undefined && !inCorner
  }

  const bits: number[] = []
  const columns = Array.from({ length: size }, (_, i) => size - 1 - i).filter((c) => c !== 6)
  for (let pair = 0; pair < columns.length; pair += 2) {
    for (let step = 0; step < size; step++) {
      const r = pair % 4 === 0 ? size - 1 - step : step
      for (const c of columns.slice(pair, pair + 2)) {
        if (!reserved(r, c)) bits.push(Number(code[r][c]) ^ Number(mask(r, c) === 0))
      }
    }
  }
  const words = Array.from({ length: bits.length >> 3 }, (_, i) =>
    bits.slice(i * 8, i * 8 + 8).reduce((word, bit) => word * 2 + bit, 0),
  )

  const data = blocks.map((): number[] => [])
  let next = 0
  for (let i = 0; i < Math.max(...blocks); i++) {
    blocks.forEach((length, block) => {
      if (i < length) data[block].push(words[next++])
    })
  }
  const stream = data
    .flat()
    .map((word) => word.toString(2).padStart(8, '0'))
    .join('')
  if (stream.slice(0, 4) !== '0100') throw new Error('The code does not hold plain bytes')
  const length = parseInt(stream.slice(4, 12), 2)
  const bytes = Array.from({ length }, (_, i) => parseInt(stream.slice(12 + i * 8, 20 + i * 8), 2))
  return new TextDecoder().decode(new Uint8Array(bytes))
}
