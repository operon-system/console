/* cspell:ignore nguoi */
import type { TableFilterOption } from '@operon/common-ui';

import { isSafeLogo } from '@operon/quiz-core';

import { $t } from '../../locales';
import {
  KNOWN_CATEGORY_I18N_KEYS,
  KNOWN_TAG_I18N_KEYS,
} from '../../utils/hub-filter';

export type QuestionSizeBucket = 'large' | 'medium' | 'small';

export function categoryLabel(category: string): string {
  const key = KNOWN_CATEGORY_I18N_KEYS[category];
  return key ? $t(key) : category.replaceAll('-', ' ');
}

export function tagLabel(tag: string): string {
  const key = KNOWN_TAG_I18N_KEYS[tag];
  return key ? $t(key) : tag;
}

const CONTEXTUAL_TAG_EXACT_PRIORITY: Record<string, number> = {
  'core-java': 200,
  jvm: 201,
  'nguoi-moi': 300,
};

function contextualTagRank(tag: string): number {
  const lopMatch = /^lop-(\d+)$/.exec(tag);
  if (lopMatch) return Number(lopMatch[1]);
  const hskMatch = /^hsk-(\d+)$/.exec(tag);
  if (hskMatch) return 100 + Number(hskMatch[1]);
  return CONTEXTUAL_TAG_EXACT_PRIORITY[tag] ?? Number.POSITIVE_INFINITY;
}

/** Pick up to `max` priority grade/level/track tags (`lop-*`, `hsk-*`, `core-java`, `jvm`, `nguoi-moi`) for compact display beside titles. */
export function extractContextualTags(
  tags?: readonly string[],
  max = 2,
): string[] {
  if (!tags || tags.length === 0 || max <= 0) return [];
  const unique = new Set<string>();
  for (const raw of tags) {
    const normalized = raw.trim().toLowerCase();
    if (Number.isFinite(contextualTagRank(normalized))) {
      unique.add(normalized);
    }
  }
  return [...unique]
    .toSorted((a, b) => contextualTagRank(a) - contextualTagRank(b))
    .slice(0, max);
}

export function difficultyLabel(difficulty: string): string {
  if (difficulty === 'easy') return $t('quiz.aiEasy');
  if (difficulty === 'medium') return $t('quiz.aiMedium');
  if (difficulty === 'hard') return $t('quiz.aiHard');
  return difficulty;
}

export function difficultyVariant(
  difficulty: string,
): 'default' | 'outline' | 'secondary' {
  if (difficulty === 'hard') return 'default';
  if (difficulty === 'easy') return 'outline';
  return 'secondary';
}

export function questionCountBucket(count: number): QuestionSizeBucket {
  if (count <= 20) return 'small';
  if (count <= 50) return 'medium';
  return 'large';
}

export function questionBucketOptions(): TableFilterOption[] {
  return [
    { label: $t('quiz.filterSizeSmall'), value: 'small' },
    { label: $t('quiz.filterSizeMedium'), value: 'medium' },
    { label: $t('quiz.filterSizeLarge'), value: 'large' },
  ];
}

export function difficultyOptions(): TableFilterOption[] {
  return [
    { label: $t('quiz.aiEasy'), value: 'easy' },
    { label: $t('quiz.aiMedium'), value: 'medium' },
    { label: $t('quiz.aiHard'), value: 'hard' },
  ];
}

export function buildUniqueOptions(
  values: Iterable<string>,
  formatLabel: (value: string) => string = (value) => value,
): TableFilterOption[] {
  const unique = [...new Set(values)].filter(Boolean);
  unique.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return unique.map((value) => ({ label: formatLabel(value), value }));
}

export function formatShortDate(iso?: null | string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(ts);
}

const LOGO_FALLBACK_RULES: readonly { logo: string; match: RegExp }[] = [
  { logo: '/logos/postgresql.svg', match: /\b(postgresql|postgres|pg)\b/i },
  { logo: '/logos/mysql.svg', match: /\bmysql\b/i },
  { logo: '/logos/mongodb.svg', match: /\bmongodb\b/i },
  { logo: '/logos/redis.svg', match: /\bredis\b/i },
  { logo: '/logos/kafka.svg', match: /\bkafka\b/i },
  { logo: '/logos/rabbitmq.svg', match: /\brabbitmq\b/i },
  { logo: '/logos/websocket.svg', match: /\b(websocket|socket)\b/i },
  { logo: '/logos/docker.svg', match: /\bdocker\b/i },
  { logo: '/logos/kubernetes.svg', match: /\b(kubernetes|k8s)\b/i },
  { logo: '/logos/linux.svg', match: /\blinux\b/i },
  { logo: '/logos/nginx.svg', match: /\bnginx\b/i },
  { logo: '/logos/spring.svg', match: /\bspring\b/i },
  { logo: '/logos/react.svg', match: /\breact\b/i },
  { logo: '/logos/vue.svg', match: /\bvue\b/i },
  { logo: '/logos/graphql.svg', match: /\bgraphql\b/i },
  { logo: '/logos/git.svg', match: /\bgit\b/i },
  { logo: '/logos/java.svg', match: /\bjava\b/i },
  { logo: '/logos/python.svg', match: /\b(python|py)\b/i },
  { logo: '/logos/rust.svg', match: /\brust\b/i },
  {
    logo: '/logos/nodejs.svg',
    match: /\b(node|nodejs|node-js|javascript|typescript)\b/i,
  },
  { logo: '/logos/math.svg', match: /\b(toan|math)\b/i },
  {
    logo: '/logos/vietnamese.svg',
    match: /\b(tap-lam-van|tieng-viet|vietnamese)\b/i,
  },
  {
    logo: '/logos/chinese.svg',
    match: /\b(tieng-trung|chinese|hsk|pinyin)\b/i,
  },
];

export type QuizLogoGroup = 'language' | 'life' | 'school' | 'tech';

export interface QuizLogoPreset {
  group: QuizLogoGroup;
  labelKey: string;
  src: string;
}

export const QUIZ_LOGO_PRESETS: readonly QuizLogoPreset[] = [
  // School subjects (10)
  { group: 'school', labelKey: 'quiz.logoMath', src: '/logos/math.svg' },
  { group: 'school', labelKey: 'quiz.logoPhysics', src: '/logos/physics.svg' },
  {
    group: 'school',
    labelKey: 'quiz.logoChemistry',
    src: '/logos/chemistry.svg',
  },
  { group: 'school', labelKey: 'quiz.logoBiology', src: '/logos/biology.svg' },
  { group: 'school', labelKey: 'quiz.logoScience', src: '/logos/science.svg' },
  {
    group: 'school',
    labelKey: 'quiz.logoLiterature',
    src: '/logos/literature.svg',
  },
  { group: 'school', labelKey: 'quiz.logoHistory', src: '/logos/history.svg' },
  {
    group: 'school',
    labelKey: 'quiz.logoGeography',
    src: '/logos/geography.svg',
  },
  { group: 'school', labelKey: 'quiz.logoCivic', src: '/logos/civic.svg' },
  { group: 'school', labelKey: 'quiz.logoMusic', src: '/logos/music.svg' },
  // Languages (6)
  {
    group: 'language',
    labelKey: 'quiz.logoVietnamese',
    src: '/logos/vietnamese.svg',
  },
  {
    group: 'language',
    labelKey: 'quiz.logoEnglish',
    src: '/logos/english.svg',
  },
  {
    group: 'language',
    labelKey: 'quiz.logoChinese',
    src: '/logos/chinese.svg',
  },
  {
    group: 'language',
    labelKey: 'quiz.logoJapanese',
    src: '/logos/japanese.svg',
  },
  { group: 'language', labelKey: 'quiz.logoKorean', src: '/logos/korean.svg' },
  { group: 'language', labelKey: 'quiz.logoFrench', src: '/logos/french.svg' },
  // Tech & Dev (28)
  {
    group: 'tech',
    labelKey: 'quiz.logoPostgresql',
    src: '/logos/postgresql.svg',
  },
  { group: 'tech', labelKey: 'quiz.logoRedis', src: '/logos/redis.svg' },
  { group: 'tech', labelKey: 'quiz.logoKafka', src: '/logos/kafka.svg' },
  { group: 'tech', labelKey: 'quiz.logoRabbitmq', src: '/logos/rabbitmq.svg' },
  {
    group: 'tech',
    labelKey: 'quiz.logoWebsocket',
    src: '/logos/websocket.svg',
  },
  { group: 'tech', labelKey: 'quiz.logoMysql', src: '/logos/mysql.svg' },
  { group: 'tech', labelKey: 'quiz.logoMongodb', src: '/logos/mongodb.svg' },
  { group: 'tech', labelKey: 'quiz.logoDocker', src: '/logos/docker.svg' },
  {
    group: 'tech',
    labelKey: 'quiz.logoKubernetes',
    src: '/logos/kubernetes.svg',
  },
  { group: 'tech', labelKey: 'quiz.logoLinux', src: '/logos/linux.svg' },
  { group: 'tech', labelKey: 'quiz.logoNginx', src: '/logos/nginx.svg' },
  { group: 'tech', labelKey: 'quiz.logoSpring', src: '/logos/spring.svg' },
  { group: 'tech', labelKey: 'quiz.logoReact', src: '/logos/react.svg' },
  { group: 'tech', labelKey: 'quiz.logoVue', src: '/logos/vue.svg' },
  { group: 'tech', labelKey: 'quiz.logoGraphql', src: '/logos/graphql.svg' },
  { group: 'tech', labelKey: 'quiz.logoGit', src: '/logos/git.svg' },
  { group: 'tech', labelKey: 'quiz.logoCode', src: '/logos/code.svg' },
  { group: 'tech', labelKey: 'quiz.logoJava', src: '/logos/java.svg' },
  { group: 'tech', labelKey: 'quiz.logoPython', src: '/logos/python.svg' },
  { group: 'tech', labelKey: 'quiz.logoRust', src: '/logos/rust.svg' },
  { group: 'tech', labelKey: 'quiz.logoNodejs', src: '/logos/nodejs.svg' },
  {
    group: 'tech',
    labelKey: 'quiz.logoTypescript',
    src: '/logos/typescript.svg',
  },
  { group: 'tech', labelKey: 'quiz.logoGo', src: '/logos/go.svg' },
  { group: 'tech', labelKey: 'quiz.logoDatabase', src: '/logos/database.svg' },
  { group: 'tech', labelKey: 'quiz.logoWeb', src: '/logos/web.svg' },
  { group: 'tech', labelKey: 'quiz.logoCloud', src: '/logos/cloud.svg' },
  { group: 'tech', labelKey: 'quiz.logoSecurity', src: '/logos/security.svg' },
  { group: 'tech', labelKey: 'quiz.logoAi', src: '/logos/ai.svg' },
  // Skills, Life & Fun (12)
  { group: 'life', labelKey: 'quiz.logoGeneral', src: '/logos/general.svg' },
  { group: 'life', labelKey: 'quiz.logoBusiness', src: '/logos/business.svg' },
  {
    group: 'life',
    labelKey: 'quiz.logoMarketing',
    src: '/logos/marketing.svg',
  },
  { group: 'life', labelKey: 'quiz.logoDesign', src: '/logos/design.svg' },
  { group: 'life', labelKey: 'quiz.logoMedical', src: '/logos/medical.svg' },
  { group: 'life', labelKey: 'quiz.logoDriving', src: '/logos/driving.svg' },
  { group: 'life', labelKey: 'quiz.logoSports', src: '/logos/sports.svg' },
  { group: 'life', labelKey: 'quiz.logoCooking', src: '/logos/cooking.svg' },
  { group: 'life', labelKey: 'quiz.logoTravel', src: '/logos/travel.svg' },
  { group: 'life', labelKey: 'quiz.logoExam', src: '/logos/exam.svg' },
  {
    group: 'life',
    labelKey: 'quiz.logoFlashcard',
    src: '/logos/flashcard.svg',
  },
  { group: 'life', labelKey: 'quiz.logoTrophy', src: '/logos/trophy.svg' },
];

/** Returns an XSS-safe logo URL from pack metadata or falls back to a bundled topic SVG logo. */
export function resolvePackLogo(pack: {
  category?: string;
  logo?: null | string;
  tags?: readonly string[];
}): null | string {
  const raw = pack.logo?.trim() ?? '';
  if (raw && isSafeLogo(raw)) return raw;
  const tokens = [pack.category ?? '', ...(pack.tags ?? [])].join(' ');
  for (const rule of LOGO_FALLBACK_RULES) {
    if (rule.match.test(tokens)) return rule.logo;
  }
  return null;
}
