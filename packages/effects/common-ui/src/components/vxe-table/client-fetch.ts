import type {
  VxePageFetchParams,
  VxePageFetchResult,
} from './use-operon-vxe-table';

export interface ClientVxeFetcherOptions<TRow> {
  /** Maps filter columnId -> extractor returning one or more facet values for a row. */
  facetExtractors?: Record<
    string,
    (row: TRow) => string | string[] | undefined
  >;
  /** Optional cache epoch (e.g. active locale) that invalidates cached filter results. */
  getCacheVersion?: () => string;
  /** Returns the current unpaginated list of rows. */
  getSource: () => readonly TRow[];
  /** Optional keyword predicate checked before facet filtering and slicing. */
  matchesKeyword?: (row: TRow, normalizedKeyword: string) => boolean;
  /**
   * Optional pre-tokenized predicate invoked with whitespace-split normalized
   * query tokens (parsed once per query instead of once per row).
   */
  matchesTokens?: (row: TRow, tokens: readonly string[]) => boolean;
  /** Optional keyword normalizer (e.g. diacritic stripping) used for cache keys and predicates. */
  normalizeKeyword?: (raw: string) => string;
  /** Optional sort value extractors keyed by column field. */
  sortExtractors?: Record<string, (row: TRow) => number | string | undefined>;
}

const MAX_FILTER_CACHE_ENTRIES = 20;

interface CachedFilterEntry<TRow> {
  facetCounts: Record<string, Map<string, number>>;
  filtered: TRow[];
}

function normalizeFacetValues(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  if (typeof raw === 'string') return raw ? [raw] : [];
  const unique: string[] = [];
  for (const val of raw) {
    if (val && !unique.includes(val)) {
      unique.push(val);
    }
  }
  return unique;
}

function compareSortValues(
  a: number | string | undefined,
  b: number | string | undefined,
): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

export type ClientVxeFetchAll<TRow> = (
  params: Omit<VxePageFetchParams, 'page' | 'pageSize'>,
) => Promise<TRow[]>;

const clientVxeFetchAllRegistry = new WeakMap<
  (...args: any[]) => any,
  ClientVxeFetchAll<any>
>();

/**
 * Resolves the full-dataset resolver attached by `createClientVxeFetcher`,
 * enabling "Select all" to select every matching row in RAM even when
 * pagination or infinite scroll only displays a slice.
 */
export function resolveClientVxeFetchAll<TRow>(
  fetchPage: (params: VxePageFetchParams) => Promise<VxePageFetchResult<TRow>>,
): ClientVxeFetchAll<TRow> | undefined {
  return clientVxeFetchAllRegistry.get(fetchPage) as
    | ClientVxeFetchAll<TRow>
    | undefined;
}

/**
 * Creates a client-side `fetchPage` handler for `useOperonVxeTable` that applies
 * keyword search, multi-facet filtering, cross-filtered facet counts, and slicing.
 */
export function createClientVxeFetcher<TRow>(
  options: ClientVxeFetcherOptions<TRow>,
) {
  let cachedSource: null | readonly TRow[] = null;
  let cachedVersion = '';
  const filterCache = new Map<string, CachedFilterEntry<TRow>>();

  function evaluateFiltered(
    params: Omit<
      VxePageFetchParams,
      'page' | 'pageSize' | 'sortBy' | 'sortOrder'
    >,
    includeFacetCounts: boolean,
  ) {
    const source = options.getSource();
    const version = options.getCacheVersion?.() ?? '';
    if (source !== cachedSource || version !== cachedVersion) {
      filterCache.clear();
      cachedSource = source;
      cachedVersion = version;
    }

    const keyword = options.normalizeKeyword
      ? options.normalizeKeyword(params.keyword)
      : params.keyword.trim().toLowerCase();
    const activeFilters = Object.entries(params.filters)
      .filter(([, values]) => values.length > 0)
      .toSorted(([a], [b]) => a.localeCompare(b));
    const filtersKey = JSON.stringify(activeFilters);
    const cacheKey = `${keyword}\u0000${filtersKey}`;

    const cached = filterCache.get(cacheKey);
    if (
      cached &&
      (!includeFacetCounts ||
        Object.keys(cached.facetCounts).length > 0 ||
        Object.keys(options.facetExtractors ?? {}).length === 0)
    ) {
      // Refresh LRU recency on hit.
      filterCache.delete(cacheKey);
      filterCache.set(cacheKey, cached);
      return cached;
    }

    const matchesTokens = options.matchesTokens;
    const matchesKeyword = options.matchesKeyword;
    let keywordMatched: readonly TRow[] = source;
    if (keyword) {
      if (matchesTokens) {
        const tokens = [...new Set(keyword.split(/\s+/).filter(Boolean))];
        keywordMatched =
          tokens.length > 0
            ? source.filter((row) => matchesTokens(row, tokens))
            : source;
      } else if (matchesKeyword) {
        keywordMatched = source.filter((row) => matchesKeyword(row, keyword));
      }
    }

    const extractors = options.facetExtractors ?? {};

    const matchesFilters = (row: TRow, excludeKey?: string): boolean => {
      for (const [key, values] of activeFilters) {
        if (key === excludeKey) continue;
        const extractor = extractors[key];
        if (!extractor) continue;
        const actuals = normalizeFacetValues(extractor(row));
        if (actuals.length === 0 || !actuals.some((v) => values.includes(v))) {
          return false;
        }
      }
      return true;
    };

    const facetCounts: Record<string, Map<string, number>> = {};
    if (includeFacetCounts) {
      for (const [facetKey, extractor] of Object.entries(extractors)) {
        const counts = new Map<string, number>();
        for (const row of keywordMatched) {
          if (!matchesFilters(row, facetKey)) continue;
          const vals = normalizeFacetValues(extractor(row));
          for (const val of vals) {
            counts.set(val, (counts.get(val) ?? 0) + 1);
          }
        }
        facetCounts[facetKey] = counts;
      }
    }

    const filtered = keywordMatched.filter((row) => matchesFilters(row));
    if (includeFacetCounts) {
      if (filterCache.size >= MAX_FILTER_CACHE_ENTRIES) {
        const oldestKey = filterCache.keys().next().value;
        if (oldestKey !== undefined) filterCache.delete(oldestKey);
      }
      filterCache.set(cacheKey, { facetCounts, filtered });
    }
    return { facetCounts, filtered };
  }

  function evaluateQuery(
    params: Omit<VxePageFetchParams, 'page' | 'pageSize'>,
    includeFacetCounts: boolean,
  ) {
    const { facetCounts, filtered } = evaluateFiltered(
      params,
      includeFacetCounts,
    );
    const sortBy = params.sortBy;
    const sortOrder = params.sortOrder;
    const sorted =
      sortBy && sortOrder
        ? filtered.toSorted((a, b) => {
            const extractor = options.sortExtractors?.[sortBy];
            const valA = extractor
              ? extractor(a)
              : ((a as Record<string, unknown>)[sortBy] as
                  | number
                  | string
                  | undefined);
            const valB = extractor
              ? extractor(b)
              : ((b as Record<string, unknown>)[sortBy] as
                  | number
                  | string
                  | undefined);
            const cmp = compareSortValues(valA, valB);
            return sortOrder === 'desc' ? -cmp : cmp;
          })
        : filtered;

    return { facetCounts, sorted };
  }

  const fetchPage = async (
    params: VxePageFetchParams,
  ): Promise<VxePageFetchResult<TRow>> => {
    const { facetCounts, sorted } = evaluateQuery(params, true);

    const safePageSize = Math.max(1, params.pageSize);
    const totalPages = Math.max(1, Math.ceil(sorted.length / safePageSize));
    const safePage = Math.min(Math.max(1, params.page), totalPages);
    const start = (safePage - 1) * safePageSize;
    return {
      facetCounts,
      items: sorted.slice(start, start + safePageSize),
      total: sorted.length,
    };
  };

  clientVxeFetchAllRegistry.set(fetchPage, async (params) => {
    const { sorted } = evaluateQuery(params, false);
    return [...sorted];
  });

  return fetchPage;
}
