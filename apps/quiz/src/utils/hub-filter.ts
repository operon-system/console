/* cspell:ignore phuong thuc duong gdpt hinh khoi giac suat viet chinh doc hieu tap lam van */
import type { HubPackSummary } from '../quiz-repo';

export const KNOWN_CATEGORY_I18N_KEYS: Record<string, string> = {
  general: 'quiz.hubCategoryGeneral',
  java: 'quiz.hubCategoryJava',
  'tap-lam-van-lop-1': 'quiz.hubCategoryTapLamVanLop1',
  'toan-lop-1': 'quiz.hubCategoryToanLop1',
  'toan-lop-7': 'quiz.hubCategoryToanLop7',
  'toan-lop-9': 'quiz.hubCategoryToanLop9',
};

export const KNOWN_TAG_I18N_KEYS: Record<string, string> = {
  'bat-phuong-trinh': 'quiz.hubTagBatPhuongTrinh',
  'can-thuc': 'quiz.hubTagCanThuc',
  'chinh-ta': 'quiz.hubTagChinhTa',
  concurrency: 'quiz.hubTagConcurrency',
  'core-java': 'quiz.hubTagCoreJava',
  'da-thuc': 'quiz.hubTagDaThuc',
  'dai-so': 'quiz.hubTagDaiSo',
  'de-kiem-tra': 'quiz.hubTagDeKiemTra',
  'doc-hieu': 'quiz.hubTagDocHieu',
  'duong-tron': 'quiz.hubTagDuongTron',
  'gdpt-2018': 'quiz.hubTagGdpt2018',
  'ha-noi': 'quiz.hubTagHaNoi',
  'ham-so': 'quiz.hubTagHamSo',
  'he-phuong-trinh': 'quiz.hubTagHePhuongTrinh',
  'hinh-hoc': 'quiz.hubTagHinhHoc',
  'hinh-khoi': 'quiz.hubTagHinhKhoi',
  interview: 'quiz.hubTagInterview',
  java: 'quiz.hubTagJava',
  jvm: 'quiz.hubTagJvm',
  'lop-1': 'quiz.hubTagLop1',
  'lop-7': 'quiz.hubTagLop7',
  'lop-9': 'quiz.hubTagLop9',
  'on-thi-vao-10': 'quiz.hubTagOnThiVao10',
  oop: 'quiz.hubTagOop',
  'so-huu-ti': 'quiz.hubTagSoHuuTi',
  'so-thuc': 'quiz.hubTagSoThuc',
  'tam-giac': 'quiz.hubTagTamGiac',
  'tap-lam-van': 'quiz.hubTagTapLamVan',
  'thong-ke-xac-suat': 'quiz.hubTagThongKeXacSuat',
  'ti-le-thuc': 'quiz.hubTagTiLeThuc',
  'tieng-viet-lop-1': 'quiz.hubTagTiengVietLop1',
  'toan-lop-1': 'quiz.hubTagToanLop1',
  'toan-lop-7': 'quiz.hubTagToanLop7',
  'toan-lop-9': 'quiz.hubTagToanLop9',
  'tong-hop': 'quiz.hubTagTongHop',
  viet: 'quiz.hubTagViet',
};

export interface HubTagStat {
  count: number;
  tag: string;
}

export interface FilterHubPacksOptions {
  difficulty?: string;
  search?: string;
  selectedTags?: readonly string[];
  tagLabel?: (tag: string) => string;
}

/** Normalizes text for Vietnamese diacritic-insensitive and punctuation-tolerant matching. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/[\u0110\u0111]/g, 'd')
    .trim()
    .toLowerCase();
}

export function collectHubTags(packs: readonly HubPackSummary[]): HubTagStat[] {
  const counts = new Map<string, number>();
  for (const pack of packs) {
    for (const tag of pack.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ count, tag }))
    .toSorted((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function filterHubPacks(
  packs: readonly HubPackSummary[],
  options: FilterHubPacksOptions,
): HubPackSummary[] {
  const difficulty = options.difficulty?.trim().toLowerCase() ?? '';
  const selectedTags = (options.selectedTags ?? []).map((t) =>
    t.trim().toLowerCase(),
  );
  const tokens = normalizeSearchText(options.search ?? '')
    .split(/\s+/)
    .filter(Boolean);

  return packs.filter((pack) => {
    if (difficulty && difficulty !== 'all' && pack.difficulty !== difficulty) {
      return false;
    }
    if (selectedTags.length > 0) {
      const packTags = new Set(pack.tags.map((t) => t.toLowerCase()));
      if (!selectedTags.every((tag) => packTags.has(tag))) {
        return false;
      }
    }
    if (tokens.length > 0) {
      const tagLabels = pack.tags.map((tag) =>
        options.tagLabel ? `${tag} ${options.tagLabel(tag)}` : tag,
      );
      const haystack = normalizeSearchText(
        [pack.title, pack.description, pack.category, ...tagLabels].join(' '),
      );
      if (!tokens.every((token) => haystack.includes(token))) {
        return false;
      }
    }
    return true;
  });
}
