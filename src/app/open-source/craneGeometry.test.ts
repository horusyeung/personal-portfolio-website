import { describe, expect, it } from 'vitest'
import { CREASES, foldSheet, onFlatSheet, SHEET_POSITIONS, TRIANGLES } from './craneGeometry'

const corners = (index: number) =>
  [0, 1, 2].map((corner) => {
    const at = (index * 3 + corner) * 2
    return [SHEET_POSITIONS[at], SHEET_POSITIONS[at + 1]]
  })

describe('the paper crane', () => {
  it('is one whole square sheet, with no gaps or overlaps', () => {
    const areas = TRIANGLES.map((_, index) => {
      const [a, b, c] = corners(index)
      return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
    })
    expect(Math.min(...areas)).toBeGreaterThan(0)
    expect(areas.reduce((sum, area) => sum + area, 0)).toBeCloseTo(1, 5)
    expect(Math.min(...SHEET_POSITIONS)).toBeCloseTo(0, 5)
    expect(Math.max(...SHEET_POSITIONS)).toBeCloseTo(1, 5)
  })

  it('has six groups of creases, all inside the sheet', () => {
    expect(CREASES).toHaveLength(6)
    for (const creases of CREASES) {
      expect(creases.length).toBeGreaterThan(0)
      for (const value of creases.flat(2)) expect(Math.abs(value)).toBeLessThan(1.0001)
    }
  })

  it('lies flat when it is open and stands up when it is folded', () => {
    const heights = (open: number) =>
      foldSheet(open, 0).flatMap((points) => Object.values(points).map(([, y]) => y))
    expect(Math.max(...heights(1).map(Math.abs))).toBeLessThan(0.01)
    expect(Math.max(...heights(0)) - Math.min(...heights(0))).toBeGreaterThan(0.5)
    // A crease picked on the open sheet is found where the paper really is.
    const [corner] = CREASES[1][0].slice(1)
    const [x, , z] = onFlatSheet(corner)
    expect(Math.hypot(x, z)).toBeCloseTo(Math.SQRT2, 5)
  })

  it.each([0, 0.2, 0.4, 0.6, 0.8, 1])('has no broken points at %s', (open) => {
    const values = foldSheet(open, 0.03).flatMap((points) => Object.values(points).flat())
    expect(values.every(Number.isFinite)).toBe(true)
  })
})
