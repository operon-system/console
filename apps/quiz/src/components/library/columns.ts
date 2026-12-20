import type {
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';
import type { QuizSummaryRecord } from '@operon/quiz-core';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  BarChart3,
  CheckCircle2,
  CircleDot,
  Clock,
  Download,
  Folder,
  Hash,
  Pencil,
  Play,
  Printer,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Tag,
  Trash2,
} from '@lucide/vue';

import { $t } from '../../locales';
import { QUICK_SESSION_COUNTS } from '../../utils/session';
import {
  buildUniqueOptions,
  categoryLabel,
  difficultyLabel,
  difficultyOptions,
  matchesDiacriticFreeTokens,
  questionBucketOptions,
  questionCountBucket,
  tagLabel,
} from '../table/quiz-filter-helpers';

export interface LibraryRowCallbacks {
  onCustomSession: (quiz: QuizSummaryRecord) => void;
  onDelete: (quiz: QuizSummaryRecord) => void;
  onEdit: (quiz: QuizSummaryRecord) => void;
  onExport: (quiz: QuizSummaryRecord, format: 'csv' | 'json') => void;
  onPlay: (
    quiz: QuizSummaryRecord,
    mode: 'review_mistakes' | 'solo',
    count?: number,
  ) => void;
  onPrint: (quiz: QuizSummaryRecord) => void;
  onResults: (quiz: QuizSummaryRecord) => void;
}

export const DEFAULT_LIBRARY_COLUMN_VISIBILITY: Record<string, boolean> = {
  attemptCount: false,
  source: false,
  tags: false,
  updatedAt: false,
};

export function quizLibraryStatus(
  quiz: QuizSummaryRecord,
): 'due_review' | 'mastered' | 'unattempted' {
  if (quiz.mistakesCount > 0) return 'due_review';
  if (quiz.attemptCount > 0) return 'mastered';
  return 'unattempted';
}

export function createLibraryFacetExtractors(): Record<
  string,
  (row: QuizSummaryRecord) => string | string[] | undefined
> {
  return {
    category: (q) => q.category || 'general',
    difficulty: (q) => q.difficulty || 'medium',
    questionBucket: (q) => questionCountBucket(q.questionCount),
    source: (q) => q.source || 'manual',
    status: (q) => quizLibraryStatus(q),
    tags: (q) => {
      const list = (q.tags ?? [])
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      return list.length > 0 ? list : ['__none__'];
    },
  };
}

export function createLibrarySortExtractors(): Record<
  string,
  (row: QuizSummaryRecord) => number | string | undefined
> {
  return {
    attemptCount: (q) => q.attemptCount,
    category: (q) => categoryLabel(q.category),
    difficulty: (q) => {
      if (q.difficulty === 'easy') return 1;
      if (q.difficulty === 'medium') return 2;
      if (q.difficulty === 'hard') return 3;
      return 0;
    },
    lastScorePct: (q) => q.lastScorePct ?? -1,
    mistakesCount: (q) => q.mistakesCount,
    questionCount: (q) => q.questionCount,
    source: (q) => q.source,
    title: (q) => q.title,
    updatedAt: (q) => q.updatedAt,
  };
}

export function matchesLibraryKeyword(
  quiz: QuizSummaryRecord,
  rawKeyword: string,
): boolean {
  const tags = (quiz.tags ?? []).map((t) => `${t} ${tagLabel(t)}`);
  return matchesDiacriticFreeTokens(
    [
      quiz.title,
      quiz.description,
      quiz.category,
      categoryLabel(quiz.category),
      quiz.difficulty,
      difficultyLabel(quiz.difficulty),
      quiz.source,
      ...tags,
    ],
    rawKeyword,
  );
}

export function createLibraryFilterFields(
  quizzes: readonly QuizSummaryRecord[],
): TableFilterField[] {
  const categories = new Set<string>();
  const sources = new Set<string>();
  const tags = new Set<string>();
  let hasEmptyTags = false;

  for (const quiz of quizzes) {
    if (quiz.category) categories.add(quiz.category);
    if (quiz.source) sources.add(quiz.source);
    const list = (quiz.tags ?? [])
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (list.length > 0) {
      for (const tag of list) tags.add(tag);
    } else {
      hasEmptyTags = true;
    }
  }

  const tagOptions = buildUniqueOptions(tags, tagLabel);
  if (hasEmptyTags) {
    tagOptions.push({ label: $t('quiz.filterNoTags'), value: '__none__' });
  }

  const fields: TableFilterField[] = [
    {
      columnId: 'status',
      icon: CircleDot,
      options: [
        {
          icon: RotateCcw,
          label: $t('quiz.statusDueReview'),
          value: 'due_review',
        },
        {
          icon: CheckCircle2,
          label: $t('quiz.statusMastered'),
          value: 'mastered',
        },
        {
          icon: Clock,
          label: $t('quiz.statusUnattempted'),
          value: 'unattempted',
        },
      ],
      title: $t('quiz.colState'),
    },
    {
      columnId: 'difficulty',
      icon: SlidersHorizontal,
      options: difficultyOptions(),
      title: $t('quiz.colDifficulty'),
    },
    {
      columnId: 'questionBucket',
      icon: Hash,
      options: questionBucketOptions(),
      title: $t('quiz.colSize'),
    },
  ];

  if (categories.size > 0) {
    fields.push({
      columnId: 'category',
      icon: Folder,
      options: buildUniqueOptions(categories, categoryLabel),
      title: $t('quiz.colCategory'),
    });
  }

  if (sources.size > 0) {
    fields.push({
      columnId: 'source',
      icon: Hash,
      options: buildUniqueOptions(sources, (s) => s.toUpperCase()),
      title: $t('quiz.colSource'),
    });
  }

  if (tagOptions.length > 0) {
    fields.push({
      columnId: 'tags',
      icon: Tag,
      options: tagOptions,
      title: $t('quiz.colTags'),
    });
  }

  return fields;
}

export function createLibraryRowActionGroups(
  quiz: QuizSummaryRecord,
  actions: LibraryRowCallbacks,
): TableRowActionGroup[] {
  const presets = QUICK_SESSION_COUNTS.filter((n) => n < quiz.questionCount);
  const playItems: TableRowActionGroup['items'] = [
    {
      icon: Play,
      id: 'play-all',
      label: $t('quiz.playSolo'),
      onSelect: () => actions.onPlay(quiz, 'solo', 0),
    },
  ];

  if (quiz.mistakesCount > 0) {
    playItems.push({
      icon: RotateCcw,
      id: 'review-mistakes',
      label: `${$t('quiz.reviewMistakes')} (${quiz.mistakesCount})`,
      onSelect: () => actions.onPlay(quiz, 'review_mistakes'),
    });
  }

  const presetItems: TableRowActionGroup['items'] = [
    ...presets.map((count) => ({
      icon: Shuffle,
      id: `random-${count}`,
      label: $t('quiz.playRandomPreset', { count }),
      onSelect: () => actions.onPlay(quiz, 'solo', count),
    })),
    {
      icon: SlidersHorizontal,
      id: 'custom-session',
      label: $t('quiz.customSessionTitle'),
      onSelect: () => actions.onCustomSession(quiz),
    },
  ];

  const groups: TableRowActionGroup[] = [{ id: 'play', items: playItems }];
  if (presetItems.length > 0) {
    groups.push({ id: 'random', items: presetItems });
  }
  groups.push(
    {
      id: 'info',
      items: [
        {
          icon: BarChart3,
          id: 'results',
          label: $t('quiz.viewResults'),
          onSelect: () => actions.onResults(quiz),
        },
        {
          icon: Pencil,
          id: 'edit',
          label: $t('quiz.editQuiz'),
          onSelect: () => actions.onEdit(quiz),
        },
        {
          icon: Printer,
          id: 'print',
          label: $t('quiz.printWorksheet'),
          onSelect: () => actions.onPrint(quiz),
        },
        {
          icon: Download,
          id: 'export-csv',
          label: $t('quiz.exportCsv'),
          onSelect: () => actions.onExport(quiz, 'csv'),
        },
        {
          icon: Download,
          id: 'export-json',
          label: $t('quiz.exportJson'),
          onSelect: () => actions.onExport(quiz, 'json'),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('quiz.deleteQuiz'),
          onSelect: () => actions.onDelete(quiz),
        },
      ],
    },
  );
  return groups;
}

export function createLibraryToggleColumns(): VxeColumnToggleConfig[] {
  const columns =
    createLibraryGridOptions({
      data: [],
      density: 'normal',
      loading: false,
    }).columns ?? [];
  return columns
    .filter((col): col is { field: string; title: string } =>
      Boolean(col.field && col.title),
    )
    .map((col) => ({ field: col.field, title: col.title }));
}

export function createLibraryGridOptions(ctx: {
  data: QuizSummaryRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<QuizSummaryRecord> {
  return {
    checkboxConfig: { highlight: true },
    columns: [
      {
        align: 'center',
        headerAlign: 'center',
        resizable: false,
        type: 'checkbox',
        width: 48,
      },
      {
        field: 'title',
        minWidth: 230,
        slots: { default: 'title' },
        sortable: true,
        title: $t('quiz.colTitle'),
      },
      {
        field: 'category',
        slots: { default: 'category' },
        sortable: true,
        title: $t('quiz.colCategory'),
        width: 150,
      },
      {
        field: 'difficulty',
        slots: { default: 'difficulty' },
        sortable: true,
        title: $t('quiz.colDifficulty'),
        width: 120,
      },
      {
        align: 'right',
        field: 'questionCount',
        headerAlign: 'right',
        slots: { default: 'questionCount' },
        sortable: true,
        title: $t('quiz.colQuestions'),
        width: 120,
      },
      {
        align: 'right',
        field: 'mistakesCount',
        headerAlign: 'right',
        slots: { default: 'mistakesCount' },
        sortable: true,
        title: $t('quiz.colMistakes'),
        width: 116,
      },
      {
        align: 'right',
        field: 'lastScorePct',
        headerAlign: 'right',
        slots: { default: 'lastScorePct' },
        sortable: true,
        title: $t('quiz.colLastScore'),
        width: 124,
      },
      {
        field: 'source',
        slots: { default: 'source' },
        sortable: true,
        title: $t('quiz.colSource'),
        width: 96,
      },
      {
        field: 'tags',
        minWidth: 150,
        slots: { default: 'tags' },
        title: $t('quiz.colTags'),
      },
      {
        align: 'right',
        field: 'attemptCount',
        headerAlign: 'right',
        slots: { default: 'attemptCount' },
        sortable: true,
        title: $t('quiz.colAttempts'),
        width: 112,
      },
      {
        field: 'updatedAt',
        slots: { default: 'updatedAt' },
        sortable: true,
        title: $t('quiz.colUpdatedAt'),
        width: 120,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        resizable: false,
        slots: { default: 'actions' },
        title: $t('quiz.colActions'),
        width: 144,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'cursor-pointer',
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: { remote: true },
    virtualYConfig: { enabled: true, gt: 20 },
  };
}
