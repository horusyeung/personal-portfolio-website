/**
 * The site's canonical origin. Vercel serves www.horusyeung.com and redirects the bare domain
 * to it, so canonicals, sitemap, robots and structured data must all use this exact origin.
 */
export const SITE_URL = 'https://www.horusyeung.com'

/** The domain as shown to visitors: horusyeung.com */
export const SITE_DOMAIN = new URL(SITE_URL).hostname.replace(/^www\./, '')

export const SITE_TITLE = 'Horus Yeung | Senior Full Stack Developer'

export const EMAIL = 'horusyeungg@gmail.com'

export const JOB_TITLE = 'Senior Full Stack Developer & Team Lead'

export const LOCATION = 'Vancouver, BC'

export const SOCIAL_LINKS = {
  linkedin: { label: 'LinkedIn', url: 'https://linkedin.com/in/horusyeung' },
  github: { label: 'GitHub', url: 'https://github.com/horusyeung' },
  medium: { label: 'Medium', url: 'https://medium.com/@horusyeung' },
}

const SUMMARY =
  'Senior Full Stack Developer and Team Lead with 6+ years building web and mobile products, from system design to deployment.'

/** The bio's wording differs on purpose from place to place, so each variant keeps its own text. */
export const BIO = {
  /** Home hero: the first sentence is the lead, the rest is the smaller second paragraph */
  hero: 'I led a five-person frontend team maintaining 10 web apps and two mobile apps. I use AI to plan features, write code, review changes and triage bugs. I decide what ships.',
  /** Footer, structured data and Open Graph */
  summary: SUMMARY,
  /** Default meta description */
  meta: `Horus Yeung is a senior full stack developer and team lead in ${LOCATION}, building React, Next.js and React Native products with TypeScript and AWS.`,
}
