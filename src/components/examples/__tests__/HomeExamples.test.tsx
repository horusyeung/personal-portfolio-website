import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRef } from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import HomeExamples, { type HomeExamplesHandle } from '../HomeExamples'

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    // Reduced motion: every step lands on its final state at once.
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  // jsdom has no layout, so it does not implement scrolling.
  Element.prototype.scrollIntoView = vi.fn()
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('checkout example', () => {
  it('explains the mistake after "Ship it" and lets the visitor try again', async () => {
    const user = userEvent.setup()
    render(<HomeExamples />)
    await user.click(button('Ship it'))
    expect(screen.getByTestId('example-verdict')).toHaveTextContent('100 times too much')
    expect(screen.getByTestId('receipt-check')).toHaveTextContent('Missed by the tests')
    expect(screen.getByTestId('receipt-total')).toHaveTextContent('€150.00')

    await user.click(button('Try again'))
    expect(screen.getByTestId('example-verdict')).toBeEmptyDOMElement()
    expect(screen.getByTestId('receipt-check')).toHaveTextContent('All checks passed')
    expect(button('Send it back')).toHaveFocus()
  })

  it('corrects the receipt after "Send it back" and offers the real work', async () => {
    const user = userEvent.setup()
    render(<HomeExamples />)
    await user.click(button('Send it back'))
    expect(screen.getByTestId('receipt-total')).toHaveTextContent('€1.50')
    expect(screen.queryByRole('button', { name: 'Send it back' })).not.toBeInTheDocument()
    expect(button('Try again')).toHaveFocus()
    expect(screen.getByRole('link', { name: /How I used AI at Juno/ })).toHaveAttribute(
      'href',
      '/experience',
    )
  })
})

describe('example menu', () => {
  it('opens a chosen example, marks it and closes', async () => {
    const user = userEvent.setup()
    render(<HomeExamples />)
    await user.click(button('All 8 examples'))
    const menu = screen.getByTestId('example-menu')
    expect(within(menu).getAllByRole('button')).toHaveLength(8)
    await user.click(within(menu).getByRole('button', { name: 'Move the cutoff' }))

    expect(screen.getByRole('heading', { name: 'Can a minute cost three days?' })).toHaveFocus()
    expect(await screen.findByTestId('cutoff-example')).toBeInTheDocument()
    expect(screen.queryByTestId('receipt')).not.toBeInTheDocument()
    expect(menu).not.toBeVisible()
    expect(button('All 8 examples')).toHaveAttribute('aria-expanded', 'false')
    expect(button(/^Next/)).toHaveTextContent('Would you ship it?')
  })

  it('closes with Escape and returns the focus to its button', async () => {
    const user = userEvent.setup()
    render(<HomeExamples />)
    await user.click(button('All 8 examples'))
    await user.tab()
    await user.keyboard('{Escape}')
    expect(screen.getByTestId('example-menu')).not.toBeVisible()
    expect(button('All 8 examples')).toHaveFocus()
  })

  it('starts the checkout over when the hero opens it again', async () => {
    const user = userEvent.setup()
    const handle = createRef<HomeExamplesHandle>()
    render(<HomeExamples ref={handle} />)
    await user.click(button('Ship it'))
    act(() => handle.current?.open('checkout'))
    expect(screen.getByTestId('example-verdict')).toBeEmptyDOMElement()
    expect(screen.getByRole('heading', { name: 'Would you ship it?' })).toHaveFocus()
  })
})
