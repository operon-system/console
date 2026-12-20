// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveOperonCommit } from '../prepare.mjs';

const CONSOLE_SHA = 'a'.repeat(40);
const OPERON_MAIN = 'b'.repeat(40);

function mockGitHub({ mainSha = OPERON_MAIN, gitlink = CONSOLE_SHA } = {}) {
  const calls = [];
  const fetchMock = vi.fn(async (url) => {
    calls.push(String(url));
    const body = String(url).endsWith('/branches/main')
      ? { commit: { sha: mainSha } }
      : { tree: [{ path: 'console', type: 'commit', sha: gitlink }] };
    return Response.json(body);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveOperonCommit', () => {
  it('returns the operon main commit that pins the console commit', async () => {
    const { calls } = mockGitHub();
    const sha = await resolveOperonCommit({
      consoleCommit: CONSOLE_SHA,
      repository: 'operon-system/operon',
      token: 't',
    });
    expect(sha).toBe(OPERON_MAIN);
    expect(calls[0]).toContain('/repos/operon-system/operon/branches/main');
    expect(calls[1]).toContain(
      `/repos/operon-system/operon/git/trees/${OPERON_MAIN}`,
    );
  });

  it('fails with an actionable message when the submodule pin is stale', async () => {
    mockGitHub({ gitlink: 'c'.repeat(40) });
    await expect(
      resolveOperonCommit({
        consoleCommit: CONSOLE_SHA,
        repository: 'operon-system/operon',
        token: 't',
      }),
    ).rejects.toThrow(/Bump the console submodule in operon main/);
  });
});
