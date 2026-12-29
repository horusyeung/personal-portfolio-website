import { describe, expect, it } from 'vitest'
import { exampleOrder, examples, exampleTopics, nextExample } from '../exampleList'
import { dropComma, euro, readForPlace } from '../prices'
import {
  checkoutBug,
  explain,
  falseAlarms,
  findings,
  missedBugs,
  newlyMissed,
  outcome,
} from '../reviewerFindings'
import { PRESETS, presetStrokes, readHand, type Preset, type Stroke } from '../signatureInk'

describe('example order', () => {
  it('lists every example once across the three topics', () => {
    expect(exampleTopics.map(({ title }) => title)).toEqual([
      'AI review',
      'Releases',
      'Everyday bugs',
    ])
    expect([...exampleOrder].sort()).toEqual(Object.keys(examples).sort())
    expect(new Set(exampleOrder).size).toBe(8)
  })

  it('visits all eight with "Next" and returns to the checkout', () => {
    const visited = [exampleOrder[0]]
    while (visited.length < 8) visited.push(nextExample(visited[visited.length - 1]))
    expect(visited).toEqual(exampleOrder)
    expect(nextExample(visited[7])).toBe('checkout')
  })
})

describe('prices', () => {
  it('shows why the first patch passed its test and still charged 100 times too much', () => {
    expect(dropComma('1,000')).toBe(1000)
    expect(dropComma('1,50')).toBe(150)
  })

  it('reads the same characters by the customer’s own decimal mark', () => {
    expect(readForPlace('1,50', 'de-DE')).toBe(1.5)
    expect(readForPlace('1,000', 'en-US')).toBe(1000)
    expect(euro(readForPlace('1,50', 'de-DE'))).toBe('€1.50')
  })
})

describe('AI reviewer findings', () => {
  it('gives every finding its own score, because the score identifies it', () => {
    expect(new Set(findings.map(({ score }) => score)).size).toBe(findings.length)
  })

  it('flags the checkout bug right at 65 and misses it one point higher', () => {
    expect(outcome(checkoutBug, 65)).toBe('Bug flagged')
    expect(explain(checkoutBug, 65)).toBe('65% confidence, right at your 65% cutoff.')
    expect(outcome(checkoutBug, 66)).toBe('Bug missed')
    expect(newlyMissed(65, 66)).toEqual([checkoutBug])
    expect(newlyMissed(66, 65)).toEqual([])
  })

  it('trades false alarms for missed bugs at both ends of the scale', () => {
    expect([falseAlarms(65).length, missedBugs(65).length]).toEqual([3, 2])
    expect([falseAlarms(0).length, missedBugs(0).length]).toEqual([16, 0])
    expect([falseAlarms(100).length, missedBugs(100).length]).toEqual([0, 8])
  })
})

describe('signature reading', () => {
  const line = (from: [number, number], to: [number, number], width: number): Stroke => ({
    points: Array.from({ length: 20 }, (_, i) => [
      from[0] + ((to[0] - from[0]) * i) / 19,
      from[1] + ((to[1] - from[1]) * i) / 19,
    ]),
    widths: Array.from({ length: 20 }, () => width),
  })

  it('ignores marks that are too small to be a letter', () => {
    expect(readHand([])).toBeNull()
    expect(readHand([line([0, 0], [10, 10], 9)])).toBeNull()
  })

  it('describes an upright letter and a leaning one', () => {
    const upright = [
      line([0, 0], [0, 100], 8),
      line([70, 0], [70, 100], 8),
      line([0, 50], [70, 50], 8),
    ]
    expect(readHand(upright)?.words).toBe('Upright and steady.')
    const leaning = [
      line([30, 0], [0, 100], 8),
      line([100, 0], [70, 100], 8),
      line([15, 50], [85, 50], 8),
    ]
    expect(readHand(leaning)?.words).toMatch(/^Leaning forward/)
  })

  it('reads each ready-made letter as the hand it stands for', () => {
    const words = (preset: Preset) => readHand(presetStrokes(preset, 500, 190))?.words
    expect(Object.keys(PRESETS)).toEqual(['Quick', 'Bold', 'Shaky'])
    expect(words('Quick')).toMatch(/^Leaning forward/)
    expect(words('Bold')).toContain('heavy')
    expect(words('Shaky')).toContain('a little shaky')
  })
})
