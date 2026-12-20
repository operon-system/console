#!/usr/bin/env node
// Minimal stdio MCP server for the quiz hub: reads/writes Supabase `quiz_packs`
// with the project secret key from the environment (never shipped to browsers).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import readline from 'node:readline';

import {
  MAX_PACK_BYTES,
  PACK_ID_RE,
  validateQuizPack,
} from '@operon/quiz-core';

const SERVER_INFO = { name: 'quiz-hub', version: '0.1.0' };
const PROTOCOL_VERSION = '2025-06-18';

function envConfig({ allowAnon = false } = {}) {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_QUIZ_HUB_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const key = (
    allowAnon
      ? (process.env.VITE_QUIZ_HUB_KEY ?? process.env.SUPABASE_SECRET_KEY ?? '')
      : (process.env.SUPABASE_SECRET_KEY ?? '')
  ).trim();
  if (!url || !key) {
    throw new Error(
      allowAnon
        ? 'VITE_QUIZ_HUB_URL (or SUPABASE_URL) and VITE_QUIZ_HUB_KEY must be set.'
        : 'SUPABASE_URL (or VITE_QUIZ_HUB_URL) and SUPABASE_SECRET_KEY must be set.',
    );
  }
  return { key, url };
}

async function rest(method, path, { allowAnon = false, body, prefer } = {}) {
  const { key, url } = envConfig({ allowAnon });
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const init = { headers, method };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await fetch(`${url}/rest/v1/${path}`, init);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text) : null;
}

function assertSlug(id) {
  if (typeof id !== 'string' || !PACK_ID_RE.test(id)) {
    throw new Error(
      'id must be an alias slug, a lowercase UUID v4, or a 21-char nanoid',
    );
  }
  return id;
}

function stableStringify(value) {
  if (Array.isArray(value))
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).toSorted();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function normalizePackInput(a, expectedId) {
  return validateQuizPack(a, { expectedId, maxBytes: MAX_PACK_BYTES });
}

function comparablePayload(payload) {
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

const TOOLS = [
  {
    description:
      'List quiz packs in the hub catalog (without questions). Returns id, title, description, category, difficulty, language, logo, tags, version, question_count, published, updated_at.',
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
      'Create or replace a quiz pack. Strict validation (2-5 non-empty options, valid correctIndices, no duplicate questions, media cap). Bumping an existing id increments version automatically so learners see the Update button.',
    inputSchema: {
      properties: {
        category: { type: 'string' },
        description: { type: 'string' },
        difficulty: { enum: ['easy', 'medium', 'hard'], type: 'string' },
        id: { type: 'string' },
        language: { type: 'string' },
        logo: { type: 'string' },
        published: { type: 'boolean' },
        questions: { items: { type: 'object' }, type: 'array' },
        tags: { items: { type: 'string' }, type: 'array' },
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

async function callTool(name, args) {
  const a = args ?? {};
  if (name === 'quiz_packs_list') {
    const filter =
      a.published === undefined ? '' : `&published=eq.${Boolean(a.published)}`;
    return rest(
      'GET',
      `quiz_packs?select=id,title,description,category,difficulty,language,logo,tags,version,question_count,published,updated_at&order=updated_at.desc${filter}`,
    );
  }
  if (name === 'quiz_pack_get') {
    const id = assertSlug(a.id);
    const rows = await rest(
      'GET',
      `quiz_packs?id=eq.${encodeURIComponent(id)}&select=*`,
    );
    if (!rows?.length) throw new Error(`Pack '${id}' not found.`);
    return rows[0];
  }
  if (name === 'quiz_pack_upsert') {
    const payload = normalizePackInput(a);
    const existing = await rest(
      'GET',
      `quiz_packs?id=eq.${encodeURIComponent(payload.id)}&select=id,version,published`,
    );
    const current = existing?.[0];
    const row = {
      ...payload,
      published:
        payload.published === null
          ? Boolean(current?.published ?? false)
          : payload.published,
      updated_at: new Date().toISOString(),
      version: current ? current.version + 1 : 1,
    };
    const saved = await rest(
      'POST',
      'quiz_packs?on_conflict=id&select=id,version,question_count,published,updated_at',
      {
        body: row,
        prefer: 'resolution=merge-duplicates,return=representation',
      },
    );
    return saved?.[0] ?? row;
  }
  if (name === 'quiz_pack_publish') {
    const id = assertSlug(a.id);
    if (typeof a.published !== 'boolean')
      throw new Error('published must be a boolean.');
    const rows = await rest(
      'PATCH',
      `quiz_packs?id=eq.${encodeURIComponent(id)}&select=id,version,published,updated_at`,
      {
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
    );
    if (!rows?.length) throw new Error(`Pack '${id}' not found.`);
    return { deleted: true, id };
  }
  throw new Error(`Unknown tool: ${name}`);
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handle(msg) {
  const { method, params } = msg;
  if (method === 'initialize') {
    return {
      capabilities: { tools: {} },
      protocolVersion: params?.protocolVersion ?? PROTOCOL_VERSION,
      serverInfo: SERVER_INFO,
    };
  }
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') {
    try {
      const result = await callTool(params?.name, params?.arguments);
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
  if (method?.startsWith('notifications/')) return undefined;
  throw Object.assign(new Error(`Method not found: ${method}`), {
    code: -32_601,
  });
}

function resolvePackFiles(inputs) {
  const files = [];
  for (const target of inputs) {
    const stat = statSync(target, { throwIfNoEntry: false });
    if (stat?.isDirectory()) {
      for (const entry of readdirSync(target).toSorted()) {
        if (entry.endsWith('.json') && !entry.endsWith('.schema.json')) {
          files.push(join(target, entry));
        }
      }
    } else if (stat?.isFile()) {
      if (!target.endsWith('.schema.json')) files.push(target);
    } else {
      throw new Error(`Path not found: ${target}`);
    }
  }
  return files;
}

function loadAndValidatePacks(inputs) {
  const files = resolvePackFiles(inputs);
  if (files.length === 0) {
    throw new Error('No quiz pack JSON files found.');
  }
  const seen = new Set();
  return files.map((file) => {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const expectedId = basename(file, '.json');
    const payload = normalizePackInput(raw, expectedId);
    if (seen.has(payload.id)) {
      throw new Error(`Duplicate pack id '${payload.id}'.`);
    }
    seen.add(payload.id);
    return { file, payload };
  });
}

async function cliPublish(args) {
  const dryRun = args.includes('--dry-run');
  const inputs = args.filter((arg) => arg !== '--dry-run');
  const packs = loadAndValidatePacks(inputs);
  for (const { payload } of packs) {
    const existing = await rest(
      'GET',
      `quiz_packs?id=eq.${encodeURIComponent(payload.id)}&select=*`,
    );
    const current = existing?.[0];
    const same =
      current &&
      Boolean(current.published) ===
        Boolean(payload.published ?? current.published) &&
      stableStringify(comparablePayload(payload)) ===
        stableStringify(comparablePayload(current));
    if (same) {
      console.log(`unchanged ${payload.id} v${current.version}`);
      continue;
    }
    const nextVersion = current ? current.version + 1 : 1;
    if (dryRun) {
      const action = current
        ? `bump v${current.version} -> v${nextVersion}`
        : 'create v1';
      console.log(
        `[dry-run] ${action} ${payload.id} (${payload.question_count} questions)`,
      );
      continue;
    }
    const row = {
      ...payload,
      published:
        payload.published === null
          ? Boolean(current?.published ?? false)
          : payload.published,
      updated_at: new Date().toISOString(),
      version: nextVersion,
    };
    const saved = await rest(
      'POST',
      'quiz_packs?on_conflict=id&select=id,version,question_count,published',
      {
        body: row,
        prefer: 'resolution=merge-duplicates,return=representation',
      },
    );
    const out = saved?.[0] ?? row;
    console.log(
      `published ${out.id} v${out.version} (${out.question_count} questions)`,
    );
  }
}

function cliValidate(inputs) {
  const packs = loadAndValidatePacks(inputs);
  for (const { payload } of packs) {
    console.log(`ok ${payload.id} (${payload.question_count} questions)`);
  }
}

async function cliVerifyRemote(inputs) {
  const packs = loadAndValidatePacks(inputs);
  const catalog = await rest(
    'GET',
    'quiz_packs?published=eq.true&select=id,title,question_count,version,updated_at',
    { allowAnon: true },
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
        { allowAnon: true },
      );
      const serialized = JSON.stringify(detail?.[0]?.questions ?? []);
      if (serialized.length > MAX_PACK_BYTES) {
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
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      send({
        error: { code: -32_700, message: 'Parse error' },
        id: null,
        jsonrpc: '2.0',
      });
      return;
    }
    try {
      const result = await handle(msg);
      if (result !== undefined && msg.id !== undefined) {
        send({ id: msg.id, jsonrpc: '2.0', result });
      }
    } catch (error) {
      if (msg.id !== undefined) {
        send({
          error: {
            code: error.code ?? -32_603,
            message: error.message ?? String(error),
          },
          id: msg.id,
          jsonrpc: '2.0',
        });
      }
    }
  });
}
