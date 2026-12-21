import type {
  TableFilterField,
  VxeColumnToggleConfig,
} from '@operon/common-ui';

import { preferences } from '@operon/preferences';
import { normalizeSearchText } from '@operon/quiz-core';

import { Folder, Hash, SlidersHorizontal, Tag } from '@lucide/vue';

import { $t } from '../../locales';
import {
  buildUniqueOptions,
  categoryLabel,
  difficultyOptions,
  questionBucketOptions,
  tagLabel,
} from './quiz-filter-helpers';

export const NO_TAG_SENTINEL = '__none__';

export function normalizeTagValues(tags?: readonly string[]): string[] {
  return (tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
}

export function difficultySortRank(difficulty?: string): number {
  if (difficulty === 'easy') return 1;
  if (difficulty === 'medium') return 2;
  if (difficulty === 'hard') return 3;
  return 0;
}

export function createDifficultyFilterField(): TableFilterField {
  return {
    columnId: 'difficulty',
    icon: SlidersHorizontal,
    options: difficultyOptions(),
    title: $t('quiz.colDifficulty'),
  };
}

export function createQuestionBucketFilterField(): TableFilterField {
  return {
    columnId: 'questionBucket',
    icon: Hash,
    options: questionBucketOptions(),
    title: $t('quiz.colSize'),
  };
}

export function createCategoryFilterField(
  categories: Iterable<string>,
): null | TableFilterField {
  const options = buildUniqueOptions(categories, categoryLabel);
  if (options.length === 0) return null;
  return {
    columnId: 'category',
    icon: Folder,
    options,
    title: $t('quiz.colCategory'),
  };
}

export function createTagFilterField(
  tags: Iterable<string>,
  hasEmptyTags: boolean,
): null | TableFilterField {
  const options = buildUniqueOptions(tags, tagLabel);
  if (hasEmptyTags) {
    options.push({ label: $t('quiz.filterNoTags'), value: NO_TAG_SENTINEL });
  }
  if (options.length === 0) return null;
  return {
    columnId: 'tags',
    icon: Tag,
    options,
    title: $t('quiz.colTags'),
  };
}

const ROW_HAYSTACK_CACHE = new WeakMap<
  object,
  { haystack: string; locale: string }
>();

/** Normalizes and splits a search query into unique non-empty tokens once per query. */
export function tokenizeSearchQuery(rawKeyword: string): string[] {
  const normalized = normalizeSearchText(rawKeyword);
  if (!normalized) return [];
  return [...new Set(normalized.split(/\s+/).filter(Boolean))];
}

/**
 * Matches all whitespace-separated diacritic-free tokens against either a
 * pre-normalized haystack string or raw string parts.
 */
export function matchesTokens(
  haystackOrParts: readonly string[] | string,
  rawKeyword: string,
): boolean {
  const tokens = tokenizeSearchQuery(rawKeyword);
  if (tokens.length === 0) return true;
  const haystack =
    typeof haystackOrParts === 'string'
      ? haystackOrParts
      : normalizeSearchText(haystackOrParts.join(' '));
  return tokens.every((token) => haystack.includes(token));
}

/** Matches pre-tokenized query terms against a per-row, locale-keyed cached haystack. */
export function matchesCachedRowQueryTokens<TRow extends object>(
  row: TRow,
  buildParts: (row: TRow) => readonly string[],
  tokens: readonly string[],
): boolean {
  if (tokens.length === 0) return true;
  const locale = preferences.app.locale;
  let cached = ROW_HAYSTACK_CACHE.get(row);
  if (!cached || cached.locale !== locale) {
    cached = {
      haystack: normalizeSearchText(buildParts(row).join(' ')),
      locale,
    };
    ROW_HAYSTACK_CACHE.set(row, cached);
  }
  return tokens.every((token) => cached.haystack.includes(token));
}

/** Matches tokens against a per-row, locale-keyed cached normalized haystack. */
export function matchesCachedRowTokens<TRow extends object>(
  row: TRow,
  buildParts: (row: TRow) => readonly string[],
  rawKeyword: string,
): boolean {
  return matchesCachedRowQueryTokens(
    row,
    buildParts,
    tokenizeSearchQuery(rawKeyword),
  );
}

export function extractToggleColumns(
  columns?: readonly { field?: string; title?: number | string }[],
): VxeColumnToggleConfig[] {
  if (!columns) return [];
  return columns
    .filter(
      (col): col is { field: string; title: string } =>
        Boolean(col.field) && typeof col.title === 'string' && col.title !== '',
    )
    .map((col) => ({ field: col.field, title: col.title }));
}
