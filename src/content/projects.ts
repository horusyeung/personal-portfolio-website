export type GithubProject = {
  name: string
  description: string
  tags: string[]
  status: 'Live'
  /** The public repository. Without one, the card and its sheet show no link. */
  url?: string
  /** An article about the project, for its sheet. */
  article?: string
  /** The picture on its card. */
  plant: { label: string; color: string; leafAngle: number }
}

export const githubProjects: GithubProject[] = [
  {
    name: 'project-structures',
    description:
      'Guides for organizing Next.js, Nest.js and React Native projects, with conventions for testing and working in a monorepo.',
    tags: ['reactjs', 'nextjs', 'react-native', 'expo', 'turborepo'],
    url: 'https://github.com/horusyeung/project-structures',
    status: 'Live',
    plant: { label: 'Guide', color: '#4eab79', leafAngle: 26 },
  },
  {
    name: 'personal-portfolio-website',
    description:
      'The source for this site, built with Next.js 16, React 19 and MUI 9, with GSAP animations, dark mode and Playwright end-to-end tests.',
    tags: ['nextjs', 'reactjs', 'material-ui'],
    url: 'https://github.com/horusyeung/personal-portfolio-website',
    status: 'Live',
    plant: { label: 'Live site', color: '#508cd8', leafAngle: 50 },
  },
  {
    name: 'react-native-starter',
    description:
      'A React Native starter built with Expo, TypeScript, React Navigation and Redux Toolkit.',
    tags: ['react-native', 'expo', 'redux-toolkit', 'react-navigation'],
    url: 'https://github.com/horusyeung/react-native-starter',
    status: 'Live',
    plant: { label: 'Starter', color: '#079994', leafAngle: 37 },
  },
  {
    name: 'nextjs-nestjs-fullstack-starter',
    description:
      'A Next.js frontend and a Nest.js API with a health check, a Prisma schema and PostgreSQL running in Docker.',
    tags: ['nextjs', 'nestjs', 'postgresql', 'prisma', 'docker'],
    url: 'https://github.com/horusyeung/nextjs-nestjs-fullstack-starter',
    status: 'Live',
    plant: { label: 'Starter', color: '#b18349', leafAngle: 63 },
  },
]
