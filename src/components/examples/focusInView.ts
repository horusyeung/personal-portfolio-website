/**
 * Moves the focus to a control and scrolls only as far as it takes to show it. Call it after the
 * page has its new layout: in a short window that change alone can push the control off screen.
 */
export function focusInView(control: HTMLElement | null | undefined) {
  control?.focus({ preventScroll: true })
  control?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}
