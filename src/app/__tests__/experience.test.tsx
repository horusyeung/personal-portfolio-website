import type { ComponentProps } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@mui/material/styles'
import { createAppTheme } from '@/lib/theme'
import ExperiencePage from '@/app/experience/page'
import { readingTime, summarySections, wordsOf } from '@/app/experience/summaryText'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => '/experience',
}))

// Mock IntersectionObserver as a proper class
class MockIntersectionObserver {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
  constructor() {}
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

  vi.stubGlobal('matchMedia', function (query: string) {
    return {
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  })
})

const theme = createAppTheme()

function renderWithTheme(ui: React.ReactElement) {
  return render(ui, {
    wrapper: ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>,
  })
}

describe('ExperiencePage', () => {
  it('renders "Experience" heading', () => {
    renderWithTheme(<ExperiencePage />)
    const hero = screen.getByTestId('experience-hero')
    expect(hero).toBeInTheDocument()
    expect(hero.textContent).toContain('Experience')
  })

  it('renders all 5 experience entries', () => {
    renderWithTheme(<ExperiencePage />)
    const junoMarkets = screen.getAllByText('Juno Markets')
    expect(junoMarkets).toHaveLength(2)
    expect(screen.getByText(/Beta Labs/)).toBeInTheDocument()
    expect(screen.getByText('The Hong Kong Jockey Club')).toBeInTheDocument()
    expect(screen.getByText('Pure Group')).toBeInTheDocument()
  })

  it('shows the Juno Markets lead role as finished, in the past tense', () => {
    renderWithTheme(<ExperiencePage />)
    expect(screen.getByText('Jan 2024 – Dec 2026')).toBeInTheDocument()
    expect(screen.getByText(/^Led a 5-person frontend team .* and coded daily/)).toBeInTheDocument()
    expect(
      screen.getByText(/^With the team, maintained 10 web apps .* and owned every App Store/),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Present/)).not.toBeInTheDocument()
  })

  it('renders "Education" section', () => {
    renderWithTheme(<ExperiencePage />)
    expect(screen.getByText('Education')).toBeInTheDocument()
  })

  it('renders the bachelor degree', () => {
    renderWithTheme(<ExperiencePage />)
    expect(
      screen.getByText('Bachelor of Business Administration (Hons), Business Analysis'),
    ).toBeInTheDocument()
  })

  it('renders second degree "Associate in Business, Hospitality Management (Distinction)"', () => {
    renderWithTheme(<ExperiencePage />)
    expect(
      screen.getByText('Associate in Business, Hospitality Management (Distinction)'),
    ).toBeInTheDocument()
  })

  it('renders "Certifications" section with all 3 certifications', () => {
    renderWithTheme(<ExperiencePage />)
    expect(screen.getByText('Certifications')).toBeInTheDocument()
    expect(screen.getByText('Meta React Native Specialization')).toBeInTheDocument()
    expect(screen.getByText('Automated Software Testing with Playwright')).toBeInTheDocument()
    expect(screen.getByText('Agile with Atlassian Jira')).toBeInTheDocument()
  })

  it('puts the zoom right after the service it illustrates', async () => {
    renderWithTheme(<ExperiencePage />)
    const bullet = screen.getByText(/^Built one of the Nest.js services/).closest('li')!
    expect(
      await within(bullet).findByRole('button', { name: 'Zoom from a pixel to the team' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('swaps the history for the summary and back', async () => {
    const user = userEvent.setup()
    Element.prototype.scrollIntoView = vi.fn()
    renderWithTheme(<ExperiencePage />)
    const history = ['work-experience', 'education-section', 'certifications-section']
    await user.click(await screen.findByRole('button', { name: 'Read the 10-second summary' }))

    const summary = await screen.findByTestId('resume-summary')
    expect(summary).toHaveTextContent('Led a 5-person frontend team.')
    expect(summary).toHaveTextContent('Cut page load from 3.5s to 0.7s.')
    expect(summary).not.toHaveTextContent('and coded daily')
    history.forEach((id) => expect(screen.getByTestId(id)).not.toBeVisible())

    await user.click(screen.getByRole('button', { name: '30 seconds' }))
    expect(summary).toHaveTextContent('Led a 5-person frontend team and coded daily.')
    expect(screen.getByRole('status')).toHaveTextContent('121 words, about 30 seconds to read')

    await user.click(screen.getByRole('button', { name: 'Full history' }))
    history.forEach((id) => expect(screen.getByTestId(id)).toBeVisible())
    expect(screen.queryByTestId('resume-summary')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Read the 10-second summary' })).toHaveFocus(),
    )
  })
})

describe('the short résumé', () => {
  it('takes as long as its buttons promise', () => {
    expect(readingTime('short')).toEqual({ words: 39, seconds: 10 })
    expect(readingTime('long')).toEqual({ words: 121, seconds: 30 })
  })

  it('keeps every short word, in order, in the longer version', () => {
    for (const line of summarySections.flatMap(({ title, lines }) => [title, ...lines])) {
      const short = wordsOf(line, 'short', 'x').map(({ id }) => id)
      const long = wordsOf(line, 'long', 'x').map(({ id }) => id)
      expect(long.filter((id) => short.includes(id))).toEqual(short)
      expect(new Set(long).size).toBe(long.length)
    }
  })
})
