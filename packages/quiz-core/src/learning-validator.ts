import type {
  QuizComparison,
  QuizComparisonRow,
  QuizLesson,
  QuizTermCard,
} from './types.ts';

export const TOPIC_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

const VALID_LESSON_KEYS = new Set([
  'analogy',
  'code',
  'id',
  'summary',
  'terms',
  'title',
  'topic',
]);
const VALID_TERM_KEYS = new Set([
  'analogy',
  'confuseWith',
  'definition',
  'example',
  'term',
  'topic',
]);
const VALID_COMPARISON_KEYS = new Set([
  'analogy',
  'columns',
  'id',
  'rows',
  'title',
]);
const VALID_COMPARISON_ROW_KEYS = new Set(['a', 'aspect', 'b']);

function requireText(
  raw: unknown,
  field: string,
  max: number,
  required = false,
): string {
  if (raw === undefined && !required) return '';
  if (typeof raw !== 'string') throw new Error(`${field} must be a string.`);
  const value = raw.trim();
  if (required && !value) throw new Error(`${field} is required.`);
  if (value.length > max) {
    throw new Error(`${field} must be at most ${max} chars.`);
  }
  return value;
}

function requireSlug(raw: unknown, field: string): string {
  if (typeof raw !== 'string' || !TOPIC_RE.test(raw.trim())) {
    throw new Error(`${field} must be a lowercase slug.`);
  }
  return raw.trim();
}

export function normalizePackComparisons(raw: unknown): QuizComparison[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 30) {
    throw new Error('comparisons must be an array of at most 30 items.');
  }
  const out: QuizComparison[] = [];
  for (const [i, item] of raw.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`comparison ${n}: must be an object.`);
    }
    const o = item as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (!VALID_COMPARISON_KEYS.has(key)) {
        throw new Error(`comparison ${n}: unknown field '${key}'.`);
      }
    }
    if (
      !Array.isArray(o.columns) ||
      o.columns.length !== 2 ||
      typeof o.columns[0] !== 'string' ||
      typeof o.columns[1] !== 'string' ||
      !o.columns[0].trim() ||
      !o.columns[1].trim()
    ) {
      throw new Error(
        `comparison ${n}: columns must be exactly 2 non-empty strings.`,
      );
    }
    const col0 = requireText(
      o.columns[0],
      `comparison ${n}: columns[0]`,
      60,
      true,
    );
    const col1 = requireText(
      o.columns[1],
      `comparison ${n}: columns[1]`,
      60,
      true,
    );
    if (!Array.isArray(o.rows) || o.rows.length === 0 || o.rows.length > 20) {
      throw new Error(`comparison ${n}: rows must be an array of 1-20 items.`);
    }
    const rows: QuizComparisonRow[] = [];
    for (const [ri, row] of o.rows.entries()) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`comparison ${n}: row ${ri + 1} must be an object.`);
      }
      const r = row as Record<string, unknown>;
      for (const key of Object.keys(r)) {
        if (!VALID_COMPARISON_ROW_KEYS.has(key)) {
          throw new Error(
            `comparison ${n}: row ${ri + 1} unknown field '${key}'.`,
          );
        }
      }
      rows.push({
        a: requireText(r.a, `comparison ${n}: row ${ri + 1} a`, 300, true),
        aspect: requireText(
          r.aspect,
          `comparison ${n}: row ${ri + 1} aspect`,
          120,
          true,
        ),
        b: requireText(r.b, `comparison ${n}: row ${ri + 1} b`, 300, true),
      });
    }
    const comparison: QuizComparison = {
      columns: [col0, col1],
      rows,
      title: requireText(o.title, `comparison ${n}: title`, 120, true),
    };
    const analogy = requireText(o.analogy, `comparison ${n}: analogy`, 500);
    if (analogy) comparison.analogy = analogy;
    if (o.id !== undefined)
      comparison.id = requireSlug(o.id, `comparison ${n}: id`);
    out.push(comparison);
  }
  return out;
}

export function normalizePackLessons(raw: unknown): QuizLesson[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 50) {
    throw new Error('lessons must be an array of at most 50 items.');
  }
  const out: QuizLesson[] = [];
  const ids = new Set<string>();
  for (const [i, item] of raw.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`lesson ${n}: must be an object.`);
    }
    const o = item as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (!VALID_LESSON_KEYS.has(key)) {
        throw new Error(`lesson ${n}: unknown field '${key}'.`);
      }
    }
    const id = requireSlug(o.id, `lesson ${n}: id`);
    if (ids.has(id)) throw new Error(`lesson ${n}: duplicate id '${id}'.`);
    ids.add(id);
    let terms: string[] = [];
    if (o.terms !== undefined) {
      if (!Array.isArray(o.terms) || o.terms.length > 20) {
        throw new Error(
          `lesson ${n}: terms must be an array of at most 20 strings.`,
        );
      }
      terms = o.terms.map((t, ti) =>
        requireText(t, `lesson ${n}: terms[${ti}]`, 60, true),
      );
    }
    out.push({
      analogy: requireText(o.analogy, `lesson ${n}: analogy`, 600),
      code: requireText(o.code, `lesson ${n}: code`, 2000),
      id,
      summary: requireText(o.summary, `lesson ${n}: summary`, 1600, true),
      terms,
      title: requireText(o.title, `lesson ${n}: title`, 120, true),
      topic: requireSlug(o.topic, `lesson ${n}: topic`),
    });
  }
  return out;
}

export function normalizePackTerms(raw: unknown): QuizTermCard[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 100) {
    throw new Error('terms must be an array of at most 100 items.');
  }
  const out: QuizTermCard[] = [];
  for (const [i, item] of raw.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`term ${n}: must be an object.`);
    }
    const o = item as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (!VALID_TERM_KEYS.has(key)) {
        throw new Error(`term ${n}: unknown field '${key}'.`);
      }
    }
    const card: QuizTermCard = {
      definition: requireText(o.definition, `term ${n}: definition`, 400, true),
      term: requireText(o.term, `term ${n}: term`, 80, true),
    };
    const analogy = requireText(o.analogy, `term ${n}: analogy`, 400);
    if (analogy) card.analogy = analogy;
    const confuseWith = requireText(
      o.confuseWith,
      `term ${n}: confuseWith`,
      300,
    );
    if (confuseWith) card.confuseWith = confuseWith;
    const example = requireText(o.example, `term ${n}: example`, 400);
    if (example) card.example = example;
    if (o.topic !== undefined) {
      card.topic = requireSlug(o.topic, `term ${n}: topic`);
    }
    out.push(card);
  }
  return out;
}
