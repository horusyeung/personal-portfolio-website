import { expect, test } from '@playwright/test'

test.describe('Home Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('displays the hero section with name and role', async ({ page }) => {
    await expect(page.getByTestId('hero-name')).toHaveText('Horus Yeung')
    await expect(page.getByTestId('hero-name')).toBeVisible()
    await expect(
      page.getByText('Senior Full Stack Developer & Team Lead', { exact: true }),
    ).toBeVisible()
  })

  test('displays the professional summary without company names', async ({ page }) => {
    await expect(page.locator('body')).not.toContainText('Currently leading')
    await expect(page.getByTestId('hero-section')).toContainText(
      'I led a five-person frontend team maintaining 10 web apps and two mobile apps.',
    )
    await expect(page.getByTestId('hero-section')).toContainText(
      'I use AI to plan features, write code, review changes and triage bugs. I decide what ships.',
    )
  })

  test('has no stats line in the hero', async ({ page }) => {
    await expect(page.getByTestId('hero-section')).not.toContainText('Years')
  })

  test('keeps the approved section order, with alternating backgrounds', async ({ page }) => {
    const sections = [
      'about-section',
      'examples-section',
      'skills-section',
      'cta-section',
      'footer',
    ]
    const surfaces = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          const node = document.querySelector(`[data-testid=${id}]`)!
          return {
            top: node.getBoundingClientRect().top + scrollY,
            background: getComputedStyle(node).backgroundColor,
          }
        }),
      sections,
    )
    surfaces.forEach(({ top, background }, index) => {
      if (!index) return
      expect(top).toBeGreaterThan(surfaces[index - 1].top)
      expect(background, sections[index]).not.toBe(surfaces[index - 1].background)
    })
  })

  test('has working navigation to Experience page', async ({ page }) => {
    await page.getByTestId('cta-experience').click()
    await expect(page).toHaveURL(/\/experience$/)
    await expect(page.getByTestId('experience-hero')).toBeVisible()
  })

  test('has working navigation to Contact page', async ({ page }) => {
    await page.getByTestId('cta-contact').click()
    await expect(page).toHaveURL(/\/contact$/)
  })

  test('displays the about section', async ({ page }) => {
    await expect(page.getByTestId('about-section')).toContainText('Building products that scale.')
  })

  test('displays the technical skills section with all categories', async ({ page }) => {
    const skills = page.getByTestId('skills-section')
    await expect(skills).toContainText('Technologies I work with.')
    for (const category of [
      'Frontend',
      'Backend',
      'Database',
      'Mobile',
      'Cloud & DevOps',
      'Testing',
      'AI & Tooling',
      'Process',
    ]) {
      await expect(skills.getByText(category, { exact: true })).toBeAttached()
    }
  })

  test('displays the CTA section', async ({ page }) => {
    await expect(page.getByTestId('cta-section')).toContainText("Let's work together.")
  })
})
