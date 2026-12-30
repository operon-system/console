import type {
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { PackRow } from '../../db';
import type { HubDownloadPeriod, HubPackSummary } from '../../quiz-repo';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  CheckCircle2,
  CircleDot,
  CloudDownload,
  Eye,
  Globe,
  GraduationCap,
  Play,
  QrCode,
  RefreshCw,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
  buildUniqueOptions,
  categoryLabel,
  difficultyLabel,
  questionCountBucket,
  tagLabel,
} from '../table/quiz-filter-helpers';
import {
  createCategoryFilterField,
  createDifficultyFilterField,
  createQuestionBucketFilterField,
  createTagFilterField,
  difficultySortRank,
  extractToggleColumns,
  matchesCachedRowQueryTokens,
  NO_TAG_SENTINEL,
  normalizeTagValues,
} from '../table/quiz-table-presets';

export type HubPackState = 'available' | 'installed' | 'update';

export const DOWNLOAD_PERIODS: readonly HubDownloadPeriod[] = [
  'total',
  'day',
  'week',
  'month',
  'year',
];

export const DEFAULT_HUB_COLUMN_VISIBILITY: Record<string, boolean> = {
  language: false,
  tags: false,
  updatedAt: false,
  version: false,
};

export function getPackDownloads(
  pack: HubPackSummary,
  period: HubDownloadPeriod,
): number {
  const stats = pack.downloads;
  if (!stats) return 0;
  return stats[period] ?? 0;
}

export function formatDownloadCount(count: number): string {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (safe >= 1000) {
    return `${(safe / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(safe);
}

export function downloadPeriodLabel(period: HubDownloadPeriod): string {
  switch (period) {
    case 'day': {
      return $t('quiz.hubRankDay');
    }
    case 'month': {
      return $t('quiz.hubRankMonth');
    }
    case 'week': {
      return $t('quiz.hubRankWeek');
    }
    case 'year': {
      return $t('quiz.hubRankYear');
    }
    default: {
      return $t('quiz.hubRankTotal');
    }
  }
}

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
      const list = normalizeTagValues(p.tags);
      return list.length > 0 ? list : [NO_TAG_SENTINEL];
    },
  };
}

export function createHubSortExtractors(
  getInstalled: () => Record<string, PackRow>,
  getPeriod: () => HubDownloadPeriod = () => 'total',
): Record<string, (row: HubPackSummary) => number | string | undefined> {
  return {
    category: (p) => categoryLabel(p.category),
    difficulty: (p) => difficultySortRank(p.difficulty),
    downloads: (p) => getPackDownloads(p, getPeriod()),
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

function hubSearchParts(p: HubPackSummary): readonly string[] {
  return [
    p.title,
    p.description,
    p.category,
    categoryLabel(p.category),
    p.difficulty,
    difficultyLabel(p.difficulty),
    ...p.tags.map((t) => `${t} ${tagLabel(t)}`),
  ];
}

export function matchesHubQueryTokens(
  pack: HubPackSummary,
  tokens: readonly string[],
): boolean {
  return matchesCachedRowQueryTokens(pack, hubSearchParts, tokens);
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
    const list = normalizeTagValues(pack.tags);
    if (list.length > 0) {
      for (const tag of list) tags.add(tag);
    } else {
      hasEmptyTags = true;
    }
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
    createDifficultyFilterField(),
    createQuestionBucketFilterField(),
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

  const categoryField = createCategoryFilterField(categories);
  if (categoryField) fields.push(categoryField);

  const tagField = createTagFilterField(tags, hasEmptyTags);
  if (tagField) fields.push(tagField);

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

function createHubColumns(): VxeGridProps<HubPackSummary>['columns'] {
  return [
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
      align: 'right',
      field: 'downloads',
      headerAlign: 'right',
      slots: { default: 'downloads' },
      sortable: true,
      title: $t('quiz.hubColDownloads'),
      width: 112,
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
      title: 'v',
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
      width: 232,
    },
  ];
}

export interface HubRowActionCallbacks {
  onInstall: (row: HubPackSummary) => void;
  onPlay: (row: HubPackSummary) => void;
  onPreview: (row: HubPackSummary) => void;
  onShare: (row: HubPackSummary) => void;
}

export function createHubRowActionGroups(
  row: HubPackSummary,
  state: HubPackState,
  installing: boolean,
  _hasInstalled: boolean,
  actionText: string,
  callbacks: HubRowActionCallbacks,
): TableRowActionGroup[] {
  const items: TableRowActionGroup['items'] = [
    {
      disabled: installing,
      icon: Play,
      id: 'play',
      label: $t('quiz.playSolo'),
      onSelect: () => callbacks.onPlay(row),
    },
    {
      icon: Eye,
      id: 'preview',
      label: $t('quiz.previewQuiz'),
      onSelect: () => callbacks.onPreview(row),
    },
    {
      icon: QrCode,
      id: 'share-qr',
      label: $t('quiz.shareQrBtn'),
      onSelect: () => callbacks.onShare(row),
    },
  ];
  if (state !== 'installed') {
    items.push({
      disabled: installing,
      icon: state === 'update' ? RefreshCw : CloudDownload,
      id: 'install',
      label: actionText,
      onSelect: () => callbacks.onInstall(row),
    });
  }
  return items.length > 0 ? [{ id: 'hub-row', items }] : [];
}

export function createHubToggleColumns(): VxeColumnToggleConfig[] {
  return extractToggleColumns(createHubColumns());
}

export function createHubGridOptions(ctx: {
  data: HubPackSummary[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<HubPackSummary> {
  return {
    checkboxConfig: { highlight: true },
    columns: createHubColumns(),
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
