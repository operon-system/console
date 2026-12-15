# Plan 008: Add Destructive Confirmations, Prune Dead Modules & Deduplicate Screen Flows (`/ponytail`)

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 4cd6415..HEAD -- apps/tasks/ apps/browsers/ apps/actions/ apps/chat/ apps/shell/ packages/effects/common-ui/ packages/effects/layouts/ packages/effects/request/ packages/stores/` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/007-fix-shared-spinner-lifecycle-hooks-and-timers.md` (if `common-ui` spinner/guards land first; otherwise independent except shared files)
- **Category**: tech-debt
- **Planned at**: commit `4cd6415`, 2026-12-03

## Why this matters

Several destructive UI flows still execute irreversibly on a single click without `AlertDialog` confirmation (Tasks single/bulk delete, Browsers `TrashPanel` permanent purge, and `ProxiesPanel` delete), while multiple screens and shared packages still retain duplicated logic (`actions` delete/schema dialogs, 9 repeated `try/catch` toast handlers in `tasks/views/index.vue`, duplicate `notification-setting.vue` / `security-setting.vue` in `common-ui`, clipboard/slug/window helpers in `shell`, `getMenuByPath` re-implementation in `@operon/stores`) and dead code (`packages/effects/request`, `spline-robot-banner.vue`, `dashboard-titlebar.vue`, `utils/pagination.ts`, unused `chat/types.ts` types). Consolidating these under **Ponytail** principles removes hundreds of lines of redundant code and prevents accidental data loss.

## Current state

- **Unconfirmed destructive actions**:
  - `apps/tasks/src/views/index.vue:156-209` — `handleDeleteSingle` and `handleBulkDelete` immediately invoke `store.deleteTasksPersisted(...)` with no confirmation dialog.
  - `apps/browsers/src/components/browsers/trash-panel.vue:51-61,137-146` — "Delete Forever" button immediately calls `store.removeProfile(id, true, true)`.
  - `apps/browsers/src/components/proxies/proxies-panel.vue:115-125,290-298` — trash button immediately calls `store.removeProxy(id)`.
  - Manual `<AlertDialogAction class="bg-destructive text-destructive-foreground ...">` instead of `variant="destructive"` (or missing variant) in `apps/actions/src/views/{runs.vue:773,804-805,run-detail.vue:918-919}`, `apps/browsers/src/components/browsers/browser-delete-dialog.vue:81-82`, `apps/workspaces/src/components/workspace-delete-dialog.vue:109-110`, `apps/chat/src/components/ChatThreadSidebar.vue:181`.
- **Async/perf hazards in micro-apps**:
  - `apps/browsers/src/stores/proxies.ts:99-101` — unconditional store-level `watch(activeWorkspaceId, () => fetchProxies())` fires requests even when Proxies tab is closed or gateway is local-only.
  - `apps/browsers/src/components/browsers/cookies-dialog.vue:95-99` — `navigator.clipboard.writeText(...)` lacks `try/catch`.
  - `apps/actions/src/components/RunStepList.vue:121-123,193-218` — recomputes `stepErrorTrace` (up to 4× per failed step) and joins lines on every 1s `nowMs` timer tick.
  - `apps/chat/src/ai/local-ops-adapter.ts:590-624` — `reader.read()` loop lacks `try/finally { reader.releaseLock(); }` and cancel on abort; `apps/chat/src/composables/use-operon-chat.ts:117-130,165-207` lacks unmount flush / immediate persist on `deleteThread`/`addCheckpoint`.
- **Duplication & dead code**:
  - `apps/actions/src/views/runs.vue` and `run-detail.vue` duplicate the single-run delete `AlertDialog` and `WorkflowSchemaDialog` trigger wrapper.
  - `apps/tasks/src/views/index.vue:129-271` repeats 9 near-identical `try { ... } catch { notify(...) }` blocks.
  - `apps/chat/src/types.ts:62-115` exports dead `PlanStepView`, `CitationItemView`, `FileTreeNodeView`, `ToolRichPayload`.
  - `packages/effects/common-ui/src/ui/profile/{notification-setting,security-setting}.vue` are 52-line identical duplicates using legacy `FormField` / `space-y-*`.
  - `packages/effects/layouts/src/widgets/preferences/blocks/{input-item,number-field-item}.vue` use `<Button>` instead of `<InputGroupButton>`, omit `inheritAttrs: false`, and repeat `<TooltipProvider>` blocks across 4 block items.
  - `packages/stores/src/modules/access.ts:53-71` reimplements `findMenuByPath` instead of importing `findMenuByPath` from `@operon/utils` (or verify `@operon/stores` allowed deps in `check-architecture.mjs`).
  - `packages/effects/request` (`@operon/request`) has 0 consumers; `apps/shell/src/components/common/spline-robot-banner.vue`, `apps/shell/src/layouts/widgets/dashboard-titlebar.vue`, `apps/shell/src/utils/pagination.ts` (+ test) are unused; `gateway-connection-dialog.vue` & `proxy-bulk-check-dialog.vue` duplicate `navigator.clipboard`; `workspace-create-dialog.vue:48-56` duplicates `normalizeSlug`; `layouts/basic.vue:126` & `api/core/auth.ts:251` use raw `window.open` instead of `openWindow`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Typecheck | `pnpm run check:type` | exit 0, 42 packages pass |
| Architecture & deps | `pnpm run check:architecture && pnpm run check:circular && pnpm run check:dep` | exit 0, 0 boundary violations |
| Lint | `pnpm run lint` | exit 0, 0 errors |
| i18n parity | `pnpm run check:i18n` | exit 0, 100% parity |
| Unit tests | `rtk bypass pnpm run test:unit` | all suites pass |

## Scope

**In scope**:

- `apps/tasks/src/views/index.vue`, `apps/tasks/src/locales/langs/{en-US,vi-VN}/tasks.json`, `apps/tasks/src/tasks/components/__tests__/data-table.test.ts` (plus new `tasks-delete-confirm.test.ts`)
- `apps/browsers/src/components/browsers/{trash-panel.vue,cookies-dialog.vue,browser-delete-dialog.vue}`, `apps/browsers/src/components/proxies/proxies-panel.vue`, `apps/browsers/src/stores/proxies.ts`, `apps/browsers/src/views/browsers.vue`, `apps/browsers/src/locales/langs/{en-US,vi-VN}/browsers.json`
- `apps/actions/src/views/{runs.vue,run-detail.vue}`, `apps/actions/src/components/RunStepList.vue` (plus shared `RunDeleteDialog.vue` if cleaner than inline copies)
- `apps/chat/src/ai/local-ops-adapter.ts`, `apps/chat/src/composables/use-operon-chat.ts`, `apps/chat/src/types.ts`, `apps/chat/src/components/ChatThreadSidebar.vue`
- `apps/workspaces/src/components/workspace-delete-dialog.vue` (`variant="destructive"`)
- `packages/effects/common-ui/src/ui/profile/` (consolidate `notification-setting.vue` + `security-setting.vue` onto `FieldGroup`/`Field`, preserving exported component names if imported by barrel)
- `packages/effects/layouts/src/widgets/preferences/blocks/` (`input-item.vue`, `number-field-item.vue`, optional shared tip helper if ≥3 copies remain)
- `packages/stores/src/modules/access.ts` (check architecture rules before importing `@operon/utils`, or skip cleanly if forbidden)
- Delete dead files: `packages/effects/request/` (update root/lockfile refs if needed and verify `check:dep`/`pnpm check:type`), `apps/shell/src/components/common/spline-robot-banner.vue`, `apps/shell/src/layouts/widgets/dashboard-titlebar.vue`, `apps/shell/src/utils/pagination.ts`, `apps/shell/src/utils/__tests__/pagination.test.ts`
- `apps/shell/src/components/common/{gateway-connection-dialog.vue,proxy-bulk-check-dialog.vue,workspace-create-dialog.vue}`, `apps/shell/src/layouts/basic.vue`, `apps/shell/src/api/core/auth.ts`, `apps/shell/src/store/workspace.ts`

**Out of scope**:

- Hardcoded English -> i18n overhaul & form `FieldGroup` / semantic token migrations (handled systematically in Plan 009)
- Auth session / Tauri fixes (Plan 006)

## Git workflow

- Work on `main`; commit locally with `git commit --no-verify` using `refactor(console): ...` after all checks pass. Do NOT push unless explicitly instructed.

## Steps

### Step 1: Add missing `AlertDialog` confirmations and standardize `variant="destructive"`

1. In `apps/tasks/src/views/index.vue`, route single delete and bulk delete through a `pendingDeleteIds = ref<string[]>([])` state + `<AlertDialog>` (calling `store.deleteTasksPersisted` only after confirm, clearing selection on bulk confirm). Add confirmation title/desc/button locale keys in both `en-US` and `vi-VN` `tasks.json`. Also dedupe the 9 `try/catch` toast handlers via a small local `runWithTaskToast(action, successMsg, fallbackErrorMsg)` helper.
2. In `apps/browsers/src/components/browsers/trash-panel.vue` and `apps/browsers/src/components/proxies/proxies-panel.vue`, add an `<AlertDialog>` confirmation before permanent profile purge (`removeProfile(id, true, true)`) and proxy delete (`removeProxy(id)`), adding matching `en-US` / `vi-VN` keys in `browsers.json`. Also wrap `navigator.clipboard.writeText` in `cookies-dialog.vue:95-99` with `try/catch` + error notification.
3. Update destructive `<AlertDialogAction>` in `apps/actions/src/views/{runs,run-detail}.vue`, `browser-delete-dialog.vue`, `workspace-delete-dialog.vue`, and `ChatThreadSidebar.vue` to use `variant="destructive"` (removing manual `bg-destructive text-destructive-foreground ...` class overrides). **Verify**: `pnpm -F @operon/tasks typecheck && pnpm -F @operon/browsers typecheck && pnpm -F @operon/actions typecheck && pnpm -F @operon/chat typecheck && pnpm -F @operon/workspaces typecheck && pnpm run check:i18n` → exit 0.

### Step 2: Fix Browsers `proxies` store watcher, Actions `RunStepList` & duplicated dialogs, and Chat stream cleanup

1. Remove the unconditional `watch(activeWorkspaceId, ...)` in `apps/browsers/src/stores/proxies.ts:99-101`; instead clear `items.value = []` on workspace change (or reload inside `proxies-panel.vue` / `browsers.vue`'s `activePanel === 'proxies' && gateway.isHealthy` watch).
2. In `apps/actions/src/components/RunStepList.vue`, memoize `stepMetaByKey` (`computed` mapping step name/index -> `filteredLines`, `outputText`, `errorTrace`, `hasFrames`) so `nowMs` 1s ticks no longer rescan logs; extract shared `<RunDeleteAlertDialog>` component (used by both `runs.vue` and `run-detail.vue`).
3. In `apps/chat/src/ai/local-ops-adapter.ts:590-624`, wrap the `reader.read()` loop in `try { ... } finally { try { await reader.cancel(); } catch {} reader.releaseLock(); }`; in `apps/chat/src/composables/use-operon-chat.ts`, add `persistMetadata.flush()` in `deleteThread`, `addCheckpoint`, and `onBeforeUnmount`; delete the 4 unused interfaces in `apps/chat/src/types.ts:62-115`. **Verify**: `pnpm -F @operon/actions typecheck && pnpm -F @operon/browsers typecheck && pnpm -F @operon/chat typecheck` → exit 0.

### Step 3: Consolidate duplicated `common-ui` profile blocks, `preferences` blocks & `shell` helpers

1. Check callers of `NotificationSetting` & `SecuritySetting` in `packages/effects/common-ui/src/ui/profile/`: migrate them to `FieldGroup`/`Field`/`FieldLabel`/`FieldDescription` without `FormField` or `space-y-*` (sharing one reusable switch-list `SwitchSettingList.vue` component internally while keeping public exports intact if referenced).
2. In `packages/effects/layouts/src/widgets/preferences/blocks/`: switch clear `<Button>` in `input-item.vue:88` to `<InputGroupButton size="icon-xs">`, add `defineOptions({ inheritAttrs: false, name: 'PreferenceNumberFieldItem' })` + `v-bind="$attrs"` on `<NumberField>` in `number-field-item.vue`, and deduplicate the repeated help tooltip trigger if cleanly parameterized.
3. In `apps/shell`: switch `gateway-connection-dialog.vue` & `proxy-bulk-check-dialog.vue` to `#/composables`'s `useClipboard`, import `normalizeSlug` from `store/workspace.ts` in `workspace-create-dialog.vue`, switch `window.open` in `basic.vue` & `api/core/auth.ts` to `openWindow`.
4. Check `pnpm run check:architecture` before replacing `findMenu` in `packages/stores/src/modules/access.ts` with `findMenuByPath` from `@operon/utils` (skip this sub-item cleanly if `@operon/stores` cannot depend on `@operon/utils`). **Verify**: `pnpm run check:architecture && pnpm run check:circular && pnpm -F @operon/common-ui typecheck && pnpm -F @operon/layouts typecheck && pnpm -F @operon/shell typecheck` → exit 0.

### Step 4: Prune dead modules (`spline-robot-banner`, `dashboard-titlebar`, `pagination`, `@operon/request`)

1. Confirm zero imports across `console/` first (`rg` / `Select-String`). Remove `apps/shell/src/components/common/spline-robot-banner.vue`, `apps/shell/src/layouts/widgets/dashboard-titlebar.vue`, `apps/shell/src/utils/pagination.ts` + `pagination.test.ts`.
2. Verify zero references to `@operon/request` in `pnpm-workspace.yaml` / `check-typecheck-coverage.mjs` / `turbo.json` / `package.json`, then delete `packages/effects/request` (skip updating `pnpm-lock.yaml` if local-only — or run only read-only checks to verify clean workspace typecheck/dep check). Wait: check if removing a `packages/*` directory without `pnpm install` affects workspace resolution; if `check:dep` or `pnpm` complains without `pnpm install`, move `@operon/request` deletion into a lockfile-aware step or mark if `pnpm-lock.yaml` needs refreshing. **Verify**: `pnpm run release:check && pnpm run check:architecture && pnpm run check:circular && pnpm run check:type && pnpm run lint && pnpm run check:i18n && pnpm run check:dep && rtk bypass pnpm run test:unit` → exit 0, all pass.

## Test plan

- Add component tests verifying `<AlertDialog>` confirmation blocks accidental immediate deletion in Tasks (`apps/tasks`), `TrashPanel` & `ProxiesPanel` (`apps/browsers`).
- Add unit tests for `RunStepList` memoization/failed stack display and `local-ops-adapter` `reader.releaseLock()` cleanup when stream throws/aborts.

## Done criteria

- [ ] Tasks delete, `TrashPanel` purge, and `ProxiesPanel` delete all require `<AlertDialog>` confirmation
- [ ] Zero raw `bg-destructive text-destructive-foreground` manual overrides on `AlertDialogAction` in `actions`, `browsers`, `workspaces`, `chat`
- [ ] Dead shell modules and unused `chat/types.ts` interfaces deleted
- [ ] Full check gate (`check:type`, `check:architecture`, `check:circular`, `lint`, `check:i18n`, `check:dep`, `test:unit`) exits 0
- [ ] `plans/README.md` status row for `008` updated to `DONE`

## STOP conditions

- Removing `packages/effects/request` breaks `pnpm check:type` / `vsh check-dep` without re-running `pnpm install --lockfile-only` and network registry access is unavailable (if so, leave `packages/effects/request` for Plan 010 and note why).
- Importing `@operon/utils` into `@operon/stores` violates `scripts/check-architecture.mjs` dependency rules (leave `getMenuByPath` local if forbidden).

## Maintenance notes

- New destructive actions in any table/sheet/panel MUST render `AlertDialog` with `AlertDialogAction variant="destructive"`, never immediate API execution on row-menu click.
