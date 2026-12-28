import type { ComponentProps } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { createAppTheme } from '@/lib/theme'
import HomePage from '@/app/page'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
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

describe('HomePage', () => {
  it('renders "Horus Yeung" heading', () => {
    renderWithTheme(<HomePage />)
    expect(screen.getByTestId('hero-name')).toBeInTheDocument()
    expect(screen.getByTestId('hero-name').textContent).toContain('Horus')
  })

  it('renders "Senior Full Stack Developer & Team Lead" overline', () => {
    renderWithTheme(<HomePage />)
    expect(screen.getByText('Senior Full Stack Developer & Team Lead')).toBeInTheDocument()
  })

  it('contains "View Experience" button', () => {
    renderWithTheme(<HomePage />)
    expect(screen.getByText('View Experience')).toBeInTheDocument()
  })

  it('contains "Get in Touch" link', () => {
    renderWithTheme(<HomePage />)
    expect(screen.getByText('Get in Touch')).toBeInTheDocument()
  })

  it('opens with the leadership and AI delivery copy, without a stats line', () => {
    renderWithTheme(<HomePage />)
    const hero = screen.getByTestId('hero-section')
    expect(hero).toHaveTextContent(
      'I led a five-person frontend team maintaining 10 web apps and two mobile apps.',
    )
    expect(hero).toHaveTextContent(
      'I use AI to plan features, write code, review changes and triage bugs. I decide what ships.',
    )
    expect(hero).not.toHaveTextContent('Years')
  })

  it('places the greeting between the job title and the name', () => {
    renderWithTheme(<HomePage />)
    const greeting = screen.getByRole('button', { name: 'Turn hy into hey' })
    const { DOCUMENT_POSITION_FOLLOWING: after } = Node
    expect(
      screen
        .getByText('Senior Full Stack Developer & Team Lead')
        .compareDocumentPosition(greeting) & after,
    ).toBeTruthy()
    expect(greeting.compareDocumentPosition(screen.getByTestId('hero-name')) & after).toBeTruthy()
  })

  it('renders the checkout and the typed signature without opening anything', () => {
    renderWithTheme(<HomePage />)
    expect(screen.getByRole('heading', { name: 'Would you ship it?' })).toBeInTheDocument()
    expect(screen.getByTestId('receipt-total')).toHaveTextContent('€150.00')
    expect(screen.getByTestId('signature')).toHaveTextContent('Horus Yeung')
    expect(screen.queryByTestId('signature-pad')).not.toBeInTheDocument()
  })

  it('about section does NOT contain "Juno Markets"', () => {
    renderWithTheme(<HomePage />)
    expect(screen.queryByText('Juno Markets')).not.toBeInTheDocument()
  })

  it('renders "Technologies I work with." heading', () => {
    renderWithTheme(<HomePage />)
    expect(screen.getByText('Technologies I work with.')).toBeInTheDocument()
  })
})
