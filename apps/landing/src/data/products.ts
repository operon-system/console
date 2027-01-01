import { OPERON_ECOSYSTEM_URLS } from '@operon/constants';

export type OperonProductId = 'browser' | 'quiz';

export interface OperonProductManifest {
  distribution: 'desktop-cli' | 'web-pwa';
  externalAppUrl?: string;
  i18n: {
    badgeKey: string;
    ctaLabelKey: string;
    distributionKey: string;
    nameKey: string;
    pillarKeys: [string, string, string];
    seoDescriptionKey: string;
    seoTitleKey: string;
    summaryKey: string;
    taglineKey: string;
  };
  iconKey: OperonProductId;
  id: OperonProductId;
  ogImageAlt: string;
  ogImagePath: string;
  routePath: '/browser' | '/quiz';
  schema: {
    applicationCategory: 'DeveloperApplication' | 'EducationalApplication';
    featureList: string[];
    inLanguage: string[];
    operatingSystem: string;
    type: 'SoftwareApplication' | 'WebApplication';
  };
  staticLocale: 'en-US' | 'vi-VN';
  status: 'ga';
}

export const SITE_ORIGIN = OPERON_ECOSYSTEM_URLS.landing;

export const EXTERNAL_URLS = {
  docs: OPERON_ECOSYSTEM_URLS.docs,
  github: OPERON_ECOSYSTEM_URLS.github,
  quizApp: OPERON_ECOSYSTEM_URLS.quiz,
  releases: OPERON_ECOSYSTEM_URLS.releases,
} as const;

export const RELEASE_DOWNLOAD_BASE = `${EXTERNAL_URLS.releases}/latest/download`;

export const INSTALL_COMMANDS = {
  unix: 'git clone https://github.com/operon-system/operon.git && cd operon && cargo run --bin operon -- setup',
  windows: `irm ${RELEASE_DOWNLOAD_BASE}/install.ps1 | iex`,
} as const;

export const OPERON_PRODUCTS: readonly OperonProductManifest[] = [
  {
    distribution: 'desktop-cli',
    i18n: {
      badgeKey: 'landing.heroBadge',
      ctaLabelKey: 'landing.homeBrowserCta',
      distributionKey: 'landing.productDistDesktopCli',
      nameKey: 'landing.productBrowserName',
      pillarKeys: [
        'landing.heroPillar1',
        'landing.heroPillar2',
        'landing.heroPillar3',
      ],
      seoDescriptionKey: 'landing.seoBrowserDesc',
      seoTitleKey: 'landing.seoBrowserTitle',
      summaryKey: 'landing.productBrowserSummary',
      taglineKey: 'landing.productBrowserTagline',
    },
    iconKey: 'browser',
    id: 'browser',
    ogImageAlt: 'Browser: Local-first automation with approval gates',
    ogImagePath: '/og-image.png',
    routePath: '/browser',
    schema: {
      applicationCategory: 'DeveloperApplication',
      featureList: [
        'Multi-workspace Chromium profiles',
        'Fail-closed proxies',
        'Self-healing DevTools MCP workflows',
        'AES-256 local secrets',
        'Local approval gates',
      ],
      inLanguage: ['en', 'vi'],
      operatingSystem: 'Windows, macOS, Linux',
      type: 'SoftwareApplication',
    },
    staticLocale: 'en-US',
    status: 'ga',
  },
  {
    distribution: 'web-pwa',
    externalAppUrl: EXTERNAL_URLS.quizApp,
    i18n: {
      badgeKey: 'landing.quizHeroBadge',
      ctaLabelKey: 'landing.homeQuizCta',
      distributionKey: 'landing.productDistWebPwa',
      nameKey: 'landing.productQuizName',
      pillarKeys: [
        'landing.quizPillar1',
        'landing.quizPillar2',
        'landing.quizPillar3',
      ],
      seoDescriptionKey: 'landing.seoQuizDesc',
      seoTitleKey: 'landing.seoQuizTitle',
      summaryKey: 'landing.productQuizSummary',
      taglineKey: 'landing.productQuizTagline',
    },
    iconKey: 'quiz',
    id: 'quiz',
    ogImageAlt:
      'Quiz: Offline-first quiz studio for Math, Vietnamese, Chinese, and Java',
    ogImagePath: '/og-quiz.png',
    routePath: '/quiz',
    schema: {
      applicationCategory: 'EducationalApplication',
      featureList: [
        '44 built-in packs for Math grades 1/7/9, Vietnamese, HSK 1-3 Chinese, and Java',
        '100% offline IndexedDB storage and PWA install',
        'Vietnamese and Chinese read-aloud via Web Speech API',
        'Quick 20/30/40 question sessions and wrong-answer review',
        'CSV/JSON import, HTTPS backup restore, QR share links, and printable sheets',
      ],
      inLanguage: ['vi', 'en'],
      operatingSystem: 'Web, Windows, macOS, Linux, Android, iOS',
      type: 'WebApplication',
    },
    staticLocale: 'vi-VN',
    status: 'ga',
  },
] as const;

export function getProductById(id: OperonProductId): OperonProductManifest {
  const match = OPERON_PRODUCTS.find((product) => product.id === id);
  if (!match) {
    throw new Error(`Unknown Operon product id: ${id}`);
  }
  return match;
}
