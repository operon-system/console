import { appendFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  assertVersions,
  channelFor,
  channelUrl,
  config,
  git,
  isMain,
  parseVersion,
  product,
  root,
  syncVersion,
  writeJson,
} from './common.mjs';

export function releaseIdentity({ version, ref, runNumber, attempt = '1' }) {
  if (ref.startsWith('refs/tags/')) {
    const tag = ref.slice('refs/tags/'.length);
    if (!tag.startsWith('console-v')) {
      throw new Error('Release tag must start with console-v');
    }
    const tagVersion = tag.slice('console-v'.length);
    parseVersion(tagVersion);
    if (channelFor(tagVersion) === 'nightly') {
      throw new Error('Release tags cannot use the nightly prerelease channel');
    }
    return { version: tagVersion, tag, channel: channelFor(tagVersion) };
  }
  parseVersion(version);
  if (ref !== 'refs/heads/main')
    throw new Error('Nightly builds must originate from main');
  if (!/^\d+$/.test(runNumber) || !/^\d+$/.test(attempt))
    throw new Error('Nightly builds require a numeric run number and attempt');
  const base = parseVersion(version).core.join('.');
  const nightly = `${base}-nightly.${runNumber}.${attempt}`;
  return { version: nightly, tag: `console-v${nightly}`, channel: 'nightly' };
}

// The release artifacts are published to the umbrella (operon) repository, so the
// operon main commit whose `console` gitlink points at this checkout is recorded
// as provenance and used as the release/tag target. Resolved through the GitHub
// API because the console workflow runs in its own repository without a sibling
// umbrella checkout.
export async function resolveOperonCommit({
  consoleCommit,
  repository,
  token,
}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const get = async (path) => {
    const response = await fetch(
      `https://api.github.com/repos/${repository}/${path}`,
      {
        headers,
      },
    );
    if (!response.ok)
      throw new Error(
        `GitHub GET ${repository}/${path}: ${response.status} ${await response.text()}`,
      );
    return response.json();
  };
  const branch = await get('branches/main');
  const tree = await get(`git/trees/${branch.commit.sha}`);
  const entry = tree.tree?.find((item) => item.path === 'console');
  if (!entry || entry.type !== 'commit')
    throw new Error(`${repository} main has no console submodule entry`);
  if (entry.sha !== consoleCommit)
    throw new Error(
      `operon main (${branch.commit.sha}) pins console at ${entry.sha}, expected ${consoleCommit}. ` +
        'Bump the console submodule in operon main before tagging the release.',
    );
  return branch.commit.sha;
}

if (isMain(import.meta.url)) {
  assertVersions();
  const sourceRepository = config.sourceRepository ?? 'operon-system/console';
  if (process.env.GITHUB_REPOSITORY !== sourceRepository)
    throw new Error(
      `Release source repository ${process.env.GITHUB_REPOSITORY} does not match release/config.json (${sourceRepository})`,
    );
  const identity = releaseIdentity({
    version: product.version,
    ref: process.env.GITHUB_REF ?? '',
    runNumber: process.env.GITHUB_RUN_NUMBER ?? '',
    attempt: process.env.GITHUB_RUN_ATTEMPT,
  });
  const commit = git('rev-parse', 'HEAD');
  git('merge-base', '--is-ancestor', 'HEAD', 'origin/main');
  if (commit !== process.env.GITHUB_SHA)
    throw new Error('Checked out source does not match triggering commit');
  if (git('status', '--porcelain'))
    throw new Error('Release preparation requires a clean source checkout');
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  if (!token)
    throw new Error(
      'GH_TOKEN is required to resolve the operon release target (use a token with contents:write on the operon repository)',
    );
  const operonCommit = await resolveOperonCommit({
    consoleCommit: commit,
    repository: config.repository,
    token,
  });
  const directory = resolve(root, '.temp/release');
  mkdirSync(directory, { recursive: true });
  const context = {
    ...identity,
    commit,
    operonCommit,
    builtAt: new Date().toISOString(),
    runUrl: `https://github.com/${config.repository}/actions/runs/${process.env.GITHUB_RUN_ID}`,
    repository: config.repository,
  };
  syncVersion(identity.version);
  writeJson('.temp/release/context.json', context);
  writeJson('.temp/release/tauri.json', {
    version: identity.version,
    bundle: { createUpdaterArtifacts: true },
    plugins: {
      updater: {
        endpoints: [channelUrl(identity.channel)],
        requireSignedVersion: true,
      },
    },
  });
  if (process.env.GITHUB_OUTPUT) {
    for (const [key, value] of Object.entries(identity))
      appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
  console.log(`Prepared ${identity.tag} (${identity.channel})`);
}
