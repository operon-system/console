import { readdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

import {
  isInteractiveTTY,
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
  withSpinner,
} from './lib/cli-report.mjs';
import { workspacePackages } from './workspace-packages.mjs';

const HELP = 'Usage: node scripts/check-architecture.mjs [-h|--help]';

export function violatesBoundary(source, target) {
  const from = source.replaceAll('\\', '/');
  const to = target.replaceAll('\\', '/');
  const sourceApp = from.match(/^apps\/([^/]+)/)?.[1];
  const targetApp = to.match(/^apps\/([^/]+)/)?.[1];
  if (from.startsWith('packages/') && targetApp) return true;
  if (
    from.startsWith('packages/@core/') &&
    to.startsWith('packages/') &&
    !to.startsWith('packages/@core/')
  ) {
    return true;
  }
  if (
    from.startsWith('packages/kernel/') &&
    to.startsWith('packages/effects/')
  ) {
    return true;
  }
  return Boolean(
    sourceApp &&
    sourceApp !== 'workbench' &&
    targetApp &&
    targetApp !== sourceApp,
  );
}

export function violatesExternalBoundary(source, specifier) {
  const from = source.replaceAll('\\', '/');
  if (
    specifier.startsWith('@tauri-apps/') &&
    !from.startsWith('apps/workbench/')
  ) {
    return true;
  }
  return false;
}

export function importSpecifiers(source, filename) {
  const scripts = filename.endsWith('.vue')
    ? [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
        .map((match) => match[1])
        .join('\n')
    : source;
  const ast = ts.createSourceFile(
    filename,
    scripts,
    ts.ScriptTarget.Latest,
    true,
    /\.[jt]sx$/.test(filename) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const imports = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      imports.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(ast) === 'require') &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      imports.push(node.arguments[0].text);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      imports.push(node.argument.literal.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return imports;
}

export async function checkArchitecture(root = process.cwd()) {
  const packages = await workspacePackages(root);
  const errors = [];
  const localPath = (path) => relative(root, path).split(sep).join('/');
  function targetPath(specifier, file) {
    if (specifier.startsWith('.'))
      return localPath(resolve(dirname(file), specifier));
    const target = packages.find(
      ({ manifest }) =>
        specifier === manifest.name ||
        specifier.startsWith(`${manifest.name}/`),
    );
    return target ? localPath(target.directory) : undefined;
  }
  async function scan(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (
        ['dist', 'node_modules', 'src-tauri', 'target'].includes(entry.name) ||
        entry.name.startsWith('.')
      )
        continue;
      const file = join(directory, entry.name);
      if (entry.isDirectory()) await scan(file);
      else if (
        [
          '.cjs',
          '.cts',
          '.js',
          '.jsx',
          '.mjs',
          '.mts',
          '.ts',
          '.tsx',
          '.vue',
        ].includes(extname(file))
      ) {
        const sourcePath = localPath(file);
        for (const specifier of importSpecifiers(
          await readFile(file, 'utf8'),
          file,
        )) {
          if (violatesExternalBoundary(sourcePath, specifier)) {
            errors.push(`${sourcePath} imports ${specifier}`);
            continue;
          }
          const target = targetPath(specifier, file);
          if (target && violatesBoundary(sourcePath, target))
            errors.push(`${sourcePath} imports ${specifier}`);
        }
      }
    }
  }
  for (const { directory, manifest } of packages) {
    const dirPath = localPath(directory);
    for (const name of Object.keys({
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
    })) {
      if (violatesExternalBoundary(`${dirPath}/package.json`, name)) {
        errors.push(`${dirPath}/package.json depends on ${name}`);
        continue;
      }
      const target = targetPath(name, join(directory, 'package.json'));
      if (target && violatesBoundary(dirPath, target))
        errors.push(`${dirPath}/package.json depends on ${name}`);
    }
    if (['apps/', 'packages/'].some((prefix) => dirPath.startsWith(prefix)))
      await scan(directory);
  }
  return errors;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const parsed = parseCliArgs(process.argv.slice(2), {
    allowPositionals: false,
  });
  if (parsed.help) {
    console.log(HELP);
    process.exit(0);
  }

  const startedAt = Date.now();
  printHeader('ARCHITECTURE', 'App & Package Boundary Guard');
  const errors = await withSpinner('Scanning module imports…', () =>
    checkArchitecture(),
  );
  if (errors.length > 0) {
    printStep('FAIL', 'boundaries', `${errors.length} violation(s)`);
    console.error(`Architecture violations:\n${errors.join('\n')}`);
    printOutro(0, errors.length, Date.now() - startedAt);
    process.exitCode = 1;
  } else if (isInteractiveTTY()) {
    printStep('OK', 'boundaries', 'Zero cross-app or upward imports');
    printOutro(1, 0, Date.now() - startedAt);
  } else {
    console.log('Architecture boundaries passed.');
  }
}
