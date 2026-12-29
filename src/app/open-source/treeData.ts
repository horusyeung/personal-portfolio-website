/** Which part of the code each size of a tree stands for. It says nothing about maturity. */
export const TREE_SIZES = ['Seed', 'Sapling', 'Tree']

export type SourceExample = {
  name: string
  summary: string
  /** Path and lines at the tree's revision. */
  file: string
}

export type RepositoryTree = {
  /** The project's name in src/content/projects.ts */
  slug: string
  label: string
  plant: 'oak' | 'cherry' | 'maple' | 'fir'
  /** The size it starts at. */
  size: number
  /** Every link stays on one public commit, so the lines keep matching the text. */
  revision: string
  /** One for each size. */
  examples: [SourceExample, SourceExample, SourceExample]
}

export const repositoryTrees: RepositoryTree[] = [
  {
    slug: 'project-structures',
    label: 'Guides',
    plant: 'oak',
    size: 2,
    revision: 'dcc37d40d6a5c837bc47b3d6fa6f32380ecf9df3',
    examples: [
      {
        name: 'Layouts',
        summary: 'Six guides cover web, mobile, API and monorepo layouts.',
        file: 'README.md#templates',
      },
      {
        name: 'CI',
        summary: 'The sample workflow runs quality checks on two versions of Node.js.',
        file: 'configs/.github/workflows/ci.yml#L9-L16',
      },
      {
        name: 'Types',
        summary:
          'The shared TypeScript settings enable strict mode and check for missing values when reading by index.',
        file: 'configs/tsconfig.base.json#L8-L12',
      },
    ],
  },
  {
    slug: 'personal-portfolio-website',
    label: 'This site',
    plant: 'cherry',
    size: 1,
    revision: 'd3eb001434201405d761cc3261d2320d1e98fd50',
    examples: [
      {
        name: 'Menu',
        summary: 'The compact and desktop menus share the same four page links.',
        file: 'src/components/Navbar.tsx#L10-L15',
      },
      {
        name: 'Theme',
        summary: 'Each theme defines its own colors for links, labels and backgrounds.',
        file: 'src/lib/theme.ts#L25-L79',
      },
      {
        name: 'Test',
        summary:
          'A browser test checks the mobile menu with the keyboard, Escape and outside clicks.',
        file: 'e2e/navbar-mobile.spec.ts#L63-L83',
      },
    ],
  },
  {
    slug: 'react-native-starter',
    label: 'Mobile',
    plant: 'maple',
    size: 0,
    revision: 'f21cd8176eff4f85069ffba3f9638c1b80649965',
    examples: [
      {
        name: 'Tabs',
        summary: 'React Navigation connects Home, Profile and Settings in the bottom tab bar.',
        file: 'src/navigation/MainTabs.tsx#L32-L52',
      },
      {
        name: 'Button',
        summary: 'A loading button disables itself and shows a spinner.',
        file: 'src/components/Button.tsx#L33-L52',
      },
      {
        name: 'Spacing',
        summary: 'The layout draws from six spacing values, from 4 to 48.',
        file: 'src/theme/index.ts#L18-L25',
      },
    ],
  },
  {
    slug: 'nextjs-nestjs-fullstack-starter',
    label: 'Full-stack',
    plant: 'fir',
    size: 1,
    revision: '93f79ef75d70b447b0d47b396b8b0d759d6c1954',
    examples: [
      {
        name: 'Health',
        summary: 'The API test checks status, timestamp and uptime in a health response.',
        file: 'packages/api/src/health/health.controller.spec.ts#L15-L22',
      },
      {
        name: 'Database',
        summary: 'Prisma gives each user a unique email and stores timestamps.',
        file: 'packages/database/prisma/schema.prisma#L5-L18',
      },
      {
        name: 'Docker',
        summary: 'Docker Compose checks when PostgreSQL is ready.',
        file: 'docker/docker-compose.yml#L12-L18',
      },
    ],
  },
]

export const sourceUrl = ({ slug, revision }: RepositoryTree, { file }: SourceExample) =>
  `https://github.com/horusyeung/${slug}/blob/${revision}/${file}`

/** `configs/tsconfig.base.json#L8-L12` → `tsconfig.base.json` */
export const fileName = ({ file }: SourceExample) => file.split('#')[0].split('/').pop()!
