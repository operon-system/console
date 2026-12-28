import type { Ref } from 'vue';
import type { LocationQuery } from 'vue-router';

import type { HubDownloadPeriod } from '../quiz-repo';
import type {
  QuizTableSortOrder,
  QuizTableUrlSchema,
  QuizTableUrlState,
} from '../utils/table-url-sync';

import { onBeforeUnmount, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import {
  areQueriesEqual,
  mergeManagedQuery,
  parseQuizTableQuery,
  serializeQuerySignature,
  serializeQuizTableQuery,
} from '../utils/table-url-sync';

export interface QuizTableSyncTarget {
  currentPage: Ref<number>;
  infiniteScroll: Ref<boolean>;
  searchQuery: Ref<string>;
  selectedFilters: Record<string, string[]>;
  silentRefresh: (resetPage?: boolean) => Promise<void>;
  sortField: Ref<string | undefined>;
  sortOrder: Ref<QuizTableSortOrder | undefined>;
}

export interface UseQuizTableUrlSyncOptions {
  active: Ref<boolean>;
  debounceMs?: number;
  downloadPeriod?: Ref<HubDownloadPeriod>;
  matchRouteNames: readonly string[];
  onQueryChange?: (query: Record<string, string>) => void;
  routeName: string;
  schema: QuizTableUrlSchema;
  table: QuizTableSyncTarget;
}

export function useQuizTableUrlSync(options: UseQuizTableUrlSyncOptions) {
  const route = useRoute();
  const router = useRouter();
  const debounceMs = options.debounceMs ?? 250;
  const managedColumnIds = Object.values(options.schema.filterKeyMap);

  let lastSyncedSignature = '';
  let applyingFromUrl = false;
  let searchTimer: null | ReturnType<typeof setTimeout> = null;

  function readCurrentState(): QuizTableUrlState {
    return {
      currentPage: options.table.currentPage.value,
      downloadPeriod: options.downloadPeriod?.value,
      filters: options.table.selectedFilters,
      infiniteScroll: options.table.infiniteScroll.value,
      searchQuery: options.table.searchQuery.value,
      sortField: options.table.sortField.value,
      sortOrder: options.table.sortOrder.value,
    };
  }

  function applyStateToTable(parsed: QuizTableUrlState) {
    applyingFromUrl = true;
    try {
      options.table.searchQuery.value = parsed.searchQuery;
      for (const columnId of managedColumnIds) {
        options.table.selectedFilters[columnId] = parsed.filters[columnId]
          ? [...parsed.filters[columnId]]
          : [];
      }
      options.table.sortField.value = parsed.sortField;
      options.table.sortOrder.value = parsed.sortOrder;
      if (options.downloadPeriod && parsed.downloadPeriod) {
        options.downloadPeriod.value = parsed.downloadPeriod;
      }
      options.table.currentPage.value = options.table.infiniteScroll.value
        ? 1
        : parsed.currentPage;
    } finally {
      applyingFromUrl = false;
    }
  }

  function isMatchingRoute(): boolean {
    return (
      typeof route.name === 'string' &&
      options.matchRouteNames.includes(route.name)
    );
  }

  function serializeManagedSnapshot(): Record<string, string> {
    return serializeQuizTableQuery(readCurrentState(), options.schema);
  }

  function cancelSearchTimer() {
    if (searchTimer !== null) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
  }

  function syncStateToUrl() {
    if (applyingFromUrl) return;
    const nextManaged = serializeManagedSnapshot();
    options.onQueryChange?.(nextManaged);
    if (!options.active.value || !isMatchingRoute()) return;
    if (route.name !== options.routeName) return;

    const merged = mergeManagedQuery(
      route.query,
      nextManaged,
      options.schema.managedKeys,
    );
    const nextSig = serializeQuerySignature(merged);
    if (
      nextSig === lastSyncedSignature ||
      areQueriesEqual(route.query, merged)
    ) {
      lastSyncedSignature = serializeQuerySignature(route.query);
      return;
    }
    lastSyncedSignature = nextSig;
    if (router.hasRoute(options.routeName)) {
      void router.replace({ name: options.routeName, query: merged });
    }
  }

  function hydrateFromQuery(query: LocationQuery, triggerRefresh: boolean) {
    const parsed = parseQuizTableQuery(query, options.schema);
    applyStateToTable(parsed);
    const canonical = serializeQuizTableQuery(parsed, options.schema);
    options.onQueryChange?.(canonical);
    lastSyncedSignature = serializeQuerySignature(query);
    if (triggerRefresh) {
      void options.table.silentRefresh(false);
    }
  }

  // Hydrate immediately before initial fetch when mounted directly on a matching route.
  if (options.active.value && isMatchingRoute()) {
    hydrateFromQuery(route.query, false);
  } else {
    options.onQueryChange?.(serializeManagedSnapshot());
  }

  watch(
    () => [
      options.table.currentPage.value,
      options.table.infiniteScroll.value,
      options.table.sortField.value,
      options.table.sortOrder.value,
      options.downloadPeriod?.value,
      ...managedColumnIds.map((colId) =>
        (options.table.selectedFilters[colId] ?? []).join(','),
      ),
    ],
    () => {
      cancelSearchTimer();
      syncStateToUrl();
    },
  );

  watch(
    () => options.table.searchQuery.value,
    () => {
      if (applyingFromUrl) return;
      cancelSearchTimer();
      if (!options.table.searchQuery.value.trim()) {
        syncStateToUrl();
        return;
      }
      searchTimer = setTimeout(() => {
        searchTimer = null;
        syncStateToUrl();
      }, debounceMs);
    },
  );

  watch(
    () => route.query,
    (nextQuery) => {
      if (!options.active.value || !isMatchingRoute()) return;
      const nextSig = serializeQuerySignature(nextQuery);
      if (nextSig === lastSyncedSignature) return;
      cancelSearchTimer();
      const parsed = parseQuizTableQuery(nextQuery, options.schema);
      const nextCanonical = serializeQuizTableQuery(parsed, options.schema);
      const currentCanonical = serializeManagedSnapshot();
      lastSyncedSignature = nextSig;
      if (areQueriesEqual(nextCanonical, currentCanonical)) return;
      applyStateToTable(parsed);
      options.onQueryChange?.(nextCanonical);
      void options.table.silentRefresh(false);
    },
  );

  watch(
    () => options.active.value,
    (isNowActive) => {
      if (!isNowActive) {
        cancelSearchTimer();
        return;
      }
      lastSyncedSignature = serializeQuerySignature(route.query);
      options.onQueryChange?.(serializeManagedSnapshot());
    },
  );

  onBeforeUnmount(() => {
    cancelSearchTimer();
  });

  return {
    getSerializedQuery: serializeManagedSnapshot,
  };
}
