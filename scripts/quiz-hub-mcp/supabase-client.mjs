import { Buffer } from 'node:buffer';

import {
  buildSupabaseHeaders,
  MAX_PACK_BYTES,
  sliceHttpError,
  utf8ByteLength,
  validateQuizPack,
} from '@operon/quiz-core';

export const DEFAULT_TIMEOUT_MS = 15_000;
export const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
export const MAX_UPSERT_ATTEMPTS = 3;

const ERROR_BODY_READ_BYTES = 4096;
const LOCAL_HTTP_HOSTS = new Set(['127.0.0.1', 'localhost']);

/** Validate Supabase URL: HTTPS required, HTTP allowed only for local testing. */
export function validateSupabaseUrl(rawUrl) {
  const normalized = String(rawUrl ?? '')
    .trim()
    .replace(/\/+$/, '');
  if (!normalized) {
    throw new Error('Supabase URL must not be empty.');
  }
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error(`Invalid Supabase URL: '${normalized}'.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Supabase URL must not contain embedded credentials.');
  }
  if (parsed.protocol === 'https:') {
    return normalized;
  }
  if (
    parsed.protocol === 'http:' &&
    LOCAL_HTTP_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return normalized;
  }
  throw new Error(
    `Supabase URL must use https:// (http:// is allowed only for 127.0.0.1 or localhost): '${normalized}'.`,
  );
}

/** Resolve Supabase endpoint config from env without ever escalating anon to secret. */
export function envConfig({ allowAnon = false, env = process.env } = {}) {
  const rawUrl = allowAnon
    ? (env.VITE_QUIZ_HUB_URL ?? env.SUPABASE_URL ?? '')
    : (env.SUPABASE_URL ?? env.VITE_QUIZ_HUB_URL ?? '');
  const key = (
    allowAnon ? (env.VITE_QUIZ_HUB_KEY ?? '') : (env.SUPABASE_SECRET_KEY ?? '')
  ).trim();
  if (!rawUrl.trim() || !key) {
    throw new Error(
      allowAnon
        ? 'VITE_QUIZ_HUB_URL (or SUPABASE_URL) and VITE_QUIZ_HUB_KEY must be set.'
        : 'SUPABASE_URL (or VITE_QUIZ_HUB_URL) and SUPABASE_SECRET_KEY must be set.',
    );
  }
  return { key, url: validateSupabaseUrl(rawUrl) };
}

export function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .toSorted();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function comparablePayload(payload) {
  return {
    category: payload.category,
    comparisons: payload.comparisons ?? [],
    description: payload.description,
    difficulty: payload.difficulty,
    language: payload.language,
    lessons: payload.lessons ?? [],
    logo: payload.logo,
    question_count: payload.question_count,
    questions: payload.questions,
    slug: payload.slug ?? '',
    tags: payload.tags,
    terms: payload.terms ?? [],
    title: payload.title,
  };
}

async function readTextWithLimit(res, maxBytes, { truncate = false } = {}) {
  const contentLengthHeader = res.headers?.get?.('content-length');
  if (
    !truncate &&
    contentLengthHeader !== null &&
    contentLengthHeader !== undefined
  ) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      await res.body?.cancel?.();
      throw new Error(`Supabase response exceeds ${maxBytes} bytes.`);
    }
  }

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk =
          value instanceof Uint8Array ? value : new Uint8Array(value);
        if (totalBytes + chunk.byteLength > maxBytes) {
          if (truncate) {
            const remaining = maxBytes - totalBytes;
            if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
            await reader.cancel();
            break;
          }
          await reader.cancel();
          throw new Error(`Supabase response exceeds ${maxBytes} bytes.`);
        }
        chunks.push(chunk);
        totalBytes += chunk.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.byteLength > maxBytes) {
    if (truncate) return buffer.subarray(0, maxBytes).toString('utf8');
    throw new Error(`Supabase response exceeds ${maxBytes} bytes.`);
  }
  return buffer.toString('utf8');
}

export async function rest(
  method,
  path,
  {
    allowAnon = false,
    body,
    config,
    fetchImpl = globalThis.fetch,
    maxResponseBytes = MAX_RESPONSE_BYTES,
    prefer,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {},
) {
  const resolved = config ?? envConfig({ allowAnon });
  const url = validateSupabaseUrl(resolved.url);
  const key = String(resolved.key ?? '').trim();
  if (!key) {
    throw new Error('Supabase API key must be set.');
  }
  const headers = buildSupabaseHeaders({
    apiKey: key,
    ...(body === undefined ? {} : { contentType: 'application/json' }),
    ...(prefer ? { prefer } : {}),
  });
  const init = {
    headers,
    method,
    signal: AbortSignal.timeout(timeoutMs),
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  const res = await fetchImpl(`${url}/rest/v1/${path}`, init);
  if (!res.ok) {
    const errText = await readTextWithLimit(res, ERROR_BODY_READ_BYTES, {
      truncate: true,
    });
    throw Object.assign(
      new Error(`Supabase ${sliceHttpError(res.status, errText)}`),
      { status: res.status },
    );
  }
  const text = await readTextWithLimit(res, maxResponseBytes, {
    truncate: false,
  });
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `Supabase returned invalid JSON (${sliceHttpError(res.status, text)})`,
    );
  }
}

function summarizeRow(row) {
  return {
    id: row.id,
    published: Boolean(row.published),
    question_count: row.question_count,
    updated_at: row.updated_at,
    version: row.version,
  };
}

/**
 * Validate, deduplicate unchanged content, and upsert a quiz pack with
 * optimistic concurrency control (`version=eq.<oldVersion>`).
 */
export async function upsertPack({
  config,
  dryRun = false,
  expectedId,
  fetchImpl = globalThis.fetch,
  maxResponseBytes = MAX_RESPONSE_BYTES,
  pack,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const payload = validateQuizPack(pack, {
    expectedId,
    maxBytes: MAX_PACK_BYTES,
  });
  const serializedBytes = utf8ByteLength(JSON.stringify(payload));
  if (serializedBytes > MAX_PACK_BYTES) {
    throw new Error(
      `Pack payload (${serializedBytes} bytes) exceeds ${MAX_PACK_BYTES} bytes limit.`,
    );
  }
  const resolvedConfig = config ?? envConfig({ allowAnon: false });
  const encodedId = encodeURIComponent(payload.id);
  const requestOptions = {
    config: resolvedConfig,
    fetchImpl,
    maxResponseBytes,
    timeoutMs,
  };

  for (let attempt = 1; attempt <= MAX_UPSERT_ATTEMPTS; attempt += 1) {
    const existing = await rest(
      'GET',
      `quiz_packs?id=eq.${encodedId}&select=*`,
      requestOptions,
    );
    const current = Array.isArray(existing) ? existing[0] : undefined;
    const nextPublished =
      payload.published === null
        ? Boolean(current?.published ?? false)
        : payload.published;
    const same =
      current !== undefined &&
      Boolean(current.published) === nextPublished &&
      stableStringify(comparablePayload(payload)) ===
        stableStringify(comparablePayload(current));
    if (same) {
      return {
        action: 'unchanged',
        previousVersion: current.version,
        row: summarizeRow(current),
      };
    }

    const oldVersion = current ? current.version : null;
    const nextVersion = current ? current.version + 1 : 1;
    const row = {
      ...payload,
      published: nextPublished,
      updated_at: new Date().toISOString(),
      version: nextVersion,
    };

    if (dryRun) {
      return {
        action: current ? 'updated' : 'created',
        previousVersion: oldVersion,
        row: summarizeRow(row),
      };
    }

    let saved;
    try {
      if (current) {
        const { id: _id, ...patchBody } = row;
        saved = await rest(
          'PATCH',
          `quiz_packs?id=eq.${encodedId}&version=eq.${encodeURIComponent(String(oldVersion))}&select=id,version,question_count,published,updated_at`,
          {
            ...requestOptions,
            body: patchBody,
            prefer: 'return=representation',
          },
        );
      } else {
        saved = await rest(
          'POST',
          'quiz_packs?select=id,version,question_count,published,updated_at',
          {
            ...requestOptions,
            body: row,
            prefer: 'return=representation',
          },
        );
      }
    } catch (error) {
      if (error?.status === 409) {
        continue;
      }
      throw error;
    }

    if (Array.isArray(saved) && saved.length > 0) {
      return {
        action: current ? 'updated' : 'created',
        previousVersion: oldVersion,
        row: saved[0],
      };
    }
  }

  throw new Error(
    `Conflict updating pack '${payload.id}' after ${MAX_UPSERT_ATTEMPTS} attempts.`,
  );
}
