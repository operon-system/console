import type {
  TableFilterField,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { PackRow } from '../../db';
import type { HubPackSummary } from '../../quiz-repo';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  CheckCircle2,
  CircleDot,
  CloudDownload,
  Folder,
  Globe,
  GraduationCap,
  Hash,
  RefreshCw,
  SlidersHorizontal,
  Tag,
} from '@lucide/vue';

import { $t } from '../../locales';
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

export type HubPackState = 'available' | 'installed' | 'update';

export const DEFAULT_HUB_COLUMN_VISIBILITY: Record<string, boolean> = {
  language: false,
  tags: false,
  updatedAt: false,
  version: false,
};

export function resolveHubPackState(
  pack: HubPackSummary,
  installedMap: Record<string, PackRow>,
): HubPackState {
  const row = installedMap[pack.id];
  if (!row) return 'available';
  if (row.version < pack.version) return 'update';
  return 'installed';
}

export function createHubFacetExtractors(
  getInstalled: () => Record<string, PackRow>,
): Record<string, (row: HubPackSummary) => string | string[] | undefined> {
  return {
    category: (p) => p.category || 'general',
    difficulty: (p) => p.difficulty || 'medium',
    language: (p) => p.language || 'vi',
    learning: (p) => (p.hasLearning ? 'yes' : 'no'),
    questionBucket: (p) => questionCountBucket(p.questionCount),
    state: (p) => resolveHubPackState(p, getInstalled()),
    tags: (p) => {
      const list = p.tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
      return list.length > 0 ? list : ['__none__'];
    },
  };
}

export function createHubSortExtractors(
  getInstalled: () => Record<string, PackRow>,
): Record<string, (row: HubPackSummary) => number | string | undefined> {
  return {
    category: (p) => categoryLabel(p.category),
    difficulty: (p) => {
      if (p.difficulty === 'easy') return 1;
      if (p.difficulty === 'medium') return 2;
      if (p.difficulty === 'hard') return 3;
      return 0;
    },
    questionCount: (p) => p.questionCount,
    state: (p) => {
      const st = resolveHubPackState(p, getInstalled());
      if (st === 'update') return 2;
      return st === 'available' ? 1 : 0;
    },
    title: (p) => p.title,
    updatedAt: (p) => p.updatedAt,
    version: (p) => p.version,
  };
}

export function matchesHubKeyword(
  pack: HubPackSummary,
  rawKeyword: string,
): boolean {
  const tags = pack.tags.map((t) => `${t} ${tagLabel(t)}`);
  return matchesDiacriticFreeTokens(
    [
      pack.title,
      pack.description,
      pack.category,
      categoryLabel(pack.category),
      pack.difficulty,
      difficultyLabel(pack.difficulty),
      ...tags,
    ],
    rawKeyword,
  );
}

export function createHubFilterFields(
  packs: readonly HubPackSummary[],
): TableFilterField[] {
  const categories = new Set<string>();
  const languages = new Set<string>();
  const tags = new Set<string>();
  let hasEmptyTags = false;

  for (const pack of packs) {
    if (pack.category) categories.add(pack.category);
    if (pack.language) languages.add(pack.language);
    const list = pack.tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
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
      columnId: 'state',
      icon: CircleDot,
      options: [
        {
          icon: CloudDownload,
          label: $t('quiz.statusAvailable'),
          value: 'available',
        },
        {
          icon: CheckCircle2,
          label: $t('quiz.hubInstalled'),
          value: 'installed',
        },
        {
          icon: RefreshCw,
          label: $t('quiz.statusUpdateAvailable'),
          value: 'update',
        },
      ],
      title: $t('quiz.hubColStatus'),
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
    {
      columnId: 'learning',
      icon: GraduationCap,
      options: [
        {
          icon: GraduationCap,
          label: $t('quiz.filterHasLessons'),
          value: 'yes',
        },
        {
          label: $t('quiz.filterQuizOnly'),
          value: 'no',
        },
      ],
      title: $t('quiz.tabLearn'),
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

  if (tagOptions.length > 0) {
    fields.push({
      columnId: 'tags',
      icon: Tag,
      options: tagOptions,
      title: $t('quiz.colTags'),
    });
  }

  if (languages.size > 1) {
    fields.push({
      columnId: 'language',
      icon: Globe,
      options: buildUniqueOptions(languages, (lang) => lang.toUpperCase()),
      title: $t('quiz.colLanguage'),
    });
  }

  return fields;
}

export function createHubToggleColumns(): VxeColumnToggleConfig[] {
  const columns =
    createHubGridOptions({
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

export function createHubGridOptions(ctx: {
  data: HubPackSummary[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<HubPackSummary> {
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
        title: $t('quiz.hubColQuiz'),
      },
      {
        field: 'category',
        slots: { default: 'category' },
        sortable: true,
        title: $t('quiz.colCategory'),
        width: 155,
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
        title: $t('quiz.hubColQuestions'),
        width: 120,
      },
      {
        field: 'state',
        slots: { default: 'state' },
        sortable: true,
        title: $t('quiz.hubColStatus'),
        width: 132,
      },
      {
        field: 'tags',
        minWidth: 150,
        slots: { default: 'tags' },
        title: $t('quiz.colTags'),
      },
      {
        field: 'language',
        slots: { default: 'language' },
        sortable: true,
        title: $t('quiz.colLanguage'),
        width: 112,
      },
      {
        align: 'right',
        field: 'version',
        headerAlign: 'right',
        slots: { default: 'version' },
        sortable: true,
        title: 'Ver',
        width: 78,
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
        title: $t('quiz.hubColAction'),
        width: 168,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'cursor-pointer',
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: { remote: true },
    virtualYConfig: { enabled: true, gt: 100 },
  };
}
