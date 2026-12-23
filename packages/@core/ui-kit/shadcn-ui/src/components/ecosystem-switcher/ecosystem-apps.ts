export type OperonEcosystemAppId = 'browser' | 'quiz' | 'store';

export interface OperonEcosystemApp {
  desc: string;
  host: string;
  id: OperonEcosystemAppId;
  name: string;
  url: string;
}

export const OPERON_ECOSYSTEM_APPS: readonly OperonEcosystemApp[] = [
  {
    desc: 'Local Automation',
    host: 'operon.tuquet.com',
    id: 'browser',
    name: 'Browser',
    url: 'https://operon.tuquet.com/browser',
  },
  {
    desc: 'Practice Studio',
    host: 'quiz.tuquet.com',
    id: 'quiz',
    name: 'Quiz',
    url: 'https://quiz.tuquet.com',
  },
  {
    desc: 'Courses & Licenses',
    host: 'store.tuquet.com',
    id: 'store',
    name: 'Store',
    url: 'https://store.tuquet.com',
  },
] as const;

export const OPERON_PORTFOLIO_URL = 'https://tuquet.com';
