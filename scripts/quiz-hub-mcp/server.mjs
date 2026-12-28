#!/usr/bin/env node
// Minimal stdio MCP server for the quiz hub: reads/writes Supabase `quiz_packs`
// with the project secret key from the environment (never shipped to browsers).
import { Buffer } from 'node:buffer';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAX_PACK_BYTES, PACK_ID_RE, utf8ByteLength } from '@operon/quiz-core';

import {
  auditPackCatalog,
  loadAndValidatePacks,
  parsePublishArgs,
} from './pack-files.mjs';
import { envConfig, rest, upsertPack } from './supabase-client.mjs';

const LF_BYTE = 10;
const SERVER_INFO = { name: 'quiz-hub', version: '0.1.0' };
export const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
];
export const DEFAULT_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];
export const MAX_LINE_BYTES = 2 * 1024 * 1024;

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isValidRpcId(value) {
  return (
    value === null ||
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

export function negotiateProtocolVersion(requested) {
  if (
    typeof requested === 'string' &&
    SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
  ) {
    return requested;
  }
  return DEFAULT_PROTOCOL_VERSION;
}

function assertSlug(id) {
  if (typeof id !== 'string' || !PACK_ID_RE.test(id)) {
    throw new Error(
      'id must be an alias slug, a lowercase UUID v4, or a 21-char nanoid',
    );
  }
  return id;
}

export const TOOLS = [
  {
    description:
      'List quiz packs in the hub catalog (without questions). Returns id, slug, title, description, category, difficulty, language, logo, tags, version, question_count, published, updated_at.',
    inputSchema: {
      properties: { published: { type: 'boolean' } },
      type: 'object',
    },
    name: 'quiz_packs_list',
  },
  {
    description:
      'Get one quiz pack with its full questions array by id (slug).',
    inputSchema: {
      properties: { id: { type: 'string' } },
      required: ['id'],
      type: 'object',
    },
    name: 'quiz_pack_get',
  },
  {
    description:
      'Create or replace a quiz pack. Strict validation (2-5 non-empty options, valid correctIndices, no duplicate questions, media cap). Unchanged content skips version bump; changes increment version with optimistic concurrency.',
    inputSchema: {
      properties: {
        category: { type: 'string' },
        comparisons: { items: { type: 'object' }, type: 'array' },
        description: { type: 'string' },
        difficulty: { enum: ['easy', 'medium', 'hard'], type: 'string' },
        id: { type: 'string' },
        language: { type: 'string' },
        lessons: { items: { type: 'object' }, type: 'array' },
        logo: { type: 'string' },
        published: { type: 'boolean' },
        questions: { items: { type: 'object' }, type: 'array' },
        slug: { type: 'string' },
        tags: { items: { type: 'string' }, type: 'array' },
        terms: { items: { type: 'object' }, type: 'array' },
        title: { type: 'string' },
      },
      required: ['id', 'title', 'questions'],
      type: 'object',
    },
    name: 'quiz_pack_upsert',
  },
  {
    description: 'Show or hide a quiz pack in the public hub catalog.',
    inputSchema: {
      properties: {
        id: { type: 'string' },
        published: { type: 'boolean' },
      },
      required: ['id', 'published'],
      type: 'object',
    },
    name: 'quiz_pack_publish',
  },
  {
    description: 'Delete a quiz pack permanently.',
    inputSchema: {
      properties: { id: { type: 'string' } },
      required: ['id'],
      type: 'object',
    },
    name: 'quiz_pack_delete',
  },
];

export async function callTool(name, args, options = {}) {
  if (args !== undefined && !isPlainObject(args)) {
    throw new TypeError('Tool arguments must be a plain object.');
  }
  const a = args ?? {};
  const restOptions = {
    config: options.config,
    fetchImpl: options.fetchImpl,
    maxResponseBytes: options.maxResponseBytes,
    timeoutMs: options.timeoutMs,
  };
  if (name === 'quiz_packs_list') {
    if (a.published !== undefined && typeof a.published !== 'boolean') {
      throw new TypeError('published must be a boolean.');
    }
    const filter =
      a.published === undefined ? '' : `&published=eq.${a.published}`;
    return rest(
      'GET',
      `quiz_packs?select=id,slug,title,description,category,difficulty,language,logo,tags,version,question_count,published,updated_at&order=updated_at.desc${filter}`,
      restOptions,
    );
  }
  if (name === 'quiz_pack_get') {
    const id = assertSlug(a.id);
    const rows = await rest(
      'GET',
      `quiz_packs?id=eq.${encodeURIComponent(id)}&select=*`,
      restOptions,
    );
    if (!rows?.length) throw new Error(`Pack '${id}' not found.`);
    return rows[0];
  }
  if (name === 'quiz_pack_upsert') {
    const result = await upsertPack({
      ...restOptions,
      dryRun: false,
      pack: a,
    });
    return result.row;
  }
  if (name === 'quiz_pack_publish') {
    const id = assertSlug(a.id);
    if (typeof a.published !== 'boolean') {
      throw new TypeError('published must be a boolean.');
    }
    const rows = await rest(
      'PATCH',
      `quiz_packs?id=eq.${encodeURIComponent(id)}&select=id,version,published,updated_at`,
      {
        ...restOptions,
        body: { published: a.published, updated_at: new Date().toISOString() },
      },
    );
    if (!rows?.length) throw new Error(`Pack '${id}' not found.`);
    return rows[0];
  }
  if (name === 'quiz_pack_delete') {
    const id = assertSlug(a.id);
    const rows = await rest(
      'DELETE',
      `quiz_packs?id=eq.${encodeURIComponent(id)}&select=id`,
      restOptions,
    );
    if (!rows?.length) throw new Error(`Pack '${id}' not found.`);
    return { deleted: true, id };
  }
  throw new Error(`Unknown tool: ${name}`);
}

export async function handle(msg, options = {}) {
  const { method, params } = msg;
  if (method === 'initialize') {
    if (params !== undefined && !isPlainObject(params)) {
      throw Object.assign(new Error('Invalid params'), { code: -32_602 });
    }
    return {
      capabilities: { tools: {} },
      protocolVersion: negotiateProtocolVersion(params?.protocolVersion),
      serverInfo: SERVER_INFO,
    };
  }
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') {
    if (!isPlainObject(params) || typeof params.name !== 'string') {
      throw Object.assign(new Error('Invalid params'), { code: -32_602 });
    }
    try {
      const result = await callTool(params.name, params.arguments, options);
      return {
        content: [{ text: JSON.stringify(result, null, 2), type: 'text' }],
        isError: false,
      };
    } catch (error) {
      return {
        content: [
          {
            text: error instanceof Error ? error.message : String(error),
            type: 'text',
          },
        ],
        isError: true,
      };
    }
  }
  if (method.startsWith('notifications/')) return undefined;
  throw Object.assign(new Error(`Method not found: ${method}`), {
    code: -32_601,
  });
}

export async function processJsonRpcLine(line, options = {}) {
  const trimmed = line.trim();
  if (!trimmed) return undefined;
  if (utf8ByteLength(line) > (options.maxLineBytes ?? MAX_LINE_BYTES)) {
    return {
      error: {
        code: -32_600,
        message: `Request exceeds ${options.maxLineBytes ?? MAX_LINE_BYTES} bytes limit`,
      },
      id: null,
      jsonrpc: '2.0',
    };
  }
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return {
      error: { code: -32_700, message: 'Parse error' },
      id: null,
      jsonrpc: '2.0',
    };
  }
  if (
    !isPlainObject(msg) ||
    msg.jsonrpc !== '2.0' ||
    typeof msg.method !== 'string' ||
    msg.method.length === 0
  ) {
    return {
      error: { code: -32_600, message: 'Invalid Request' },
      id: isPlainObject(msg) && isValidRpcId(msg.id) ? msg.id : null,
      jsonrpc: '2.0',
    };
  }
  const hasId = Object.hasOwn(msg, 'id') && msg.id !== undefined;
  if (hasId && !isValidRpcId(msg.id)) {
    return {
      error: { code: -32_600, message: 'Invalid Request' },
      id: null,
      jsonrpc: '2.0',
    };
  }
  const responseId = hasId ? msg.id : null;
  try {
    const result = await handle(msg, options);
    if (result !== undefined && hasId) {
      return { id: responseId, jsonrpc: '2.0', result };
    }
    return undefined;
  } catch (error) {
    if (hasId) {
      return {
        error: {
          code: error?.code ?? -32_603,
          message: error instanceof Error ? error.message : String(error),
        },
        id: responseId,
        jsonrpc: '2.0',
      };
    }
    return undefined;
  }
}

export function attachStdioServer(input, output, options = {}) {
  const maxLineBytes = options.maxLineBytes ?? MAX_LINE_BYTES;
  let chunks = [];
  let bufferedBytes = 0;
  let discardingOversized = false;
  let queue = Promise.resolve();

  const writeMsg = (msg) => {
    if (msg !== undefined) {
      output.write(`${JSON.stringify(msg)}\n`);
    }
  };

  const enqueue = (task) => {
    queue = queue.then(task).catch((error) => {
      writeMsg({
        error: {
          code: -32_603,
          message: error instanceof Error ? error.message : String(error),
        },
        id: null,
        jsonrpc: '2.0',
      });
    });
  };

  const enqueueOversized = () => {
    enqueue(() => {
      writeMsg({
        error: {
          code: -32_600,
          message: `Request exceeds ${maxLineBytes} bytes limit`,
        },
        id: null,
        jsonrpc: '2.0',
      });
    });
  };

  input.on('data', (rawChunk) => {
    const buf = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
    let offset = 0;
    while (offset < buf.byteLength) {
      const nl = buf.indexOf(LF_BYTE, offset);
      if (nl === -1) {
        const slice = buf.subarray(offset);
        if (!discardingOversized) {
          if (bufferedBytes + slice.byteLength > maxLineBytes) {
            chunks = [];
            bufferedBytes = 0;
            discardingOversized = true;
            enqueueOversized();
          } else {
            chunks.push(slice);
            bufferedBytes += slice.byteLength;
          }
        }
        break;
      }
      const slice = buf.subarray(offset, nl);
      offset = nl + 1;
      if (discardingOversized) {
        discardingOversized = false;
        continue;
      }
      if (bufferedBytes + slice.byteLength > maxLineBytes) {
        chunks = [];
        bufferedBytes = 0;
        enqueueOversized();
        continue;
      }
      chunks.push(slice);
      const line = Buffer.concat(chunks).toString('utf8');
      chunks = [];
      bufferedBytes = 0;
      enqueue(async () => {
        writeMsg(await processJsonRpcLine(line, options));
      });
    }
  });

  input.on('end', () => {
    if (!discardingOversized && bufferedBytes > 0) {
      const line = Buffer.concat(chunks).toString('utf8');
      chunks = [];
      bufferedBytes = 0;
      enqueue(async () => {
        writeMsg(await processJsonRpcLine(line, options));
      });
    }
  });

  return { waitForIdle: () => queue };
}

export async function cliPublish(args, options = {}) {
  const { dryRun, inputs } = parsePublishArgs(args);
  const packs = loadAndValidatePacks(inputs, options);
  const config = options.config ?? envConfig({ allowAnon: false });
  for (const { expectedId, raw } of packs) {
    const result = await upsertPack({
      config,
      dryRun,
      expectedId,
      fetchImpl: options.fetchImpl,
      maxResponseBytes: options.maxResponseBytes,
      pack: raw,
      timeoutMs: options.timeoutMs,
    });
    if (result.action === 'unchanged') {
      console.log(`unchanged ${result.row.id} v${result.row.version}`);
      continue;
    }
    if (dryRun) {
      const action =
        result.action === 'updated'
          ? `bump v${result.previousVersion} -> v${result.row.version}`
          : 'create v1';
      console.log(
        `[dry-run] ${action} ${result.row.id} (${result.row.question_count} questions)`,
      );
      continue;
    }
    console.log(
      `published ${result.row.id} v${result.row.version} (${result.row.question_count} questions)`,
    );
  }
}

export function cliValidate(inputs, options = {}) {
  const packs = loadAndValidatePacks(inputs, options);
  const { errors, warnings } = auditPackCatalog(packs);
  for (const { payload } of packs) {
    console.log(`ok ${payload.id} (${payload.question_count} questions)`);
  }
  for (const warning of warnings) {
    console.warn(`[warn] ${warning}`);
  }
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
}

export async function cliVerifyRemote(inputs, options = {}) {
  const packs = loadAndValidatePacks(inputs, options);
  const restOptions = {
    allowAnon: true,
    config: options.config,
    fetchImpl: options.fetchImpl,
    maxResponseBytes: options.maxResponseBytes,
    timeoutMs: options.timeoutMs,
  };
  const catalog = await rest(
    'GET',
    'quiz_packs?published=eq.true&select=id,title,question_count,version,updated_at',
    restOptions,
  );
  const byId = new Map(
    (Array.isArray(catalog) ? catalog : []).map((row) => [row.id, row]),
  );

  for (const { payload } of packs) {
    const remote = byId.get(payload.id);
    if (payload.published === true) {
      if (!remote) {
        throw new Error(
          `Published pack '${payload.id}' is missing from public Supabase API.`,
        );
      }
      if (remote.question_count !== payload.question_count) {
        throw new Error(
          `Pack '${payload.id}' question_count mismatch: local=${payload.question_count}, remote=${remote.question_count}`,
        );
      }
      if (remote.title !== payload.title) {
        throw new Error(
          `Pack '${payload.id}' title mismatch: local='${payload.title}', remote='${remote.title}'`,
        );
      }
      const detail = await rest(
        'GET',
        `quiz_packs?id=eq.${encodeURIComponent(payload.id)}&published=eq.true&select=id,questions`,
        restOptions,
      );
      const serialized = JSON.stringify(detail?.[0]?.questions ?? []);
      if (utf8ByteLength(serialized) > MAX_PACK_BYTES) {
        throw new Error(
          `Remote pack '${payload.id}' exceeds ${MAX_PACK_BYTES} bytes.`,
        );
      }
      console.log(
        `verified ${payload.id} v${remote.version} (${remote.question_count} questions)`,
      );
    } else if (payload.published === false && remote) {
      throw new Error(
        `Unpublished pack '${payload.id}' is unexpectedly exposed on public API.`,
      );
    }
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const selfPath = fileURLToPath(import.meta.url);
  try {
    return realpathSync(process.argv[1]) === realpathSync(selfPath);
  } catch {
    return resolve(process.argv[1]) === resolve(selfPath);
  }
}

if (isMainModule()) {
  const cliMode = process.argv[2];
  if (
    cliMode === 'publish' ||
    cliMode === 'validate' ||
    cliMode === 'verify-remote'
  ) {
    const args = process.argv.slice(3);
    try {
      if (cliMode === 'publish') await cliPublish(args);
      else if (cliMode === 'verify-remote') await cliVerifyRemote(args);
      else cliValidate(args);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  } else {
    attachStdioServer(process.stdin, process.stdout);
  }
}
