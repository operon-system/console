import type { HubPackInput, HubPackSummary } from './quiz-repo';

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
const MAX_PACK_BYTES = 400_000;

function hubConfig(): null | { key: string; url: string } {
  const url = (import.meta.env.VITE_QUIZ_HUB_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const key = (import.meta.env.VITE_QUIZ_HUB_KEY ?? '').trim();
  return url && key ? { key, url } : null;
}

export function isHubConfigured(): boolean {
  return hubConfig() !== null;
}

async function hubGet(query: string): Promise<unknown> {
  const config = hubConfig();
  if (!config) throw new Error('Quiz Hub is not configured.');
  const res = await fetch(`${config.url}/rest/v1/${query}`, {
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
    },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(
      `Quiz Hub request failed (${res.status})${detail ? `: ${detail.slice(0, 120)}` : ''}`,
    );
  }
  return res.json();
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

export async function fetchHubCatalog(): Promise<HubPackSummary[]> {
  const rows = (await hubGet(
    `quiz_packs?published=eq.true&select=${CATALOG_WITH_LEARNING_COLUMNS}&order=updated_at.desc`,
  )) as SupabaseCatalogRow[];
  return (Array.isArray(rows) ? rows : []).map((row) => toSummary(row));
}

async function hubPackRows(key: string): Promise<SupabasePackRow[]> {
  const encoded = encodeURIComponent(key);
  return (await hubGet(
    `quiz_packs?id=eq.${encoded}&published=eq.true&select=${CATALOG_COLUMNS},questions,lessons,terms,comparisons`,
  )) as SupabasePackRow[];
}

async function hubPackRowsBySlug(slug: string): Promise<SupabasePackRow[]> {
  const encoded = encodeURIComponent(slug);
  return (await hubGet(
    `quiz_packs?slug=eq.${encoded}&published=eq.true&select=${CATALOG_COLUMNS},questions,lessons,terms,comparisons`,
  )) as SupabasePackRow[];
}

export async function fetchHubPack(idOrSlug: string): Promise<HubPackInput> {
  let rows = await hubPackRows(idOrSlug);
  if (!rows?.[0]) rows = await hubPackRowsBySlug(idOrSlug);
  const row = rows?.[0];
  if (!row) throw new Error('Pack not found.');
  const serialized = JSON.stringify(row.questions ?? []);
  if (serialized.length > MAX_PACK_BYTES) {
    throw new Error('Pack is too large to install.');
  }
  return {
    category: row.category,
    description: row.description,
    difficulty: row.difficulty,
    id: row.id,
    language: row.language,
    logo: typeof row.logo === 'string' ? row.logo : '',
    questions: row.questions,
    slug: typeof row.slug === 'string' ? row.slug : '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    title: row.title,
    version: row.version,
    comparisons: Array.isArray(row.comparisons) ? row.comparisons : [],
    lessons: Array.isArray(row.lessons) ? row.lessons : [],
    terms: Array.isArray(row.terms) ? row.terms : [],
  };
}
