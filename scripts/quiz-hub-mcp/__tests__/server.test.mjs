import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
// oxlint-disable-next-line vitest/no-import-node-test -- run directly via node --test
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { MAX_PACK_BYTES } from '@operon/quiz-core';

import {
  auditPackCatalog,
  loadAndValidatePacks,
  parsePublishArgs,
  resolvePackFiles,
} from '../pack-files.mjs';
import {
  attachStdioServer,
  callTool,
  DEFAULT_PROTOCOL_VERSION,
  negotiateProtocolVersion,
  processJsonRpcLine,
  TOOLS,
} from '../server.mjs';
import {
  envConfig,
  MAX_UPSERT_ATTEMPTS,
  rest,
  upsertPack,
  validateSupabaseUrl,
} from '../supabase-client.mjs';

const SERVER_PATH = fileURLToPath(new URL('../server.mjs', import.meta.url));
const VALID_CONFIG = {
  key: 'secret-test-key',
  url: 'https://quiz.example.com',
};

function makePack(overrides = {}) {
  return {
    category: 'general',
    description: 'Sample pack',
    difficulty: 'medium',
    id: 'sample-pack',
    language: 'en',
    published: true,
    questions: [
      {
        correctIndices: [0],
        options: ['Alpha', 'Beta'],
        question: 'Pick the first option.',
        questionType: 'single',
      },
    ],
    slug: 'sample-pack',
    tags: ['sample'],
    title: 'Sample Pack',
    ...overrides,
  };
}

function jsonResponse(body, status = 200, headers = {}) {
  return Response.json(body, { headers, status });
}

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'quiz-hub-mcp-test-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

describe('JSON-RPC envelope & MCP server', () => {
  it('rejects null, primitives, arrays, invalid jsonrpc, and missing/non-string method', async () => {
    const cases = [
      ['null', null],
      ['"hello"', null],
      ['123', null],
      ['[]', null],
      ['{"method":"ping","id":1}', 1],
      ['{"jsonrpc":"1.0","method":"ping","id":2}', 2],
      ['{"jsonrpc":"2.0","method":42,"id":3}', 3],
      ['{"jsonrpc":"2.0","method":"","id":4}', 4],
      ['{"jsonrpc":"2.0","id":5}', 5],
      ['{"jsonrpc":"2.0","method":"ping","id":{}}', null],
    ];
    for (const [line, expectedId] of cases) {
      const res = await processJsonRpcLine(line);
      assert.equal(res.jsonrpc, '2.0', line);
      assert.equal(res.id, expectedId, line);
      assert.equal(res.error.code, -32_600, line);
    }
  });

  it('returns parse error for invalid JSON and rejects oversized lines', async () => {
    const parseErr = await processJsonRpcLine('{broken');
    assert.equal(parseErr.error.code, -32_700);
    assert.equal(parseErr.id, null);

    const tooBig = await processJsonRpcLine(
      JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'ping' }),
      { maxLineBytes: 10 },
    );
    assert.equal(tooBig.error.code, -32_600);
    assert.match(tooBig.error.message, /exceeds 10 bytes/);
  });

  it('negotiates supported protocolVersion instead of echoing arbitrary strings', () => {
    assert.equal(negotiateProtocolVersion('2024-11-05'), '2024-11-05');
    assert.equal(negotiateProtocolVersion('2025-03-26'), '2025-03-26');
    assert.equal(
      negotiateProtocolVersion('9999-99-99'),
      DEFAULT_PROTOCOL_VERSION,
    );
    assert.equal(negotiateProtocolVersion(undefined), DEFAULT_PROTOCOL_VERSION);
    assert.equal(negotiateProtocolVersion(123), DEFAULT_PROTOCOL_VERSION);
  });

  it('rejects non-plain-object arguments in callTool', async () => {
    for (const badArgs of [null, [], 'str', 42, true]) {
      await assert.rejects(
        () => callTool('quiz_packs_list', badArgs, { config: VALID_CONFIG }),
        /plain object/i,
      );
    }
  });

  it('includes slug, lessons, terms, and comparisons in quiz_pack_upsert inputSchema', () => {
    const upsertTool = TOOLS.find((tool) => tool.name === 'quiz_pack_upsert');
    assert.ok(upsertTool);
    const props = upsertTool.inputSchema.properties;
    for (const key of ['slug', 'lessons', 'terms', 'comparisons']) {
      assert.ok(key in props, `missing '${key}' in quiz_pack_upsert schema`);
    }
  });

  it('includes slug in quiz_packs_list select query', async () => {
    let requestedUrl = '';
    const fetchImpl = async (url) => {
      requestedUrl = String(url);
      return jsonResponse([]);
    };
    await callTool(
      'quiz_packs_list',
      { published: true },
      {
        config: VALID_CONFIG,
        fetchImpl,
      },
    );
    const parsed = new URL(requestedUrl);
    const select = parsed.searchParams.get('select') ?? '';
    assert.ok(select.split(',').includes('slug'));
    assert.equal(parsed.searchParams.get('published'), 'eq.true');
  });

  it('serializes stdin requests sequentially and rejects oversized chunked lines', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    let rawOut = '';
    output.setEncoding('utf8');
    output.on('data', (chunk) => {
      rawOut += chunk;
    });

    const server = attachStdioServer(input, output, {
      config: VALID_CONFIG,
      fetchImpl: async (url) => {
        if (String(url).includes('slow')) {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        return jsonResponse([
          { id: String(url).includes('slow') ? 'slow' : 'fast' },
        ]);
      },
      maxLineBytes: 180,
    });

    input.write('null\n');
    input.write(`${'x'.repeat(220)}\n`);
    input.write(
      `${JSON.stringify({
        id: 'first',
        jsonrpc: '2.0',
        method: 'tools/call',
        params: { arguments: { id: 'slow-pack' }, name: 'quiz_pack_get' },
      })}\n`,
    );
    input.write(
      `${JSON.stringify({
        id: 'second',
        jsonrpc: '2.0',
        method: 'tools/call',
        params: { arguments: { id: 'fast-pack' }, name: 'quiz_pack_get' },
      })}\n`,
    );
    input.end();

    await server.waitForIdle();
    const lines = rawOut
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(lines.length, 4);
    assert.equal(lines[0].error.code, -32_600);
    assert.equal(lines[1].error.code, -32_600);
    assert.match(lines[1].error.message, /exceeds 180 bytes/);
    assert.equal(lines[2].id, 'first');
    assert.equal(lines[3].id, 'second');
  });

  it('handles null and bad protocolVersion over real stdio without unhandled rejection', () => {
    const stdinPayload = [
      'null',
      '{"jsonrpc":"2.0","id":9,"method":"initialize","params":{"protocolVersion":"1999-01-01"}}',
      '',
    ].join('\n');
    const result = spawnSync(process.execPath, [SERVER_PATH], {
      encoding: 'utf8',
      input: stdinPayload,
    });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    const messages = result.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(messages[0].error.code, -32_600);
    assert.equal(messages[1].result.protocolVersion, DEFAULT_PROTOCOL_VERSION);
  });
});

describe('supabase-client security & reliability', () => {
  it('never falls back to SUPABASE_SECRET_KEY when allowAnon is true', () => {
    assert.throws(
      () =>
        envConfig({
          allowAnon: true,
          env: {
            SUPABASE_SECRET_KEY: 'top-secret-key',
            VITE_QUIZ_HUB_URL: 'https://quiz.example.com',
          },
        }),
      /VITE_QUIZ_HUB_KEY must be set/,
    );

    const anonCfg = envConfig({
      allowAnon: true,
      env: {
        SUPABASE_SECRET_KEY: 'top-secret-key',
        VITE_QUIZ_HUB_KEY: 'anon-key',
        VITE_QUIZ_HUB_URL: 'https://quiz.example.com/',
      },
    });
    assert.deepEqual(anonCfg, {
      key: 'anon-key',
      url: 'https://quiz.example.com',
    });
  });

  it('enforces https:// URLs and allows http:// only for 127.0.0.1 and localhost', () => {
    assert.equal(
      validateSupabaseUrl('https://quiz.example.com/'),
      'https://quiz.example.com',
    );
    assert.equal(
      validateSupabaseUrl('http://127.0.0.1:54321/'),
      'http://127.0.0.1:54321',
    );
    assert.equal(
      validateSupabaseUrl('http://localhost:54321'),
      'http://localhost:54321',
    );
    assert.throws(
      () => validateSupabaseUrl('http://example.com'),
      /https:\/\//,
    );
    assert.throws(
      () => validateSupabaseUrl('http://localhost.evil.com'),
      /https:\/\//,
    );
    assert.throws(
      () => validateSupabaseUrl('ftp://quiz.example.com'),
      /https:\/\//,
    );
    assert.throws(
      () => validateSupabaseUrl('https://user:pass@quiz.example.com'),
      /credentials/,
    );
  });

  it('caps response bytes and formats non-JSON HTTP errors safely', async () => {
    await assert.rejects(
      () =>
        rest('GET', 'quiz_packs?select=id', {
          config: VALID_CONFIG,
          fetchImpl: async () =>
            new Response('x'.repeat(200), {
              headers: { 'content-length': '200' },
              status: 200,
            }),
          maxResponseBytes: 64,
        }),
      /exceeds 64 bytes/,
    );

    await assert.rejects(
      () =>
        rest('GET', 'quiz_packs?select=id', {
          config: VALID_CONFIG,
          fetchImpl: async () =>
            new Response('<html>502 Bad Gateway</html>', { status: 502 }),
        }),
      (error) => {
        assert.equal(error.status, 502);
        assert.match(error.message, /HTTP 502: <html>502 Bad Gateway<\/html>/);
        return true;
      },
    );

    await assert.rejects(
      () =>
        rest('GET', 'quiz_packs?select=id', {
          config: VALID_CONFIG,
          fetchImpl: async () => new Response('not-json', { status: 200 }),
        }),
      /invalid JSON.*HTTP 200: not-json/,
    );
  });

  it('skips version bump when content is unchanged', async () => {
    const calls = [];
    const pack = makePack({
      lessons: [
        {
          analogy: 'A box',
          code: '',
          id: 'intro',
          summary: 'Intro summary',
          terms: ['box'],
          title: 'Intro',
          topic: 'basics',
        },
      ],
    });
    const fetchImpl = async (url, init = {}) => {
      calls.push({ init, url: String(url) });
      return jsonResponse([
        {
          category: 'general',
          comparisons: [],
          description: 'Sample pack',
          difficulty: 'medium',
          id: 'sample-pack',
          language: 'en',
          lessons: [
            {
              topic: 'basics',
              title: 'Intro',
              terms: ['box'],
              summary: 'Intro summary',
              id: 'intro',
              code: '',
              analogy: 'A box',
            },
          ],
          logo: '',
          published: true,
          question_count: 1,
          questions: [
            {
              questionType: 'single',
              question: 'Pick the first option.',
              points: 1,
              options: ['Alpha', 'Beta'],
              mediaType: 'none',
              mediaContent: '',
              explanation: '',
              durationSeconds: 45,
              correctIndices: [0],
            },
          ],
          slug: 'sample-pack',
          tags: ['sample'],
          terms: [],
          title: 'Sample Pack',
          updated_at: '2026-01-01T00:00:00.000Z',
          version: 7,
        },
      ]);
    };

    const result = await upsertPack({
      config: VALID_CONFIG,
      fetchImpl,
      pack,
    });
    assert.equal(result.action, 'unchanged');
    assert.equal(result.row.version, 7);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].init.method, 'GET');
  });

  it('uses optimistic concurrency filter and retries on empty response or 409 conflict', async () => {
    const calls = [];
    let attempt = 0;
    const fetchImpl = async (url, init = {}) => {
      calls.push({ init, url: String(url) });
      if (init.method === 'GET') {
        attempt += 1;
        return jsonResponse([
          {
            category: 'general',
            comparisons: [],
            description: `Old v${attempt}`,
            difficulty: 'medium',
            id: 'sample-pack',
            language: 'en',
            lessons: [],
            logo: '',
            published: true,
            question_count: 1,
            questions: [],
            slug: 'sample-pack',
            tags: ['sample'],
            terms: [],
            title: 'Sample Pack',
            updated_at: '2026-01-01T00:00:00.000Z',
            version: attempt + 1,
          },
        ]);
      }
      if (init.method === 'PATCH') {
        if (attempt === 1) return jsonResponse([]);
        if (attempt === 2) {
          return new Response('conflict', { status: 409 });
        }
        return jsonResponse([
          {
            id: 'sample-pack',
            published: true,
            question_count: 1,
            updated_at: '2026-01-02T00:00:00.000Z',
            version: 5,
          },
        ]);
      }
      throw new Error(`Unexpected method ${init.method}`);
    };

    const result = await upsertPack({
      config: VALID_CONFIG,
      fetchImpl,
      pack: makePack({ description: 'New content' }),
    });
    assert.equal(result.action, 'updated');
    assert.equal(result.previousVersion, 4);
    assert.equal(result.row.version, 5);
    const patchCalls = calls.filter((c) => c.init.method === 'PATCH');
    assert.equal(patchCalls.length, 3);
    assert.match(patchCalls[0].url, /id=eq\.sample-pack&version=eq\.2/);
    assert.match(patchCalls[1].url, /id=eq\.sample-pack&version=eq\.3/);
    assert.match(patchCalls[2].url, /id=eq\.sample-pack&version=eq\.4/);
    const parsedBody = JSON.parse(patchCalls[2].init.body);
    assert.equal('id' in parsedBody, false);
    assert.equal(parsedBody.version, 5);
  });

  it('throws after max optimistic concurrency retries and enforces UTF-8 byte cap', async () => {
    const fetchImpl = async (_url, init = {}) => {
      if (init.method === 'GET') {
        return jsonResponse([
          {
            category: 'general',
            description: 'Stale',
            difficulty: 'medium',
            id: 'sample-pack',
            language: 'en',
            logo: '',
            published: true,
            question_count: 1,
            questions: [],
            slug: 'sample-pack',
            tags: [],
            title: 'Sample Pack',
            updated_at: '2026-01-01T00:00:00.000Z',
            version: 1,
          },
        ]);
      }
      return jsonResponse([]);
    };

    await assert.rejects(
      () =>
        upsertPack({
          config: VALID_CONFIG,
          fetchImpl,
          pack: makePack(),
        }),
      new RegExp(`after ${MAX_UPSERT_ATTEMPTS} attempts`),
    );

    const hugePack = makePack({
      description: 'é'.repeat(MAX_PACK_BYTES),
    });
    await assert.rejects(
      () => upsertPack({ config: VALID_CONFIG, fetchImpl, pack: hugePack }),
      /exceeds 400000 bytes/,
    );
  });
});

describe('pack-files validation & flag parsing', () => {
  it('accepts --dry-run and rejects unknown --flags', () => {
    assert.deepEqual(parsePublishArgs(['--dry-run', 'apps/quiz/packs']), {
      dryRun: true,
      inputs: ['apps/quiz/packs'],
    });
    assert.throws(
      () => parsePublishArgs(['--unknown', 'apps/quiz/packs']),
      /Unknown flag: --unknown/,
    );
    assert.throws(
      () => parsePublishArgs(['--dryrun']),
      /Unknown flag: --dryrun/,
    );
  });

  it('rejects non-.json, oversized, and path-escaping files', () => {
    withTempDir((outer) => {
      const baseDir = join(outer, 'packs');
      const outsideDir = join(outer, 'outside');
      mkdirSync(baseDir);
      mkdirSync(outsideDir);

      const txtFile = join(baseDir, 'notes.txt');
      writeFileSync(txtFile, '{}', 'utf8');
      assert.throws(
        () => resolvePackFiles([txtFile], { baseDir }),
        /must be a \.json file/,
      );

      const bigFile = join(baseDir, 'big-pack.json');
      writeFileSync(bigFile, JSON.stringify({ data: 'a'.repeat(500) }), 'utf8');
      assert.throws(
        () => resolvePackFiles([bigFile], { baseDir, maxFileBytes: 100 }),
        /exceeds 100 bytes/,
      );

      const outsideFile = join(outsideDir, 'escape-pack.json');
      writeFileSync(
        outsideFile,
        JSON.stringify(makePack({ id: 'escape-pack' })),
        'utf8',
      );
      assert.throws(
        () => resolvePackFiles(['../outside/escape-pack.json'], { baseDir }),
        /escapes base directory/,
      );

      const linkPath = join(baseDir, 'link-pack.json');
      let symlinkCreated = false;
      try {
        symlinkSync(outsideFile, linkPath);
        symlinkCreated = true;
      } catch {
        // Windows hosts without Developer Mode or symlink privilege cannot create file symlinks.
      }
      if (symlinkCreated) {
        assert.throws(
          () => resolvePackFiles([linkPath], { baseDir }),
          /escapes base directory/,
        );
      }

      const validFile = join(baseDir, 'sample-pack.json');
      writeFileSync(validFile, JSON.stringify(makePack()), 'utf8');
      const loaded = loadAndValidatePacks([validFile], { baseDir });
      assert.equal(loaded.length, 1);
      assert.equal(loaded[0].expectedId, 'sample-pack');
      assert.equal(loaded[0].payload.id, 'sample-pack');
    });
  });

  it('warns when pack title contains redundant parenthetical counts or language', () => {
    const result = auditPackCatalog([
      {
        payload: {
          category: 'database',
          id: 'sql-test',
          questions: [],
          title: 'SQL: Indexing (60 câu)',
        },
      },
      {
        payload: {
          category: 'java',
          id: 'java-test',
          questions: [],
          title: 'OOP Basics (tiếng Anh)',
        },
      },
      {
        payload: {
          category: 'java',
          id: 'java-vn-test',
          questions: [],
          title: 'Debug Basics (VN)',
        },
      },
      {
        payload: {
          category: 'math',
          id: 'math-clean',
          questions: [],
          title: 'Đếm & So sánh số 0–10',
        },
      },
    ]);
    assert.deepEqual(result.errors, []);
    assert.equal(result.warnings.length, 3);
    assert.match(result.warnings[0], /sql-test/);
    assert.match(result.warnings[1], /java-test/);
    assert.match(result.warnings[2], /java-vn-test/);
  });
});
