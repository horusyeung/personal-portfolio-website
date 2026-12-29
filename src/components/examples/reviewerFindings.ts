export type Finding = {
  /** The reviewer's confidence in percent; unique, so it also identifies the finding */
  score: number
  text: string
  bug: boolean
}

const BUGS: Record<number, string> = {
  97: 'Payment runs twice on a double tap',
  92: 'Anyone can open another person’s order',
  88: 'Total is wrong when a coupon expires',
  81: 'App closes when the photo is missing',
  78: 'Old price stays after a refresh',
  65: '€1,50 becomes €150',
  53: 'Late answer replaces a newer one',
  29: 'Reminder goes out an hour late in spring',
}

const NOISE: Record<number, string> = {
  85: 'Rename this variable',
  76: 'This function is long',
  72: 'Prefer a different loop',
  60: 'Add a comment here',
  56: 'Unused style',
  50: 'Import order',
  48: 'Might be slow',
  42: 'Magic number',
  37: 'Spacing',
  34: 'Consider a helper',
  20: 'Typo in a comment',
  12: 'File is long',
  11: 'Extra blank line',
  9: 'Naming',
  5: 'Looks unusual',
  2: 'Unsure',
}

const toFindings = (entries: Record<number, string>, bug: boolean): Finding[] =>
  Object.entries(entries).map(([score, text]) => ({ score: Number(score), text, bug }))

/** Sample findings, most confident first. */
export const findings: Finding[] = [...toFindings(BUGS, true), ...toFindings(NOISE, false)].sort(
  (a, b) => b.score - a.score,
)

/** The bug from the checkout example sits exactly on the default line. */
export const checkoutBug = findings.find(({ score }) => score === 65)!

/** A finding is flagged at or above the line. */
export const isFlagged = ({ score }: Finding, level: number) => score >= level

export const falseAlarms = (level: number) =>
  findings.filter((finding) => !finding.bug && isFlagged(finding, level))

export const missedBugs = (level: number) =>
  findings.filter((finding) => finding.bug && !isFlagged(finding, level))

/** Bugs that were flagged at the old line and slip under the new one. */
export const newlyMissed = (from: number, to: number) =>
  missedBugs(to).filter((finding) => isFlagged(finding, from))

export function outcome(finding: Finding, level: number) {
  if (isFlagged(finding, level)) return finding.bug ? 'Bug flagged' : 'False alarm'
  return finding.bug ? 'Bug missed' : 'No alert'
}

export function explain({ score }: Finding, level: number) {
  const place = score === level ? 'right at' : score > level ? 'above' : 'below'
  return `${score}% confidence, ${place} your ${level}% cutoff.`
}
