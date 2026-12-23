export type OperonEcosystemAppId =
  | 'account'
  | 'console'
  | 'quiz'
  | 'storage'
  | 'store';

export interface OperonEcosystemApp {
  desc: string;
  host: string;
  id: OperonEcosystemAppId;
  name: string;
  url: string;
}

export const OPERON_ECOSYSTEM_APPS: readonly OperonEcosystemApp[] = [
  {
    desc: 'Agent Harness',
    host: 'operon.tuquet.com',
    id: 'console',
    name: 'Console',
    url: 'https://operon.tuquet.com',
  },
  {
    desc: 'Courses & Licenses',
    host: 'store.tuquet.com',
    id: 'store',
    name: 'Store',
    url: 'https://store.tuquet.com',
  },
  {
    desc: 'Practice Hub',
    host: 'quiz.tuquet.com',
    id: 'quiz',
    name: 'Quiz',
    url: 'https://quiz.tuquet.com',
  },
  {
    desc: 'Cloud & Sync',
    host: 'storage.tuquet.com',
    id: 'storage',
    name: 'Storage',
    url: 'https://storage.tuquet.com',
  },
  {
    desc: 'Account Center',
    host: 'account.tuquet.com',
    id: 'account',
    name: 'ID',
    url: 'https://account.tuquet.com',
  },
] as const;

export const OPERON_PORTFOLIO_URL = 'https://tuquet.com';
