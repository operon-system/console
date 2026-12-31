/**
 * Canonical Operon ecosystem product IDs and URLs (single source of truth).
 * UI primitives under `@operon-core/*` must receive these values via props.
 */
export const OPERON_ECOSYSTEM_APP_ID = {
  BROWSER: 'browser',
  QUIZ: 'quiz',
  STORE: 'store',
} as const;

export type OperonEcosystemAppId =
  (typeof OPERON_ECOSYSTEM_APP_ID)[keyof typeof OPERON_ECOSYSTEM_APP_ID];

export interface OperonEcosystemApp {
  desc: string;
  host: string;
  id: OperonEcosystemAppId;
  name: string;
  url: string;
}

export const OPERON_ECOSYSTEM_URLS = {
  browser: 'https://browser.tuquet.com',
  docs: 'https://docs.tuquet.com',
  github: 'https://github.com/operon-system/operon',
  landing: 'https://operon.tuquet.com',
  portfolio: 'https://tuquet.com',
  quiz: 'https://quiz.tuquet.com',
  releases: 'https://github.com/operon-system/operon/releases',
  store: 'https://store.tuquet.com',
} as const;

export const OPERON_PORTFOLIO_URL = OPERON_ECOSYSTEM_URLS.portfolio;

export const OPERON_ECOSYSTEM_APPS: readonly OperonEcosystemApp[] = [
  {
    desc: 'Local Automation',
    host: 'browser.tuquet.com',
    id: OPERON_ECOSYSTEM_APP_ID.BROWSER,
    name: 'Browser',
    url: OPERON_ECOSYSTEM_URLS.browser,
  },
  {
    desc: 'Practice Studio',
    host: 'quiz.tuquet.com',
    id: OPERON_ECOSYSTEM_APP_ID.QUIZ,
    name: 'Quiz',
    url: OPERON_ECOSYSTEM_URLS.quiz,
  },
  {
    desc: 'Courses & Licenses',
    host: 'store.tuquet.com',
    id: OPERON_ECOSYSTEM_APP_ID.STORE,
    name: 'Store',
    url: OPERON_ECOSYSTEM_URLS.store,
  },
] as const;
