import type { HubPackInput, HubPackSummary } from './quiz-repo';

import {
  buildSupabaseHeaders,
  MAX_PACK_BYTES,
  sliceHttpError,
  utf8ByteLength,
} from '@operon/quiz-core';

interface SupabaseCatalogRow {
  category: string;
  comparisons?: unknown;
  description: string;
  difficulty: string;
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

interface SupabasePackRow extends SupabaseCatalogRow {
  questions: unknown;
}

const CATALOG_COLUMNS =
  'id,slug,title,description,category,difficulty,language,logo,tags,version,question_count,updated_at';
const CATALOG_WITH_LEARNING_COLUMNS = `${CATALOG_COLUMNS},lessons,terms,comparisons`;
const MAX_CATALOG_BYTES = 2_000_000;
const MAX_PACK_RESPONSE_BYTES = MAX_PACK_BYTES * 2;
const LOCALHOST_HOSTS = new Set(['127.0.0.1', '::1', '[::1]', 'localhost']);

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
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(
      `Quiz Hub request failed (${sliceHttpError(res.status, detail, 120)})`,
    );
  }
  const declaredLength = res.headers.get('content-length');
  if (declaredLength !== null) {
    const bytes = Number.parseInt(declaredLength, 10);
    if (Number.isFinite(bytes) && bytes > options.maxBytes) {
      throw new Error('Quiz Hub response exceeds maximum allowed size.');
    }
  }
  const rawText = await res.text();
  if (utf8ByteLength(rawText) > options.maxBytes) {
    throw new Error('Quiz Hub response exceeds maximum allowed size.');
  }
  return JSON.parse(rawText) as unknown;
}

function hasLearningContent(row: SupabaseCatalogRow): boolean {
  return (
    (Array.isArray(row.lessons) && row.lessons.length > 0) ||
    (Array.isArray(row.terms) && row.terms.length > 0) ||
    (Array.isArray(row.comparisons) && row.comparisons.length > 0)
  );
}

function toSummary(row: SupabaseCatalogRow): HubPackSummary {
  return {
    category: row.category,
    description: row.description,
    difficulty: row.difficulty,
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

export async function fetchHubCatalog(
  signal?: AbortSignal,
): Promise<HubPackSummary[]> {
  const rows = (await hubGet(
    `quiz_packs?published=eq.true&select=${CATALOG_WITH_LEARNING_COLUMNS}&order=updated_at.desc`,
    { maxBytes: MAX_CATALOG_BYTES, signal },
  )) as SupabaseCatalogRow[];
  return (Array.isArray(rows) ? rows : []).map((row) => toSummary(row));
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
  const encoded = encodeURIComponent(slug);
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
