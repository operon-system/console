import type { TableFilterOption } from '@operon/common-ui';

import { onBeforeUnmount, onMounted, ref } from 'vue';

import { $t } from '../../locales';
import {
  KNOWN_CATEGORY_I18N_KEYS,
  KNOWN_TAG_I18N_KEYS,
  normalizeSearchText,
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

export function matchesDiacriticFreeTokens(
  haystackParts: readonly string[],
  rawKeyword: string,
): boolean {
  const tokens = normalizeSearchText(rawKeyword).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(haystackParts.join(' '));
  return tokens.every((token) => haystack.includes(token));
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

const SAFE_LOCAL_LOGO_RE = /^\/logos\/[a-z0-9-]+\.svg$/;
const SAFE_DATA_LOGO_RE = /^data:image\/(svg\+xml|png|webp)[;,]/i;
const UNSAFE_SVG_RE =
  /<script\b|<foreignobject\b|\bon[a-z]+\s*=|javascript:|vbscript:/i;

function isSafeLogo(raw: string): boolean {
  if (SAFE_LOCAL_LOGO_RE.test(raw)) return true;
  if (!SAFE_DATA_LOGO_RE.test(raw)) return false;
  if (!/^data:image\/svg\+xml/i.test(raw)) return true;
  const commaIdx = raw.indexOf(',');
  if (commaIdx === -1) return false;
  const meta = raw.slice(0, commaIdx);
  const body = raw.slice(commaIdx + 1);
  try {
    const decoded = /;base64$/i.test(meta)
      ? atob(body)
      : decodeURIComponent(body);
    return !UNSAFE_SVG_RE.test(decoded);
  } catch {
    return false;
  }
}

const LOGO_FALLBACK_RULES: readonly { logo: string; match: RegExp }[] = [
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

/** Reactive media query helper without adding external packages. Defaults to >= 1024px so iPad portrait uses the 2-column card grid instead of a horizontally scrolled table. */
export function useIsDesktopOrTablet(query = '(min-width: 1024px)') {
  const matches = ref(
    globalThis.window !== undefined && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : true,
  );

  let mql: MediaQueryList | null = null;
  const handleChange = (event: MediaQueryListEvent) => {
    matches.value = event.matches;
  };

  onMounted(() => {
    if (
      globalThis.window === undefined ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    mql = window.matchMedia(query);
    matches.value = mql.matches;
    mql.addEventListener('change', handleChange);
  });

  onBeforeUnmount(() => {
    mql?.removeEventListener('change', handleChange);
  });

  return matches;
}
