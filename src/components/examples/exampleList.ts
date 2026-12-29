/** The section's anchor: the hero link still works without JavaScript. */
export const EXAMPLES_ID = 'would-you-ship-it'

export type ExampleId =
  'checkout' | 'reviewer' | 'reports' | 'rollout' | 'alarm' | 'release' | 'forecast' | 'cutoff'

type Example = {
  /** The section heading while this example is open */
  question: string
  lead: string
  /** The name in the "All 8 examples" menu */
  action: string
}

/** Every example is a local simulation: sample data only, no requests and no real AI calls. */
export const examples: Record<ExampleId, Example> = {
  checkout: {
    question: 'Would you ship it?',
    lead: 'AI wrote the fix. You have the last word.',
    action: 'Review a checkout fix',
  },
  reviewer: {
    question: 'Which bugs get through?',
    lead: 'Drag the line past 65%. Does the AI reviewer still flag the checkout bug?',
    action: 'Tune the AI reviewer',
  },
  reports: {
    question: 'One bug or two?',
    lead: '“I tapped Pay and checkout failed.” AI grouped three reports into one ticket. Check its work.',
    action: 'Sort three bug reports',
  },
  rollout: {
    question: 'Who gets the update first?',
    lead: 'Each window is a customer. Try a gradual rollout and see who a bad release affects.',
    action: 'Roll out an update',
  },
  alarm: {
    question: 'When would you page the team?',
    lead: 'Trigger a spike in errors. See what it takes to sound the alarm and clear it.',
    action: 'Trigger an alert',
  },
  release: {
    question: 'Can this release go live?',
    lead: 'Choose “Fail a test” to see why two taps sent two requests. Fix the guard and try again.',
    action: 'Stop a bad release',
  },
  forecast: {
    question: 'Which reply wins?',
    lead: 'Two weather requests finish out of order. Rewind to find the wrong forecast.',
    action: 'Rewind a forecast',
  },
  cutoff: {
    question: 'Can a minute cost three days?',
    lead: 'Move a sample order past the Friday cutoff and watch the delivery date change.',
    action: 'Move the cutoff',
  },
}

export const exampleTopics: { title: string; ids: ExampleId[] }[] = [
  { title: 'AI review', ids: ['checkout', 'reviewer', 'reports'] },
  { title: 'Releases', ids: ['rollout', 'alarm', 'release'] },
  { title: 'Everyday bugs', ids: ['forecast', 'cutoff'] },
]

/** "Next" follows the menu's order and returns to the first example after the last. */
export const exampleOrder = exampleTopics.flatMap(({ ids }) => ids)

export function nextExample(id: ExampleId) {
  return exampleOrder[(exampleOrder.indexOf(id) + 1) % exampleOrder.length]
}
