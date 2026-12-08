# Plan 010: Clean Unused `shadcn-ui` Deps, Patch High Advisories, Wire `cspell`/CI & Fix Release Tooling

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 4cd6415..HEAD -- pnpm-workspace.yaml pnpm-lock.yaml package.json .github/ internal/ scripts/ docs/ apps/shell/vite.config.ts apps/shell/.env.example apps/shell/src/layouts/basic.vue apps/chat/package.json packages/@core/ui-kit/` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: `plans/007-fix-shared-spinner-lifecycle-hooks-and-timers.md` (`ui/spinner` must be kept and exported; `@operon/request` deletion coordinate with Plan 008)
- **Category**: dx
- **Planned at**: commit `4cd6415`, 2026-12-03

## Why this matters

Several repo-wide dependency, CI quality-gate, scaffolder, and release-script mismatches undermine developer trust and shipping safety:

1. `pnpm audit --prod --audit-level=high` reports high-severity advisories on `axios` (`^1.18.1`), `vue-i18n` / `@intlify/core-base` (`^11.4.10`), and `zod` (`^4.4.3`).
2. `packages/@core/ui-kit/shadcn-ui` bundles a duplicate `cn` class-merger package alongside `@operon-core/shared`, carries unused deps (`@operon-core/design`, `vue-input-otp`, `@internationalized/date`, `embla-carousel-vue`), and retains ~17 unexported/unused component directories.
3. Documented `pnpm check` currently fails out-of-the-box on `main` because `pnpm check:cspell` exits 1 (`66 issues in 17 files`), while `.github/workflows/quality.yml` and `AGENTS.md` omit `check:cspell` and `test:e2e`. ESLint `no-restricted-imports` omits `tasks`, `actions`, and `chat`.
4. Release/installer tooling is split between `operon-system/console` (`scripts/install-nightly.ps1`, `.github/workflows/release*.yml`, stale `v*` tag rules in `configure-github.mjs` / `docs/RELEASING.md`) and `operon-system/operon` (`release/config.json`, `console-v*`).

## Current state

- `pnpm-workspace.yaml` — `axios: ^1.18.1`, `@intlify/core-base: ^11.4.10`, `vue-i18n: ^11.4.10`, `zod: ^4.4.3`.
- `packages/@core/ui-kit/shadcn-ui/package.json:106-126` — declares `@internationalized/date`, `@operon-core/design`, `cn`, `embla-carousel-vue`, `vue-input-otp` (`cn` imported across `src/ui/**`; `@operon-core/design` also unused in `menu-ui`, `tabs-ui`, `common-ui`, `layouts`; `ui/{aspect-ratio,calendar,carousel,input-otp,native-select,navigation-menu,range-calendar,sidebar,stepper,tags-input}` omitted from `src/ui/index.ts`, leaving only `ui/spinner` needed per Plan 007).
- `package.json:33,37` — `pnpm check` runs `pnpm check:cspell` (exits 1: 66 issues in 17 files including `Ollama`, `byok`, `shiki`, `embla`, `ublock`, `iphey`, `sannysoft`, `lucasmarkes`, `ELIFECYCLE`, `unparseable`, `reanchor`, plus unaccented Vietnamese strings in `apps/chat/src/ai/local-ops-adapter.ts`).
- `internal/lint-configs/eslint-config/src/custom-config.ts:127-190` & `internal/vite-config/src/config/application.ts:40` — cross-app ESLint rule only lists `['browsers', 'system', 'workspaces']` (omitting `tasks`, `actions`, `chat`), `@operon/chat` missing from package boundary bans, stale `apps/backend-mock/**` & `github.com/operon/console` refs.
- `scripts/gen-micro-app.mjs:81-84,372-403,513` — stale URLs (`operon.com`, `github.com/operon/console.git`), non-`shadcn-vue` scaffold view, fragile `.replace('};', ...)` on `apps/shell/src/registry/apps.ts`.
- `scripts/build-local.sh:38,50` & `apps/shell/vite.config.ts:110-118` — hardcoded personal Tailscale IP `http://100.68.217.61/`, unconditional `systemctl reload nginx`, and self-referencing `/api -> http://localhost:5320/api` Vite proxy.
- `scripts/install-nightly.ps1:5,14`, `scripts/release/configure-github.mjs:55,60,100`, `scripts/release/prepare-pr.mjs:41,58`, `.github/workflows/release.yml`, `docs/RELEASING.md:23,47,73`, `apps/shell/.env.example:16`, `apps/shell/src/layouts/basic.vue:50,59`, `apps/chat/package.json:4-7` — split-brain `operon-system/console` vs `operon-system/operon`, `v*` vs `console-v*` tag pattern, old `operon/console` URLs, outdated env vars (`VITE_PORT=5666`, `ws://`, `admin`).

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Full check | `pnpm run check` | exit 0 (includes `check:architecture`, `check:circular`, `check:dep`, `check:i18n`, `check:type`, `check:cspell`) |
| Security audit | `pnpm audit --prod --audit-level=high` | 0 high/critical vulnerabilities (requires network/proxy) |
| Lint | `pnpm run lint` | exit 0 |
| Unit tests | `rtk bypass pnpm run test:unit` | all suites pass |

## Scope

**In scope**:

- `pnpm-workspace.yaml` & `pnpm-lock.yaml` (note: updating lockfile requires network or `HTTP_PROXY` if gateway active — see STOP condition)
- `packages/@core/ui-kit/shadcn-ui/` (package.json, `cn` consolidation onto `@operon-core/shared/utils` if approved cleanly, deleting confirmed unused `ui/*` & `ai-elements/{chain-of-thought,file-tree}` after Plan 005/007) and `@operon-core/design` cleanup in `{menu-ui,tabs-ui,common-ui,layouts}/package.json`
- `cspell.json`, `.github/workflows/quality.yml`, `AGENTS.md`
- `internal/lint-configs/eslint-config/src/custom-config.ts`, `internal/vite-config/src/config/application.ts`
- `scripts/gen-micro-app.mjs`, `scripts/__tests__/gen-micro-app.test.ts`
- `scripts/build-local.sh`, `apps/shell/vite.config.ts`
- `scripts/install-nightly.ps1`, `scripts/release/{configure-github,prepare-pr}.mjs`, `docs/RELEASING.md`, `.github/workflows/release*.yml`, `apps/shell/.env.example`, `apps/shell/src/layouts/basic.vue`, `apps/chat/package.json`

**Out of scope**:

- Modifying release history branches (`release-state`) or running `release:publish` / pushing tags
- Deleting Playwright E2E or changing Tauri signing keys

## Git workflow

- Work on `main`; commit locally with `git commit --no-verify` using `chore(dx,deps): ...` after all checks pass. Do NOT push unless explicitly instructed.

## Steps

### Step 1: Patch high-severity npm advisories (if network/proxy allows lockfile refresh)

Bump `axios` (`>=1.20.0`), `vue-i18n` / `@intlify/core-base` (`>=11.4.14`), and `zod` (`>=4.6.6`) in `pnpm-workspace.yaml` (using `$env:HTTP_PROXY="http://127.0.0.1:8118"; $env:HTTPS_PROXY="http://127.0.0.1:8118"` if local-only behind firewall). Run `pnpm install` to refresh `pnpm-lock.yaml` cleanly (and verify `packages/effects/request` / `pnpm check:dep`). **Verify**: `pnpm audit --prod --audit-level=high` exits 0 (0 high/critical) and `pnpm run check:type && rtk bypass pnpm run test:unit` pass.

### Step 2: Prune unused `shadcn-ui` deps/folders & unify `cn`

1. Confirm zero imports across `apps/` & `packages/` for `aspect-ratio`, `calendar`, `carousel`, `input-otp`, `native-select`, `navigation-menu`, `range-calendar`, `sidebar`, `stepper`, `tags-input`, `combobox`, `questionnaire`, `trace`, `chart-bar`, `segmented`, `chain-of-thought`, `file-tree` (NOTE: KEEP `ui/spinner` exported by Plan 007!). Remove dead directories and update barrels (`src/ui/index.ts`, `src/components/index.ts`, `src/ai-elements/index.ts`).
2. Replace `from 'cn'` imports across `packages/@core/ui-kit/shadcn-ui/src/ui/**` with `from '@operon-core/shared/utils'` (`cn`), and remove unused `cn`, `@internationalized/date`, `embla-carousel-vue`, `vue-input-otp`, and `@operon-core/design` from `shadcn-ui/package.json` (plus `@operon-core/design` from `menu-ui`, `tabs-ui`, `common-ui`, `layouts` where unused). **Verify**: `pnpm run check:dep && pnpm run check:type && pnpm run lint` → exit 0.

### Step 3: Fix `check:cspell`, sync ESLint boundaries, update `gen-micro-app.mjs`, clean `build-local.sh` & Vite config

1. Add real domain/tech dictionary words to `cspell.json` and wire `pnpm check:cspell` into `.github/workflows/quality.yml` and `AGENTS.md`.
2. In `internal/lint-configs/eslint-config/src/custom-config.ts`, include all micro-apps (`actions`, `browsers`, `chat`, `system`, `tasks`, `workspaces`) in cross-app and `packages/* -> apps/*` `no-restricted-imports` rules, and remove `apps/backend-mock/**` / `github.com/operon/console` refs.
3. Update `scripts/gen-micro-app.mjs` URLs, `shadcn-vue` index page template (`Card`/`Empty`/`Button`), anchored `APP_REGISTRY` insertion, and add architecture/i18n checks inside `scripts/__tests__/gen-micro-app.test.ts`.
4. Parameterize `scripts/build-local.sh` (`TAILSCALE_URL` env, `--reload-nginx` opt-in) and delete the dead `/api` self-proxy from `apps/shell/vite.config.ts`. **Verify**: `pnpm run check && pnpm run lint && rtk bypass pnpm run test:unit` → exit 0 (`check:cspell` passes with 0 issues).

### Step 4: Reconcile release/nightly scripts and docs with `operon-system/operon` (`console-v*`)

Update `scripts/install-nightly.ps1` (`operon-system/operon`), `scripts/release/configure-github.mjs` (`console-v*` rulesets/policies), `scripts/release/prepare-pr.mjs`, `docs/RELEASING.md` (`console-vX.Y.Z` tags + single canonical `operon-system/operon` release-state host), `apps/shell/.env.example`, `apps/shell/src/layouts/basic.vue`, and `apps/chat/package.json` metadata. Inspect `console/.github/workflows/release*.yml` to either align or mark deprecated in favor of root `operon/.github/workflows/console-*.yml`. **Verify**: `pnpm run release:check && rtk bypass pnpm exec vitest run scripts/release/__tests__/lifecycle.test.mjs` → exit 0.

## Test plan

- `scripts/__tests__/gen-micro-app.test.ts` — verify generated scaffold passes architecture boundaries (`checkArchitecture`), `auditI18n`, and valid `APP_REGISTRY` anchor.
- `scripts/release/__tests__/lifecycle.test.mjs` — ensure version/tag/channel checks remain green.

## Done criteria

- [ ] `pnpm audit --prod --audit-level=high` exits 0
- [ ] `pnpm run check` (including `check:cspell`, `check:architecture`, `check:circular`, `check:dep`, `check:i18n`, `check:type`) exits 0
- [ ] `pnpm run lint && rtk bypass pnpm run test:unit` exits 0
- [ ] `plans/README.md` status row for `010` updated to `DONE`

## STOP conditions

- The npm registry is unreachable when running `pnpm install` for Step 1 or Step 2 (`pnpm-lock.yaml` update) -> STOP and perform Step 1/Step 2 package removals only when the registry is reachable, or split Step 3/4 cleanly.
- Removing `ui/navigation-menu`, `ui/combobox`, `ui/carousel`, or `ai-elements` breaks any Playwright or dynamic story consumer outside `apps/` / `packages/` -> grep `e2e/` and `scripts/` before deleting.

## Maintenance notes

- Keep root `pnpm-workspace.yaml` catalog versions and `internal/lint-configs` app lists synchronized whenever running `pnpm gen:app <new-app>`.
- Any new `ui/*` component added via `shadcn-vue` CLI should be exported from `packages/@core/ui-kit/shadcn-ui/src/ui/index.ts` and rewrite `'cn'` to `'@operon-core/shared/utils'`.
