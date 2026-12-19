#!/usr/bin/env node
// Minimal stdio MCP server for the quiz hub: reads/writes Supabase `quiz_packs`
// with the project secret key from the environment (never shipped to browsers).
import { readFileSync } from 'node:fs';
import readline from 'node:readline';

import { validatePackQuestions } from '@operon/quiz-core';

const SERVER_INFO = { name: 'quiz-hub', version: '0.1.0' };
const PROTOCOL_VERSION = '2025-06-18';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;

function envConfig() {
  const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SECRET_KEY ?? '').trim();
  if (!url || !key) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SECRET_KEY must be set for the quiz-hub MCP server.',
    );
  }
  return { key, url };
}

async function rest(method, path, { body, prefer } = {}) {
  const { key, url } = envConfig();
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
  if (typeof id !== 'string' || !SLUG_RE.test(id)) {
    throw new Error(
      'id must be a lowercase slug (a-z, 0-9, dash), 2-64 chars, e.g. rust-async-basics',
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

function normalizePackInput(a) {
  const id = assertSlug(a.id);
  if (typeof a.title !== 'string' || !a.title.trim()) {
    throw new Error('title is required.');
  }
  const { errors, questions } = validatePackQuestions(a.questions);
  if (errors.length > 0) {
    throw new Error(`Pack validation failed:\n- ${errors.join('\n- ')}`);
  }
  return {
    category: (a.category ?? 'general').trim() || 'general',
    description: (a.description ?? '').trim(),
    difficulty: ['easy', 'hard'].includes(a.difficulty)
      ? a.difficulty
      : 'medium',
    id,
    language: (a.language ?? 'en').trim() || 'en',
    published: a.published === undefined ? null : Boolean(a.published),
    question_count: questions.length,
    questions,
    title: a.title.trim(),
  };
}

function comparablePayload(payload) {
  return {
    category: payload.category,
    description: payload.description,
    difficulty: payload.difficulty,
    language: payload.language,
    question_count: payload.question_count,
    questions: payload.questions,
    title: payload.title,
  };
}

const TOOLS = [
  {
    description:
      'List quiz packs in the hub catalog (without questions). Returns id, title, description, category, difficulty, language, version, question_count, published, updated_at.',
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
        published: { type: 'boolean' },
        questions: { items: { type: 'object' }, type: 'array' },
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
      `quiz_packs?select=id,title,description,category,difficulty,language,version,question_count,published,updated_at&order=updated_at.desc${filter}`,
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

async function cliPublish(files) {
  if (files.length === 0)
    throw new Error('Usage: server.mjs publish <pack.json...>');
  for (const file of files) {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const payload = normalizePackInput(raw);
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

function cliValidate(files) {
  if (files.length === 0)
    throw new Error('Usage: server.mjs validate <pack.json...>');
  const seen = new Set();
  for (const file of files) {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const payload = normalizePackInput(raw);
    if (seen.has(payload.id))
      throw new Error(`Duplicate pack id '${payload.id}'.`);
    seen.add(payload.id);
    console.log(`ok ${payload.id} (${payload.question_count} questions)`);
  }
}

const cliMode = process.argv[2];
if (cliMode === 'publish' || cliMode === 'validate') {
  const files = process.argv.slice(3);
  try {
    if (cliMode === 'publish') await cliPublish(files);
    else cliValidate(files);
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
