import type {
  CreateQuizRequest,
  QuizDetailRecord,
  UpsertQuizQuestionInput,
} from '@operon/quiz-core';

import { OPERON_ECOSYSTEM_URLS } from '@operon/constants';
import { normalizeDifficulty, parseQuizJsonQuestions } from '@operon/quiz-core';

export const SHARE_HASH_PREFIX = '#import=';
export const MAX_SHARE_ENCODED_CHARS = 32_000;
export const MAX_SHARE_DECOMPRESSED_BYTES = 200_000;
export const QR_SAFE_MAX_URL_LENGTH = 2200;

interface SharedQuizPayloadV1 {
  category: string;
  description: string;
  difficulty: string;
  questions: Array<Record<string, unknown>>;
  tags: string[];
  title: string;
  v: 1;
}

export interface EncodedShareUrl {
  encodedLength: number;
  qrSafe: boolean;
  url: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x80_00;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCodePoint(...slice);
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  if (!/^[A-Za-z0-9\-_]+$/.test(input)) {
    throw new Error('Invalid characters in shared quiz link.');
  }
  const padded = input
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.codePointAt(i) ?? 0;
  }
  return out;
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    throw new TypeError(
      'This browser does not support compressed share links.',
    );
  }
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  const writePromise = writer
    .write(copy)
    .then(() => writer.close())
    .catch(() => {});
  const buf = await new Response(stream.readable).arrayBuffer();
  await writePromise;
  return new Uint8Array(buf);
}

async function inflateBytesBounded(
  input: Uint8Array,
  maxBytes: number,
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new TypeError(
      'This browser does not support compressed share links.',
    );
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  const writePromise = writer
    .write(copy)
    .then(() => writer.close())
    .catch(() => {});

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Shared quiz payload exceeds maximum allowed size.');
      }
      chunks.push(value);
    }
  } finally {
    await writePromise;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function toCompactQuestion(
  q: QuizDetailRecord['questions'][number],
): Record<string, unknown> {
  const item: Record<string, unknown> = {
    correctIndices: q.correctIndices,
    options: q.options,
    question: q.question,
  };
  if (q.questionType && q.questionType !== 'single') {
    item.questionType = q.questionType;
  }
  if (q.explanation) item.explanation = q.explanation;
  if (q.hint) item.hint = q.hint;
  if (q.analogy) item.analogy = q.analogy;
  if (q.topic) item.topic = q.topic;
  if (q.level) item.level = q.level;
  if (q.durationSeconds && q.durationSeconds !== 45) {
    item.durationSeconds = q.durationSeconds;
  }
  if (q.points && q.points !== 1) item.points = q.points;
  // Omit inline image_data blobs so share links remain compact and safe for URLs/QR.
  if (q.mediaType === 'code' && q.mediaContent) {
    item.mediaType = 'code';
    item.mediaContent = q.mediaContent;
  }
  return item;
}

export function extractShareTokenFromHash(hash: string): null | string {
  if (!hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const token = hash.slice(SHARE_HASH_PREFIX.length).trim();
  return token || null;
}

/** Extracts a canonical Hub pack id from `quiz.source` (e.g. `hub:sql-deep-dive-vi@1`). */
export function parseHubSourcePackId(source?: null | string): null | string {
  if (!source) return null;
  const match = /^hub:([^@\s]+)(?:@\d+)?$/.exec(source.trim());
  return match?.[1] ?? null;
}

export function buildHubPackShareUrl(
  pack: {
    id: string;
    slug?: string;
  },
  originOverride?: string,
): string {
  const origin =
    originOverride ??
    (globalThis.window === undefined
      ? OPERON_ECOSYSTEM_URLS.quiz
      : window.location.origin);
  return `${origin}/pack/${encodeURIComponent(pack.slug || pack.id)}`;
}

export async function buildSharedQuizUrl(
  quiz: QuizDetailRecord,
  baseUrl?: string,
): Promise<EncodedShareUrl> {
  const hubPackId = parseHubSourcePackId(quiz.source);
  if (hubPackId) {
    let origin: string | undefined;
    if (baseUrl) {
      try {
        origin = new URL(baseUrl).origin;
      } catch {
        origin = undefined;
      }
    }
    const url = buildHubPackShareUrl({ id: hubPackId }, origin);
    return {
      encodedLength: 0,
      qrSafe: url.length <= QR_SAFE_MAX_URL_LENGTH,
      url,
    };
  }
  const payload: SharedQuizPayloadV1 = {
    category: quiz.category || 'general',
    description: quiz.description || '',
    difficulty: normalizeDifficulty(quiz.difficulty),
    questions: quiz.questions.map((q) => toCompactQuestion(q)),
    tags: quiz.tags ?? [],
    title: quiz.title,
    v: 1,
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  if (jsonBytes.byteLength > MAX_SHARE_DECOMPRESSED_BYTES) {
    throw new Error('Quiz is too large to share via URL. Export JSON instead.');
  }
  const compressed = await deflateBytes(jsonBytes);
  const encoded = bytesToBase64Url(compressed);
  if (encoded.length > MAX_SHARE_ENCODED_CHARS) {
    throw new Error('Quiz is too large to share via URL. Export JSON instead.');
  }
  const originBase =
    baseUrl ??
    (globalThis.window === undefined
      ? `${OPERON_ECOSYSTEM_URLS.quiz}/`
      : `${window.location.origin}${window.location.pathname}`);
  const url = `${originBase}${SHARE_HASH_PREFIX}${encoded}`;
  return {
    encodedLength: encoded.length,
    qrSafe: url.length <= QR_SAFE_MAX_URL_LENGTH,
    url,
  };
}

export async function decodeSharedQuizFromHash(
  hash: string,
): Promise<CreateQuizRequest> {
  const token = extractShareTokenFromHash(hash);
  if (!token) throw new Error('Missing shared quiz payload.');
  if (token.length > MAX_SHARE_ENCODED_CHARS) {
    throw new Error('Shared quiz link exceeds maximum allowed length.');
  }
  const compressed = base64UrlToBytes(token);
  const rawBytes = await inflateBytesBounded(
    compressed,
    MAX_SHARE_DECOMPRESSED_BYTES,
  );
  const parsed = JSON.parse(new TextDecoder().decode(rawBytes)) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError('Shared quiz payload must be an object.');
  }
  const record = parsed as Record<string, unknown>;
  if (record.v !== 1) {
    throw new Error('Unsupported shared quiz link version.');
  }
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  if (!title) throw new Error('Shared quiz is missing a title.');
  if (!Array.isArray(record.questions) || record.questions.length === 0) {
    throw new Error('Shared quiz contains no questions.');
  }
  const questions: UpsertQuizQuestionInput[] = parseQuizJsonQuestions(
    JSON.stringify(record.questions),
  );
  if (questions.length === 0) {
    throw new Error('Shared quiz contains no valid questions.');
  }
  const tags = Array.isArray(record.tags)
    ? record.tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10)
    : [];

  return {
    category:
      typeof record.category === 'string' && record.category.trim()
        ? record.category.trim()
        : 'general',
    description:
      typeof record.description === 'string' ? record.description.trim() : '',
    difficulty:
      typeof record.difficulty === 'string'
        ? normalizeDifficulty(record.difficulty)
        : 'medium',
    questions,
    source: 'share',
    tags,
    title,
  };
}
