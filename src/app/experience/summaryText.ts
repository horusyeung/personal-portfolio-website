/**
 * The short résumé on /experience. The 30-second version is the 10-second one with more words, so
 * each line is stored once, in pieces, with the pieces only the longer version shows marked.
 */
type Piece = { text: string; longOnly: boolean }
type Line = Piece[]

export type SummarySection = { title: Line; period: Line; lines: Line[] }
export type SummaryLength = 'short' | 'long'

const both = (text: string): Piece => ({ text, longOnly: false })
const long = (text: string): Piece => ({ text, longOnly: true })

export const summarySections: SummarySection[] = [
  {
    title: [both('Juno Markets · Frontend Developer Team Lead')],
    period: [long('January 2024 – December 2026')],
    lines: [
      [both('Led a 5-person frontend team'), long(' and coded daily'), both('.')],
      [
        both('Introduced AI-assisted development and bug triage'),
        long(' with Claude Code, Codex and CodeRabbit'),
        both('.'),
      ],
      [
        both('Cut page load from 3.5s to 0.7s'),
        long(' by bundling translations for 12 languages at build time'),
        both('.'),
      ],
      [
        long(
          'With the team, maintained 10 web apps and 2 mobile apps used by 50K+ users in 15 markets.',
        ),
      ],
    ],
  },
  {
    title: [both('Juno Markets · Senior Full Stack Developer')],
    period: [long('July 2023 – December 2023')],
    lines: [
      [
        both('Designed the architecture for 9 microservices and built one'),
        long(' in Nest.js'),
        both('.'),
      ],
      [long('The core trading flows shipped in 6 months.')],
    ],
  },
  {
    title: [long('Beta Labs (Lane Crawford Joyce Group) · Full Stack Developer & QA Engineer')],
    period: [long('January 2022 – September 2024')],
    lines: [
      [long('Built e-commerce platforms for Lane Crawford.')],
      [long('Automated about 80% of manual test cases.')],
    ],
  },
]

export type Word = { id: string; text: string; longOnly: boolean }

/** Splits a line into words and spaces whose ids are the same in both versions. */
export function wordsOf(line: Line, length: SummaryLength, lineId: string): Word[] {
  return line.flatMap(({ text, longOnly }, piece) =>
    longOnly && length === 'short'
      ? []
      : text
          .split(/(\s+)/)
          .filter(Boolean)
          .map((word, index) => ({ id: `${lineId}-${piece}-${index}`, text: word, longOnly })),
  )
}

/** Four words a second, an ordinary reading pace. */
export function readingTime(length: SummaryLength) {
  const words = summarySections
    .flatMap(({ title, period, lines }) => [title, period, ...lines])
    .flatMap((line) => wordsOf(line, length, ''))
    .filter(({ text }) => /\w/.test(text)).length
  return { words, seconds: Math.round(words / 4) }
}
