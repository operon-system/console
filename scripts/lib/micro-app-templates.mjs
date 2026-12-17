import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'templates',
);

function renderTokens(source, vars) {
  let out = source;
  for (const [token, value] of Object.entries(vars)) {
    out = out.replaceAll(token, String(value));
  }
  return out;
}

function tokenMap({ camelName, name, nextPort = '', pascalName, titleName }) {
  return {
    __CAMEL_NAME__: camelName,
    __NAME__: name,
    __PASCAL_NAME__: pascalName,
    __PORT__: nextPort,
    __TITLE_NAME__: titleName,
  };
}

export function normalizeAppNames(rawName) {
  const name = rawName
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]/g, '-')
    .replaceAll(/^-+|-+$/g, '');
  const camelName = name.replaceAll(/-([a-z0-9])/g, (_, char) =>
    char.toUpperCase(),
  );
  const pascalName = camelName.charAt(0).toUpperCase() + camelName.slice(1);
  const titleName = name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { camelName, name, pascalName, titleName };
}

export function buildMicroAppFiles(ctx) {
  const vars = tokenMap(ctx);
  const baseDir = join(TEMPLATES_DIR, 'micro-app');
  const entries = readdirSync(baseDir, {
    recursive: true,
    withFileTypes: true,
  });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.tpl'))
    .map((entry) => {
      const fullPath = join(entry.parentPath, entry.name);
      const rel = relative(baseDir, fullPath)
        .replaceAll('\\', '/')
        .replace(/\.tpl$/, '');
      return [
        renderTokens(rel, vars),
        renderTokens(readFileSync(fullPath, 'utf8'), vars),
      ];
    });
}

export function buildE2eSpec(ctx) {
  return renderTokens(
    readFileSync(join(TEMPLATES_DIR, 'e2e.spec.ts.tpl'), 'utf8'),
    tokenMap(ctx),
  );
}

export function buildWorkbenchRouteModule(ctx) {
  return renderTokens(
    readFileSync(join(TEMPLATES_DIR, 'workbench-route.ts.tpl'), 'utf8'),
    tokenMap(ctx),
  );
}
