import type { LocationQuery, LocationQueryValue } from 'vue-router';

import type { HubDownloadPeriod } from '../quiz-repo';

export type QuizTableSortOrder = 'asc' | 'desc';

export interface QuizTableUrlState {
  currentPage: number;
  downloadPeriod?: HubDownloadPeriod;
  filters: Record<string, string[]>;
  infiniteScroll?: boolean;
  searchQuery: string;
  sortField?: string;
  sortOrder?: QuizTableSortOrder;
}

export interface QuizTableUrlSchema {
  readonly allowlists?: Readonly<Record<string, ReadonlySet<string>>>;
  readonly defaultDownloadPeriod?: HubDownloadPeriod;
  readonly downloadPeriods?: ReadonlySet<HubDownloadPeriod>;
  /** Map from URL query key -> internal selectedFilters columnId */
  readonly filterKeyMap: Readonly<Record<string, string>>;
  readonly hasDownloadPeriod?: boolean;
  readonly managedKeys: readonly string[];
  readonly sortFields: ReadonlySet<string>;
}

const DIFFICULTY_VALUES = new Set(['easy', 'hard', 'medium']);
const SIZE_VALUES = new Set(['large', 'medium', 'small']);
const HUB_STATE_VALUES = new Set(['available', 'installed', 'update']);
const HUB_LEARNING_VALUES = new Set(['no', 'yes']);
const HUB_PERIOD_VALUES = new Set<HubDownloadPeriod>([
  'day',
  'month',
  'total',
  'week',
  'year',
]);
const LIBRARY_STATUS_VALUES = new Set([
  'due_review',
  'mastered',
  'unattempted',
]);

export const HUB_URL_FILTER_SCHEMA: QuizTableUrlSchema = {
  allowlists: {
    difficulty: DIFFICULTY_VALUES,
    learning: HUB_LEARNING_VALUES,
    size: SIZE_VALUES,
    state: HUB_STATE_VALUES,
  },
  defaultDownloadPeriod: 'week',
  downloadPeriods: HUB_PERIOD_VALUES,
  filterKeyMap: {
    category: 'category',
    difficulty: 'difficulty',
    lang: 'language',
    learning: 'learning',
    size: 'questionBucket',
    state: 'state',
    tags: 'tags',
  },
  hasDownloadPeriod: true,
  managedKeys: [
    'q',
    'category',
    'difficulty',
    'size',
    'tags',
    'state',
    'learning',
    'lang',
    'sort',
    'period',
    'page',
  ],
  sortFields: new Set([
    'category',
    'difficulty',
    'downloads',
    'questionCount',
    'state',
    'title',
    'updatedAt',
    'version',
  ]),
};

export const LIBRARY_URL_FILTER_SCHEMA: QuizTableUrlSchema = {
  allowlists: {
    difficulty: DIFFICULTY_VALUES,
    size: SIZE_VALUES,
    status: LIBRARY_STATUS_VALUES,
  },
  filterKeyMap: {
    category: 'category',
    difficulty: 'difficulty',
    size: 'questionBucket',
    source: 'source',
    status: 'status',
    tags: 'tags',
  },
  hasDownloadPeriod: false,
  managedKeys: [
    'q',
    'category',
    'difficulty',
    'size',
    'tags',
    'status',
    'source',
    'sort',
    'page',
  ],
  sortFields: new Set([
    'attemptCount',
    'category',
    'difficulty',
    'lastScorePct',
    'mistakesCount',
    'questionCount',
    'source',
    'title',
    'updatedAt',
  ]),
};

export const ALL_MANAGED_QUIZ_FILTER_KEYS: ReadonlySet<string> = new Set([
  ...HUB_URL_FILTER_SCHEMA.managedKeys,
  ...LIBRARY_URL_FILTER_SCHEMA.managedKeys,
]);

function readQueryStrings(
  raw: LocationQueryValue | LocationQueryValue[] | undefined,
): string[] {
  if (raw === undefined || raw === null) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out: string[] = [];
  for (const item of items) {
    if (typeof item === 'string') out.push(item);
  }
  return out;
}

function readSingleQueryString(
  raw: LocationQueryValue | LocationQueryValue[] | undefined,
): string {
  return readQueryStrings(raw)[0]?.trim() ?? '';
}

function normalizeMultiValues(
  values: readonly string[],
  allowlist?: ReadonlySet<string>,
): string[] {
  const unique = new Set<string>();
  for (const raw of values) {
    const normalized = raw.trim().toLowerCase();
    if (!normalized) continue;
    if (allowlist && !allowlist.has(normalized)) continue;
    unique.add(normalized);
  }
  return [...unique].toSorted((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
}

function parseMultiQueryValue(
  raw: LocationQueryValue | LocationQueryValue[] | undefined,
  allowlist?: ReadonlySet<string>,
): string[] {
  const parts = readQueryStrings(raw).flatMap((item) => item.split(','));
  return normalizeMultiValues(parts, allowlist);
}

export function parseQuizTableQuery(
  query: LocationQuery,
  schema: QuizTableUrlSchema,
): QuizTableUrlState {
  const filters: Record<string, string[]> = {};
  for (const [urlKey, columnId] of Object.entries(schema.filterKeyMap)) {
    const allowlist = schema.allowlists?.[urlKey];
    const parsed = parseMultiQueryValue(query[urlKey], allowlist);
    if (parsed.length > 0) {
      filters[columnId] = parsed;
    }
  }

  const searchQuery = readSingleQueryString(query.q);

  let sortField: string | undefined;
  let sortOrder: QuizTableSortOrder | undefined;
  const sortRaw = readSingleQueryString(query.sort);
  if (sortRaw) {
    const [field = '', order = ''] = sortRaw.split(':');
    const cleanField = field.trim();
    const cleanOrder = order.trim().toLowerCase();
    if (
      schema.sortFields.has(cleanField) &&
      (cleanOrder === 'asc' || cleanOrder === 'desc')
    ) {
      sortField = cleanField;
      sortOrder = cleanOrder;
    }
  }

  let downloadPeriod: HubDownloadPeriod | undefined;
  if (schema.hasDownloadPeriod) {
    const periodRaw = readSingleQueryString(
      query.period,
    ).toLowerCase() as HubDownloadPeriod;
    downloadPeriod =
      schema.downloadPeriods?.has(periodRaw) === true
        ? periodRaw
        : (schema.defaultDownloadPeriod ?? 'week');
  }

  const pageRaw = Number.parseInt(readSingleQueryString(query.page), 10);
  const currentPage = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  return {
    currentPage,
    ...(schema.hasDownloadPeriod ? { downloadPeriod } : {}),
    filters,
    searchQuery,
    sortField,
    sortOrder,
  };
}

export function serializeQuizTableQuery(
  state: QuizTableUrlState,
  schema: QuizTableUrlSchema,
): Record<string, string> {
  const result: Record<string, string> = {};

  const keyword = state.searchQuery.trim();
  if (keyword) {
    result.q = keyword;
  }

  for (const [urlKey, columnId] of Object.entries(schema.filterKeyMap)) {
    const allowlist = schema.allowlists?.[urlKey];
    const values = normalizeMultiValues(
      state.filters[columnId] ?? [],
      allowlist,
    );
    if (values.length > 0) {
      result[urlKey] = values.join(',');
    }
  }

  if (
    state.sortField &&
    state.sortOrder &&
    schema.sortFields.has(state.sortField)
  ) {
    result.sort = `${state.sortField}:${state.sortOrder}`;
    if (
      schema.hasDownloadPeriod &&
      state.sortField === 'downloads' &&
      state.downloadPeriod &&
      state.downloadPeriod !== (schema.defaultDownloadPeriod ?? 'week') &&
      schema.downloadPeriods?.has(state.downloadPeriod)
    ) {
      result.period = state.downloadPeriod;
    }
  }

  if (!state.infiniteScroll && state.currentPage > 1) {
    result.page = String(Math.floor(state.currentPage));
  }

  return result;
}

export function mergeManagedQuery(
  current: LocationQuery,
  next: Record<string, string>,
  managedKeys: readonly string[],
): Record<string, string | string[]> {
  const managedSet = new Set(managedKeys);
  const merged: Record<string, string | string[]> = {};

  for (const [key, raw] of Object.entries(current)) {
    if (managedSet.has(key)) continue;
    const strings = readQueryStrings(raw);
    if (strings.length === 1 && strings[0] !== undefined) {
      merged[key] = strings[0];
    } else if (strings.length > 1) {
      merged[key] = strings;
    }
  }

  for (const [key, value] of Object.entries(next)) {
    if (value !== '') {
      merged[key] = value;
    }
  }

  return merged;
}

export function stripManagedQuizQuery(
  current: LocationQuery,
  extraDropKeys: readonly string[] = [],
): Record<string, string | string[]> {
  const dropSet = new Set(extraDropKeys);
  const kept: Record<string, string | string[]> = {};
  for (const [key, raw] of Object.entries(current)) {
    if (ALL_MANAGED_QUIZ_FILTER_KEYS.has(key) || dropSet.has(key)) continue;
    const strings = readQueryStrings(raw);
    if (strings.length === 1 && strings[0] !== undefined) {
      kept[key] = strings[0];
    } else if (strings.length > 1) {
      kept[key] = strings;
    }
  }
  return kept;
}

export function serializeQuerySignature(
  query: Record<
    string,
    LocationQueryValue | LocationQueryValue[] | string | string[] | undefined
  >,
): string {
  const entries: string[] = [];
  for (const key of Object.keys(query).toSorted()) {
    const raw = query[key];
    if (raw === undefined || raw === null) continue;
    const values = Array.isArray(raw) ? raw : [raw];
    const clean = values.filter((v): v is string => typeof v === 'string');
    if (clean.length === 0) continue;
    entries.push(
      `${encodeURIComponent(key)}=${clean.map((v) => encodeURIComponent(v)).join('&')}`,
    );
  }
  return entries.join('&');
}

export function areQueriesEqual(
  a: Record<
    string,
    LocationQueryValue | LocationQueryValue[] | string | string[] | undefined
  >,
  b: Record<
    string,
    LocationQueryValue | LocationQueryValue[] | string | string[] | undefined
  >,
): boolean {
  return serializeQuerySignature(a) === serializeQuerySignature(b);
}
