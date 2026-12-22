# AGENTS.md

## Rules

- Respect architecture boundaries (`../docs/console/ARCHITECTURE.md` in the umbrella `operon` repo): `micro-app` modules consume `host shell` capabilities only via `useKernel()` and shared packages; never import `apps/workbench` or sibling `micro-app` modules.
- External dependencies in workspace `package.json` files must use `"catalog:"` (versions live in `pnpm-workspace.yaml`).
- Scaffold new `micro-app` modules with `pnpm gen:app <name>`.
- Follow Conventional Commits (see umbrella `../CONTRIBUTING.md`).
- Do not rename the `Frontend quality` job in `.github/workflows/ci-console.yml` (required branch-protection check in `scripts/release/configure-github.mjs`).
- Verify before committing (matches `.github/workflows/ci-console.yml`): `pnpm release:check && pnpm check:architecture && pnpm check:circular && pnpm check:type && pnpm lint && pnpm check:i18n && pnpm check:cspell && pnpm test:unit && pnpm check:dep`
- Commit and push (continuous `main` flow, all environments): After passing verification and committing with git hooks enabled (`git commit`), push `origin/main` immediately (do not leave local-only commits). Under the umbrella `operon` workspace, commit and push `console/` before bumping and pushing the `console` gitlink in `operon/`. If `git push` is blocked (`HTTP 403` or branch protection), report the exact block.
- Release & deploy gate: **Never** create or push `console-v*` release tags, publish GitHub releases, or trigger manual deployments unless the user explicitly asks to release in the latest prompt.
