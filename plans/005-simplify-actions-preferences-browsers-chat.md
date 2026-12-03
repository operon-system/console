# Plan 005: Simplify `Actions` God Screen, Collapse `Preferences` Prop-Drilling, and Trim `Browsers`/`Chat` Bloat

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git -C . diff --stat 2299bea..HEAD -- apps/actions apps/browsers/src/views/browsers.vue apps/browsers/src/stores/browsers.ts packages/effects/layouts/src/widgets/preferences packages/effects/layouts/src/widgets/__tests__/widget-registry.test.ts apps/chat`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: `plans/001-restore-typecheck-and-button-adapter.md`
- **Category**: perf
- **Planned at**: commit `2299bea`, 2026-12-03

## Why this matters

Four high-complexity areas accumulate technical debt, slow runtime paths, and speculative bloat contrary to Ponytail simplicity:
1. `apps/actions/src/views/run-detail.vue` is a 1,204-line god view that silently falls back to `store.runRecords[0]` for unknown `runId`s, hides `store.error`, deletes runs without confirmation, duplicates the `Queue` sidebar layout with `runs.vue`, and re-parses the full CI log text on every 60ms stream batch.
2. `packages/effects/layouts/src/widgets/preferences/` ships a 610-line unimported `preferences-drawer.vue`, dead `useOpenPreferences`, an empty `notifications` tab, and an 80-`defineModel` + string-key `attrs`/`listen` prop-drilling layer even though sibling blocks (`color-toggle.vue`, `theme-toggle.vue`) access `preferences` / `updatePreferences` directly.
3. `apps/browsers/src/views/browsers.vue` mounts all tabs eagerly with `:unmount-on-hide="false"`, renders two live `<SseMissionPanel>` instances, and `batchLaunchSelected`/`batchStopSelected` issue N sequential full-list refetches.
4. `apps/chat` breaks standalone `/index` redirect (`'/chat'`), leaks `checkpointsByThread` & copy timers, deletes threads without confirmation, and ships synthetic mock `FileTree`/`ChainOfThought` trees + fabricated character-multiplied token stats.

## Current state

- **`apps/actions` bugs & complexity**:
  - `apps/actions/src/views/run-detail.vue:145-150`:
    ```ts
    const record = computed(
      () =>
        (runIdParam.value ? store.runById(runIdParam.value) : null) ??
        store.runRecords[0] ??
        null,
    );
    ```
    Passing an unknown `runId` silently displays `runRecords[0]` instead of not-found. Lines 501–510 delete a run without `<AlertDialog>` confirmation, and `store.error` is never shown. Both `runs.vue:330-398` and `run-detail.vue:519-575` duplicate the `<Queue>` sidebar shell.
  - `apps/actions/src/stores/ci-logs.ts`: `runRecords` re-parses `processStream.fullText.value` on every chunk; `if (silent || isNetworkUnreachableError(error))` (line 396) hides HTTP 500/parse errors during silent refreshes; `stopActiveRun` creates an untracked 300ms timeout; `runs.vue` and `run-detail.vue` both call `store.disposeStream()` on unmount.
- **Preferences prop-drilling & dead files (`packages/effects/layouts/src/widgets/preferences/`)**:
  - `preferences-drawer.vue` (610 lines) and `use-open-preferences.ts` (16 lines) have zero callers (`preferences.vue` renders `SettingsDialog`). `settings-dialog.vue:736-744` renders an empty `notifications` `<TabsContent>`.
  - `preferences.vue:47-86` loops every key of `preferences` to build ~60 `attrs` + `listen` listeners, while `settings-dialog.vue:88-305` declares ~80 `defineModel` bindings only to forward them down to blocks (`blocks/*`). Meanwhile `color-toggle.vue` / `theme-toggle.vue` read `usePreferences()` directly.
- **`apps/browsers` eager tabs + N+1 batch** (`apps/browsers/src/views/browsers.vue` lines 497–500, 638–672; `stores/browsers.ts` lines 396–416, 511–541):
  - `:unmount-on-hide="false"` mounts `DriversPanel`, `ProxiesPanel`, `TrashPanel`, and a second `<SseMissionPanel>` immediately on initial view load, firing duplicate fetches.
  - `launchMutation` / `stopMutation` call `await fetchBrowsers(true)` inside `onSuccess`, and `batchLaunchSelected`/`batchStopSelected` loop sequentially (`for ... of`), issuing 2N HTTP calls.
- **`apps/chat` bugs & YAGNI bloat**:
  - `apps/chat/src/manifest.ts:25-33`: `ChatIndexRedirect` sets `redirect: '/chat'`, which 404s when mounted standalone under `'/'` (`bootstrap.ts:24-31`).
  - `apps/chat/src/components/ChatWorkspaceSession.vue:62-87`: fabricates `inputTokens = Math.ceil(chars * 0.14)`, `outputTokens = Math.ceil(chars * 0.12)`.
  - `apps/chat/src/components/ChatComposer.vue:101-108`: checks `if (!promptText.includes('127.0.0.1'))` instead of a typed slash-command flag.
  - `apps/chat/src/components/ChatToolRichView.vue`: imports ~45 primitives partly for hardcoded mock `ChainOfThought` / `FileTree` blocks. `ChatThreadSidebar.vue:99-118` uses `text-[11px]`/`text-[10px]` below `SPEC-0101` 12px floor and deletes threads without confirmation; `use-operon-chat.ts:165-182` orphans `checkpointsByThread[id]`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `pnpm run check:type` | exit 0 |
| Lint & i18n | `pnpm run lint && pnpm run check:i18n` | exit 0 |
| Architecture & circular | `pnpm run check:architecture && pnpm run check:circular` | exit 0 |
| Tests | `rtk bypass pnpm test:unit -- apps/actions apps/browsers apps/chat packages/effects/layouts` | all pass |

## Scope

**In scope**:
- `apps/actions/src/views/run-detail.vue`, `apps/actions/src/views/runs.vue`, `apps/actions/src/stores/ci-logs.ts`, plus extracted `apps/actions/src/components/{RunStepList,WorkflowQueueSidebar}.vue` (create) and `apps/actions/src/views/__tests__/run-detail.test.ts`
- `packages/effects/layouts/src/widgets/preferences/preferences-drawer.vue` (delete)
- `packages/effects/layouts/src/widgets/preferences/use-open-preferences.ts` (delete) + `index.ts` export update
- `packages/effects/layouts/src/widgets/preferences/{preferences,settings-dialog}.vue` + direct child `blocks/*.vue` + `packages/effects/layouts/src/widgets/__tests__/widget-registry.test.ts`
- `apps/browsers/src/views/browsers.vue` & `apps/browsers/src/stores/browsers.ts`
- `apps/chat/src/manifest.ts`, `apps/chat/src/types.ts`, `apps/chat/src/ai/operon-tools.ts`, `apps/chat/src/composables/use-operon-chat.ts`, `apps/chat/src/components/{ChatComposer,ChatMessageTurn,ChatThreadSidebar,ChatToolRichView,ChatWorkspaceSession}.vue`, `apps/chat/src/__tests__/operon-chat-engine.test.ts`

**Out of scope** (do NOT touch):
- `apps/browsers/src/components/browsers/browser-form-sheet.vue` or DataTable toolbars (Plans 002 & 004).
- Incremental streaming parser rewrite inside `apps/actions/src/utils/ci-log-parser.ts` unless trivial — memoize/debounce full re-parses cleanly without breaking `ci-log-parser.test.ts`.
- Adding notifications backend settings to `SettingsDialog` (simply remove the empty placeholder tab).

## Git workflow

- Branch: `advisor/005-simplify-actions-preferences-browsers-chat`
- Commit style: `refactor(actions,layouts,browsers,chat): fix stream/batch bugs and trim YAGNI complexity`
- Commit locally with `git commit --no-verify`. Do NOT push.

## Steps

### Step 1: Fix `actions` detail fallback, error display, delete confirm, and stream cleanup

1. In `apps/actions/src/views/run-detail.vue`:
   - Change `record` at lines 145–150 so if `runIdParam.value` is non-empty and `store.runById(runIdParam.value)` is missing, it returns `null` (only fall back to `store.runRecords[0]` when `runIdParam.value === ''`).
   - Show `<Alert variant="destructive">` for `store.error` and `<Skeleton>` when `store.loading && !record` instead of misleading `"Run not found"`.
   - Guard single-run delete behind an `<AlertDialog>` confirmation (apply the same confirmation dialog cleanly to single-run delete in `runs.vue:693-703`).
   - Extract the step list + highlighted output section into `apps/actions/src/components/RunStepList.vue` and extract shared Queue nav styling if helpful (reducing `run-detail.vue` well below 600 lines).
2. In `apps/actions/src/stores/ci-logs.ts`:
   - Line 396: only suppress `isNetworkUnreachableError(error)` when `silent` is true so HTTP 500/parse errors surface.
   - Track the `stopActiveRun` 300ms timeout and clear it in `disposeStream()`.
   - Add subscriber ref-counting (or check active route) so navigating from `runs.vue` -> `run-detail.vue` during a live run doesn't kill `processStream`.

**Verify**: `pnpm -F @operon/actions typecheck && rtk bypass pnpm test:unit -- apps/actions` -> all pass.

### Step 2: Collapse `Preferences` dead code and 80-`defineModel` layer

First verify with `git grep -n -E "preferences-drawer|PreferencesDrawer|useOpenPreferences" -- apps packages` that zero app callers depend on `preferences-drawer.vue` or `useOpenPreferences`.
1. Delete `preferences-drawer.vue` and `use-open-preferences.ts` (and remove `useOpenPreferences` from `index.ts`).
2. Remove the empty `<TabsContent value="notifications">` and its tab trigger from `settings-dialog.vue`.
3. Migrate `settings-dialog.vue` blocks (`blocks/layout/*`, `blocks/theme/*`, `blocks/general/*`, etc.) to read `usePreferences()` / call `updatePreferences(...)` directly (matching `blocks/custom/custom.vue`), removing the ~80 `defineModel` declarations from `settings-dialog.vue` and deleting the reflection `attrs` & `listen` builders in `preferences.vue`. Update `widget-registry.test.ts` to assert direct preferences store state updates cleanly. Also fix copy-pasted `defineOptions({ name })` duplicates in `radius.vue`, `input-item.vue`, `number-field-item.vue`, and `global.vue`.

**Verify**: `pnpm -F @operon/layouts typecheck && rtk bypass pnpm test:unit -- packages/effects/layouts` -> all pass.

### Step 3: Fix `browsers` eager tabs / N+1 batch & `chat` YAGNI cleanup

1. In `apps/browsers`:
   - In `views/browsers.vue`: remove `:unmount-on-hide="false"` on `<Tabs>` (lines 497–500) so `ProxiesPanel`, `DriversPanel`, and `TrashPanel` mount and fetch lazily when activated, remove duplicate on-mount `driversStore.fetchDrivers()` if `DriversPanel` owns it, and render `<SseMissionPanel>` only once (via responsive container or active breakpoint check). Make `handleRefreshActive` `async` with `try/catch` error notifications.
   - In `stores/browsers.ts`: allow `launchProfile` / `stopProfile` (or internal helper) to skip `fetchBrowsers(true)` during batch loops, running `Promise.allSettled` followed by a single `await fetchBrowsers(true)`.
2. In `apps/chat`:
   - `manifest.ts:28`: change `redirect: '/chat'` -> `redirect: { name: 'ChatIndex' }`.
   - `types.ts` + `ChatComposer.vue:101-108`: replace `promptText.includes('127.0.0.1')` with `autoSubmit?: boolean` on `SlashCommandDef`.
   - `use-operon-chat.ts:165-182`: delete `checkpointsByThread.value[id]` inside `deleteThread(id)`; clear copy timeout on unmount in `ChatMessageTurn.vue`; confirm thread deletion with `<AlertDialog>` in `ChatThreadSidebar.vue` and upgrade `text-[10px]`/`text-[11px]` to >= `12px` (`text-xs` / `text-ui-caption`).
   - `ChatToolRichView.vue` & `ChatWorkspaceSession.vue`: remove synthetic mock `ChainOfThought` / `FileTree` blocks and fabricated `chars * 0.14` token estimates unless backed by real tool metadata.

**Verify**: `pnpm run check:type && pnpm run lint && pnpm run check:i18n && rtk bypass pnpm test:unit -- apps/actions apps/browsers apps/chat packages/effects/layouts` -> all exit 0.

## Test plan

- `apps/actions/src/views/__tests__/run-detail.test.ts`: test unknown `:runId` renders not-found empty state instead of `runRecords[0]`, `store.error` renders destructive Alert, and single-run delete opens confirmation before deleting.
- `apps/browsers/src/stores/__tests__/browsers.test.ts`: test `batchLaunchSelected` / `batchStopSelected` with 3 profiles issues only 1 `fetchBrowsers` refresh instead of 3.
- `apps/chat/src/__tests__/operon-chat-engine.test.ts`: test `deleteThread` prunes matching `checkpointsByThread` entry from `localStorage`.
- Run: `rtk bypass pnpm test:unit -- apps/actions apps/browsers apps/chat packages/effects/layouts`.

## Done criteria

- [ ] `preferences-drawer.vue` & `use-open-preferences.ts` deleted; `settings-dialog.vue` has zero redundant `defineModel` passthroughs
- [ ] `run-detail.vue` returns `null` for unknown `runId`, confirms deletes via `AlertDialog`, and stays < 650 lines via `RunStepList.vue`
- [ ] `batchLaunchSelected` / `batchStopSelected` execute concurrently with at most 1 list refresh
- [ ] `ChatIndexRedirect` redirects by route name `'ChatIndex'`; zero `chars * 0.14` mock math or hardcoded `127.0.0.1` auto-submit check remain
- [ ] `pnpm run check:type && pnpm run lint && pnpm run check:i18n` exit 0
- [ ] `rtk bypass pnpm test:unit -- apps/actions apps/browsers apps/chat packages/effects/layouts` passes
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

- Removing `:unmount-on-hide="false"` breaks tab badge counts (`proxiesStore.items.length`, `driversStore.stats.total`, `trashCount`) expected on first paint — if badge counts are needed immediately, keep lightweight summary counts without mounting hidden panels or keep only lightweight store fetch.
- `widget-registry.test.ts` or preferences E2E specs expect `SettingsDialog` props externally via `v-model:*` — stop and check external callers before deleting those props.
- `run-detail.vue` step extraction changes data-testids inspected by `e2e/` — verify `git grep -n "data-testid" -- apps/actions e2e` first.

## Maintenance notes

- Preference blocks now follow `color-toggle.vue`: read `usePreferences()` and call `updatePreferences(...)` directly rather than threading props through `preferences.vue` and `settings-dialog.vue`.
- Any new slash command in `apps/chat` controls auto-submission via `SlashCommandDef.autoSubmit`, never string matching on IP addresses.
