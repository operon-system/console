import { execFileSync } from 'node:child_process';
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

if (isMain(import.meta.url)) {
  assertVersions();
  if (process.env.GITHUB_REPOSITORY !== config.repository)
    throw new Error('Release repository does not match release/config.json');
  const identity = releaseIdentity({
    version: product.version,
    ref: process.env.GITHUB_REF ?? '',
    runNumber: process.env.GITHUB_RUN_NUMBER ?? '',
    attempt: process.env.GITHUB_RUN_ATTEMPT,
  });
  const umbrellaRoot = resolve(root, '..');
  const umbrellaGit = (...args) =>
    execFileSync('git', args, { cwd: umbrellaRoot, encoding: 'utf8' }).trim();
  const commit = git('rev-parse', 'HEAD');
  const operonCommit = umbrellaGit('rev-parse', 'HEAD');
  umbrellaGit('merge-base', '--is-ancestor', 'HEAD', 'origin/main');
  if (operonCommit !== process.env.GITHUB_SHA)
    throw new Error('Checked out source does not match triggering commit');
  if (git('status', '--porcelain') || umbrellaGit('status', '--porcelain'))
    throw new Error('Release preparation requires a clean source checkout');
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
