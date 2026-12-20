# AGENTS.md

## Rules

- Respect architecture boundaries (`../docs/console/ARCHITECTURE.md` in the umbrella `operon` repo): `micro-app` modules consume `host shell` capabilities only via `useKernel()` and shared packages; never import `apps/workbench` or sibling `micro-app` modules.
- External dependencies in workspace `package.json` files must use `"catalog:"` (versions live in `pnpm-workspace.yaml`).
- Scaffold new `micro-app` modules with `pnpm gen:app <name>`.
- Follow Conventional Commits (see umbrella `../CONTRIBUTING.md`).
- Do not rename the `Frontend quality` job in `.github/workflows/ci-console.yml` (required branch-protection check in `scripts/release/configure-github.mjs`).
- Verify before committing (matches `.github/workflows/ci-console.yml`): `pnpm release:check && pnpm check:architecture && pnpm check:circular && pnpm check:type && pnpm lint && pnpm check:i18n && pnpm check:cspell && pnpm test:unit && pnpm check:dep`
