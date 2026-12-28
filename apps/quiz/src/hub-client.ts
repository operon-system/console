import type {
  HubDownloadStats,
  HubPackInput,
  HubPackSummary,
} from './quiz-repo';

import {
  buildSupabaseHeaders,
  MAX_PACK_BYTES,
  sliceHttpError,
  utf8ByteLength,
} from '@operon/quiz-core';

import { quizDb } from './db';

interface SupabaseCatalogRow {
  category: string;
  comparisons?: unknown;
  description: string;
  difficulty: string;
  has_learning?: boolean;
  id: string;
  language: string;
  lessons?: unknown;
  logo?: null | string;
  question_count: number;
  slug?: null | string;
  tags?: null | string[];
  terms?: unknown;
  title: string;
  updated_at: string;
  version: number;
}

interface SupabaseDownloadStatsRow {
  day_downloads?: number;
  month_downloads?: number;
  pack_id?: string;
  total_downloads?: number;
  week_downloads?: number;
  year_downloads?: number;
}

interface SupabasePackRow extends SupabaseCatalogRow {
  questions: unknown;
}

interface CachedHubCatalog {
  fetchedAt: number;
  items: HubPackSummary[];
  url: string;
}

export const HUB_CATALOG_CACHE_KEY = 'hub-catalog-cache:v2';
export const HUB_DOWNLOAD_COOLDOWN_KEY = 'quiz:hub:dl-cooldown:v1';
export const HUB_CATALOG_TTL_MS = 5 * 60 * 1000;

const CATALOG_COLUMNS =
  'id,slug,title,description,category,difficulty,language,logo,tags,version,question_count,updated_at';
const CATALOG_WITH_LEARNING_COLUMNS = `${CATALOG_COLUMNS},has_learning`;
const MAX_CATALOG_BYTES = 2_000_000;
const MAX_STATS_BYTES = 500_000;
const MAX_RPC_RESPONSE_BYTES = 16_384;
const MAX_PACK_RESPONSE_BYTES = MAX_PACK_BYTES * 2;
const LOCALHOST_HOSTS = new Set(['127.0.0.1', '::1', '[::1]', 'localhost']);

let inflightCatalog: null | Promise<HubPackSummary[]> = null;
let inflightCatalogUrl = '';

function emptyDownloadStats(): HubDownloadStats {
  return { day: 0, month: 0, total: 0, week: 0, year: 0 };
}

function toNonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

function vietnamDayKey(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      day: '2-digit',
      month: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function readCooldownSet(today: string): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(HUB_DOWNLOAD_COOLDOWN_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { day?: unknown; ids?: unknown };
    if (parsed.day !== today || !Array.isArray(parsed.ids)) return new Set();
    return new Set(
      parsed.ids.filter((id): id is string => typeof id === 'string'),
    );
  } catch {
    return new Set();
  }
}

function writeCooldownSet(today: string, ids: Set<string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      HUB_DOWNLOAD_COOLDOWN_KEY,
      JSON.stringify({ day: today, ids: [...ids] }),
    );
  } catch {
    // Best-effort storage (ignore quota/private-mode errors).
  }
}

function isAllowedHubUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && LOCALHOST_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

function hubConfig(): null | { key: string; url: string } {
  const url = (import.meta.env.VITE_QUIZ_HUB_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const key = (import.meta.env.VITE_QUIZ_HUB_KEY ?? '').trim();
  if (!url || !key || !isAllowedHubUrl(url)) return null;
  return { key, url };
}

export function isHubConfigured(): boolean {
  return hubConfig() !== null;
}

async function readJsonResponseWithLimit(
  res: Response,
  maxBytes: number,
): Promise<unknown> {
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(
      `Quiz Hub request failed (${sliceHttpError(res.status, detail, 120)})`,
    );
  }
  const declaredLength = res.headers.get('content-length');
  if (declaredLength !== null) {
    const bytes = Number.parseInt(declaredLength, 10);
    if (Number.isFinite(bytes) && bytes > maxBytes) {
      throw new Error('Quiz Hub response exceeds maximum allowed size.');
    }
  }
  let rawText: string;
  if (res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const chunks: string[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new Error('Quiz Hub response exceeds maximum allowed size.');
        }
        chunks.push(decoder.decode(value, { stream: true }));
      }
      chunks.push(decoder.decode());
      rawText = chunks.join('');
    } finally {
      reader.releaseLock();
    }
  } else {
    rawText = await res.text();
    if (utf8ByteLength(rawText) > maxBytes) {
      throw new Error('Quiz Hub response exceeds maximum allowed size.');
    }
  }
  return JSON.parse(rawText) as unknown;
}

async function hubGet(
  query: string,
  options: { maxBytes: number; signal?: AbortSignal },
): Promise<unknown> {
  const config = hubConfig();
  if (!config) throw new Error('Quiz Hub is not configured.');
  const res = await fetch(`${config.url}/rest/v1/${query}`, {
    headers: buildSupabaseHeaders({ apiKey: config.key }),
    signal: options.signal,
  });
  return readJsonResponseWithLimit(res, options.maxBytes);
}

async function hubPostRpc(
  fnName: string,
  body: Record<string, unknown>,
  options: { maxBytes: number; signal?: AbortSignal },
): Promise<unknown> {
  const config = hubConfig();
  if (!config) throw new Error('Quiz Hub is not configured.');
  const res = await fetch(`${config.url}/rest/v1/rpc/${fnName}`, {
    body: JSON.stringify(body),
    headers: buildSupabaseHeaders({
      apiKey: config.key,
      contentType: 'application/json',
    }),
    method: 'POST',
    signal: options.signal,
  });
  return readJsonResponseWithLimit(res, options.maxBytes);
}

async function fetchDownloadStatsMap(
  signal?: AbortSignal,
): Promise<Map<string, HubDownloadStats>> {
  const map = new Map<string, HubDownloadStats>();
  try {
    const raw = await hubPostRpc(
      'get_quiz_pack_download_stats',
      {},
      { maxBytes: MAX_STATS_BYTES, signal },
    );
    if (!Array.isArray(raw)) return map;
    for (const item of raw as SupabaseDownloadStatsRow[]) {
      if (!item || typeof item.pack_id !== 'string' || !item.pack_id) continue;
      map.set(item.pack_id, {
        day: toNonNegativeInt(item.day_downloads),
        month: toNonNegativeInt(item.month_downloads),
        total: toNonNegativeInt(item.total_downloads),
        week: toNonNegativeInt(item.week_downloads),
        year: toNonNegativeInt(item.year_downloads),
      });
    }
  } catch {
    // Graceful fallback: catalog still renders with zero download counts if RPC is unavailable.
  }
  return map;
}

export async function recordHubPackDownload(
  packId: string,
): Promise<null | number> {
  if (!packId || !hubConfig()) return null;
  const today = vietnamDayKey();
  const seen = readCooldownSet(today);
  if (seen.has(packId)) return null;
  try {
    const result = await hubPostRpc(
      'increment_quiz_pack_download',
      { p_pack_id: packId },
      { maxBytes: MAX_RPC_RESPONSE_BYTES },
    );
    if (typeof result === 'number' && Number.isFinite(result) && result >= 0) {
      seen.add(packId);
      writeCooldownSet(today, seen);
      return Math.floor(result);
    }
  } catch {
    // Download tracking is best-effort and must never interrupt pack installation.
  }
  return null;
}

function hasLearningContent(row: SupabaseCatalogRow): boolean {
  return Boolean(row.has_learning);
}

function toSummary(
  row: SupabaseCatalogRow,
  statsMap: Map<string, HubDownloadStats>,
): HubPackSummary {
  return {
    category: row.category,
    description: row.description,
    difficulty: row.difficulty,
    downloads: statsMap.get(row.id) ?? emptyDownloadStats(),
    hasLearning: hasLearningContent(row),
    id: row.id,
    language: row.language,
    logo: typeof row.logo === 'string' ? row.logo : '',
    questionCount: row.question_count,
    slug: typeof row.slug === 'string' ? row.slug : '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    title: row.title,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

export async function readCachedHubCatalog(): Promise<null | {
  isStale: boolean;
  items: HubPackSummary[];
}> {
  const config = hubConfig();
  if (!config) return null;
  try {
    const row = await quizDb.meta.get(HUB_CATALOG_CACHE_KEY);
    if (!row?.value) return null;
    const parsed = JSON.parse(row.value) as Partial<CachedHubCatalog>;
    if (
      parsed?.url !== config.url ||
      !Array.isArray(parsed.items) ||
      typeof parsed.fetchedAt !== 'number'
    ) {
      return null;
    }
    const age = Date.now() - parsed.fetchedAt;
    return {
      isStale: age < 0 || age > HUB_CATALOG_TTL_MS,
      items: parsed.items,
    };
  } catch {
    return null;
  }
}

async function writeCachedHubCatalog(
  url: string,
  items: HubPackSummary[],
): Promise<void> {
  try {
    const payload: CachedHubCatalog = {
      fetchedAt: Date.now(),
      items,
      url,
    };
    await quizDb.meta.put({
      key: HUB_CATALOG_CACHE_KEY,
      value: JSON.stringify(payload),
    });
  } catch {
    // Cache writes are best-effort so quota/private-mode errors never block catalog display.
  }
}

export async function clearHubCatalogCache(): Promise<void> {
  inflightCatalog = null;
  inflightCatalogUrl = '';
  try {
    await quizDb.meta.delete(HUB_CATALOG_CACHE_KEY);
  } catch {
    // Best-effort cleanup.
  }
}

export async function fetchHubCatalog(
  signal?: AbortSignal,
  options?: { force?: boolean },
): Promise<HubPackSummary[]> {
  const config = hubConfig();
  if (!config) throw new Error('Quiz Hub is not configured.');

  const shareInflight = !options?.force && !signal;
  if (shareInflight && inflightCatalog && inflightCatalogUrl === config.url) {
    return inflightCatalog;
  }

  const request = (async () => {
    const [rows, statsMap] = await Promise.all([
      hubGet(
        `quiz_packs?published=eq.true&select=${CATALOG_WITH_LEARNING_COLUMNS}&order=updated_at.desc`,
        { maxBytes: MAX_CATALOG_BYTES, signal },
      ) as Promise<SupabaseCatalogRow[]>,
      fetchDownloadStatsMap(signal),
    ]);
    const items = (Array.isArray(rows) ? rows : []).map((row) =>
      toSummary(row, statsMap),
    );
    await writeCachedHubCatalog(config.url, items);
    return items;
  })();

  if (shareInflight) {
    inflightCatalog = request;
    inflightCatalogUrl = config.url;
    try {
      return await request;
    } finally {
      if (inflightCatalog === request) {
        inflightCatalog = null;
        inflightCatalogUrl = '';
      }
    }
  }
  return request;
}

async function hubPackRows(
  key: string,
  signal?: AbortSignal,
): Promise<SupabasePackRow[]> {
  const encoded = encodeURIComponent(key);
  return (await hubGet(
    `quiz_packs?id=eq.${encoded}&published=eq.true&select=${CATALOG_COLUMNS},questions,lessons,terms,comparisons`,
    { maxBytes: MAX_PACK_RESPONSE_BYTES, signal },
  )) as SupabasePackRow[];
}

async function hubPackRowsBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<SupabasePackRow[]> {
  const encoded = encodeURIComponent(slug.toLowerCase());
  return (await hubGet(
    `quiz_packs?slug=eq.${encoded}&published=eq.true&select=${CATALOG_COLUMNS},questions,lessons,terms,comparisons`,
    { maxBytes: MAX_PACK_RESPONSE_BYTES, signal },
  )) as SupabasePackRow[];
}

export async function fetchHubPack(
  idOrSlug: string,
  signal?: AbortSignal,
): Promise<HubPackInput> {
  let rows = await hubPackRows(idOrSlug, signal);
  if (!rows?.[0]) rows = await hubPackRowsBySlug(idOrSlug, signal);
  const row = rows?.[0];
  if (!row) throw new Error('Pack not found.');
  const serialized = JSON.stringify(row.questions ?? []);
  if (utf8ByteLength(serialized) > MAX_PACK_BYTES) {
    throw new Error('Pack is too large to install.');
  }
  return {
    category: row.category,
    comparisons: Array.isArray(row.comparisons) ? row.comparisons : [],
    description: row.description,
    difficulty: row.difficulty,
    id: row.id,
    language: row.language,
    lessons: Array.isArray(row.lessons) ? row.lessons : [],
    logo: typeof row.logo === 'string' ? row.logo : '',
    questions: row.questions,
    slug: typeof row.slug === 'string' ? row.slug : '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    terms: Array.isArray(row.terms) ? row.terms : [],
    title: row.title,
    version: row.version,
  };
}
