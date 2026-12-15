# Plan 007: Fix Shared Spinner Export Collision, Nested `onUnmounted`, Timers & Async Guards

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 4cd6415..HEAD -- packages/@core/ui-kit/shadcn-ui/src/ packages/@core/ui-kit/popup-ui/src/ packages/@core/ui-kit/tabs-ui/src/ packages/effects/common-ui/src/ packages/effects/layouts/src/ packages/effects/hooks/src/ packages/kernel/src/` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `4cd6415`, 2026-12-03

## Why this matters

Shared UI primitives and hooks across `packages/@core` and `packages/effects` currently have high-impact runtime bugs that silently affect multiple micro-apps:

1. `@operon-core/shadcn-ui` re-exports `components/spinner/spinner.vue` (an invisible `size-full` overlay `OperonSpinner`) as `Spinner` instead of `ui/spinner/Spinner.vue` (`Loader2Icon`), breaking loading indicators in `TimezoneButton`, `ChatComposer`, `analytics-loading-state`, and `callback.vue`.
2. Four layout widgets register `onUnmounted(...)` _inside_ `onMounted(...)`, where Vue 3 ignores lifecycle hooks — leaking global `window` listeners permanently.
3. `icon-picker` caches rejected fetches forever in `PENDING_REQUESTS`, `CheckUpdates` leaks duplicate `setInterval` timers on tab focus, `ForgetPassword`/`OperonIconButton`/`OperonPinInput`/`OperonCheckButtonGroup` drop or misuse loading props, `drawer.vue`/`schema-sheet.vue`/`alert.vue` lack in-flight close guards, `background-tasks` stays disconnected if gateway boots late, and `draggable-list.vue` eagerly bundles `sortablejs` on initial page load.

## Current state

- `packages/@core/ui-kit/shadcn-ui/src/index.ts:1-5` & `src/ui/index.ts:50-51`:

```ts
export * from './components';
export { default as Spinner } from './components/spinner/spinner.vue';
export * from './ui';
```

(`ui/spinner` is omitted from `src/ui/index.ts`; meanwhile `packages/effects/common-ui/src/components/loading/index.ts:3` intentionally exports `OperonSpinner as Spinner` — check all `{ Spinner } from '@operon-core/shadcn-ui'` imports before editing.)

- Nested `onUnmounted` inside `onMounted`:
  - `packages/effects/layouts/src/widgets/preferences/preferences.vue:24-32`
  - `packages/effects/layouts/src/basic/header/header.vue:185-195`
  - `packages/effects/layouts/src/widgets/global-search/global-search.vue:117-137`
  - `packages/effects/layouts/src/widgets/user-dropdown/user-dropdown.vue:372-382`
- `packages/effects/common-ui/src/components/icon-picker/icons.ts:33-55` — lacks `response.ok` check and `finally` cleanup for `timeoutId` and `PENDING_REQUESTS[prefix]`.
- `packages/effects/common-ui/src/ui/authentication/forget-password.vue:99-106` — misses `:loading="loading"`.
- `packages/@core/ui-kit/shadcn-ui/src/components/pin-input/input.vue:39-41,110-113` — sets `btnLoading = loading || countdown.value > 0` instead of separate `:disabled="disabled || countdown > 0"` + `:loading="loading"`.
- `packages/@core/ui-kit/shadcn-ui/src/components/button/icon-button.vue:46-72` & `check-button-group.vue:26-31,122` — `icon-button` drops `:loading="loading"`; `check-button-group` leaks group-only props via incomplete `objectOmit`.
- `packages/effects/layouts/src/widgets/check-updates/check-updates.vue:97-125` — `start()` never calls `stop()` before creating a new `setInterval`, and restarts polling even when update dialog is `open`.
- `packages/@core/ui-kit/popup-ui/src/drawer/drawer.vue:190`, `alert/alert.vue:130-145,193-195`, `packages/effects/common-ui/src/components/schema-sheet/schema-sheet.vue:193-195,350-355` — missing `!submitting` / `!loading` close guards, uncancelled copy timeout in `schema-sheet.vue`, dynamic `justify-${buttonAlign}` in `alert.vue`.
- `packages/kernel/src/background-tasks.ts:56-120` & `packages/kernel/src/gateway-events.ts:48-52` — `attach()` skips SSE when gateway starts local-only and ignores local-only→healthy transitions; early `EventSource` can miss token before `getGatewayToken()` resolves.
- `packages/effects/hooks/src/use-watermark.ts:6,72-77`, `packages/@core/ui-kit/tabs-ui/src/use-tabs-drag.ts:100-123`, `packages/@core/ui-kit/tabs-ui/src/use-tabs-view-scroll.ts:61-79` — singleton boolean cleanup bug, missing unmount check after `await nextTick()`, missing null guard on `viewportEl`.
- `packages/effects/layouts/src/widgets/preferences/blocks/draggable-list.vue:9` — eager top-level `import Sortable from 'sortablejs'` instead of `@operon-core/composables`'s lazy `useSortable`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Typecheck | `pnpm run check:type` | exit 0, 42 packages pass |
| Lint | `pnpm run lint` | exit 0, 0 errors |
| Targeted tests | `rtk bypass pnpm exec vitest run --dom packages/` | all package unit tests pass |

## Scope

**In scope**:

- `packages/@core/ui-kit/shadcn-ui/src/index.ts`, `src/ui/index.ts`, `src/components/pin-input/input.vue`, `src/components/button/icon-button.vue`, `src/components/button/check-button-group.vue`
- `packages/@core/ui-kit/popup-ui/src/{drawer/drawer.vue,alert/alert.vue}`
- `packages/@core/ui-kit/tabs-ui/src/{use-tabs-drag.ts,use-tabs-view-scroll.ts}`
- `packages/effects/common-ui/src/{components/icon-picker/icons.ts,components/schema-sheet/schema-sheet.vue,ui/authentication/forget-password.vue}`
- `packages/effects/layouts/src/widgets/{preferences/preferences.vue,preferences/blocks/draggable-list.vue,check-updates/check-updates.vue,global-search/global-search.vue,user-dropdown/user-dropdown.vue}` + `packages/effects/layouts/src/basic/header/header.vue` + `packages/effects/layouts/package.json` (remove unused `@types/sortablejs` if unused elsewhere in `layouts`)
- `packages/effects/hooks/src/use-watermark.ts`
- `packages/kernel/src/background-tasks.ts` (and `heartbeat.ts` if exposing transition callback cleanly)
- Unit tests under `packages/` covering these regressions

**Out of scope**:

- Deleting `packages/@core/ui-kit/shadcn-ui` unused `ui/*` folders or migrating `cn` imports (handled cleanly in Plan 010)
- Auth store / router / Tauri files (Plan 006)

## Git workflow

- Work on `main`; commit locally with `git commit --no-verify` using `fix(packages): ...` after all verification commands pass. Do NOT push unless explicitly instructed.

## Steps

### Step 1: Fix `Spinner` barrel export and button/pin-input loading props

1. Grep `Spinner` imports from `@operon-core/shadcn-ui` across the monorepo to confirm all callers expect the inline `<Loader2Icon>` (`TimezoneButton`, `ChatComposer`, `analytics-loading-state`, `callback.vue`). Export `./spinner` from `packages/@core/ui-kit/shadcn-ui/src/ui/index.ts` and remove `export { default as Spinner } from './components/spinner/spinner.vue'` from `src/index.ts:2` (preserving `OperonSpinner` via `export * from './components'`).
2. Add `:loading="loading"` to `<OperonButton>` in `packages/effects/common-ui/src/ui/authentication/forget-password.vue:103`.
3. In `packages/@core/ui-kit/shadcn-ui/src/components/pin-input/input.vue:39-41,110-116`, bind `:disabled="disabled || countdown > 0"` and `:loading="loading"` separately (delete `btnLoading`).
4. Forward `:loading="loading"` on both `<OperonButton>`s in `icon-button.vue`, and exclude `'gap' | 'multiple' | 'showIcon' | 'allowClear' | 'maxCount' | 'beforeChange' | 'modelValue'` in `check-button-group.vue`'s `objectOmit`. **Verify**: `pnpm -F @operon-core/shadcn-ui typecheck && pnpm -F @operon/common-ui typecheck` → exit 0.

### Step 2: Fix nested `onUnmounted`, `CheckUpdates` timers, `useWatermark`, `tabs-ui`, and lazy `sortablejs`

1. Hoist window listener handlers to `<script setup>` top level and register `onMounted`/`onUnmounted` as siblings in `preferences.vue`, `header.vue`, `global-search.vue`, and `user-dropdown.vue`.
2. In `check-updates.vue`, call `stop()` at the top of `start()` and skip restarting polling while `open.value` is `true` (and clean up `stop()` in `onUnmounted` if not already present).
3. In `use-watermark.ts`, replace boolean `unmountedHooked` with reference counting (`activeConsumers`) paired with `tryOnScopeDispose`/`onUnmounted` so destroying one consumer keeps others intact until the last unmounts.
4. In `use-tabs-drag.ts`, set `isUnmounted = true` in `onUnmounted` and destroy any `Sortable` resolved after unmount; in `use-tabs-view-scroll.ts`, return early when `!viewportEl`.
5. In `draggable-list.vue`, replace eager `import Sortable from 'sortablejs'` with `@operon-core/composables`'s lazy `useSortable` (or dynamic `import('sortablejs')`) with an unmount guard, and drop `@types/sortablejs` from `packages/effects/layouts/package.json` if no other file imports it. **Verify**: `pnpm -F @operon/layouts typecheck && pnpm -F @operon/hooks typecheck && pnpm -F @operon-core/tabs-ui typecheck` → exit 0.

### Step 3: Fix `icon-picker`, overlay close guards (`drawer`, `alert`, `schema-sheet`), and `background-tasks` reconnect

1. In `packages/effects/common-ui/src/components/icon-picker/icons.ts`, check `if (!res.ok) throw new Error(...)`, wrap timeout and `PENDING_REQUESTS[prefix]` cleanup inside `finally` (`clearTimeout(timeoutId); Reflect.deleteProperty(PENDING_REQUESTS, prefix);`).
2. Guard `@update:open` with `!submitting` in `drawer.vue:190` and `schema-sheet.vue:350` (track & clear `copiedHeaderId` timeout on unmount in `schema-sheet.vue`), and early-return in `alert.vue` `handleOpenChange` when `loading.value` is true + replace dynamic `justify-${buttonAlign}` with a static class map (`{ start: 'justify-start', center: 'justify-center', end: 'justify-end' }`).
3. In `packages/kernel/src/background-tasks.ts`, subscribe/watch gateway status transitions while `subscribers > 0` so going `local-only -> healthy` triggers `ensureEventSource()` + `refresh(true)` (and going `local-only` calls `disconnect()`). Also ensure `gateway-events` passes token asynchronously or reconnects once token loads if missing on cold start. **Verify**: `pnpm -F @operon/common-ui typecheck && pnpm -F @operon-core/popup-ui typecheck && pnpm -F @operon/kernel typecheck` → exit 0.

### Step 4: Add targeted regression tests & run full package checks

Add unit tests for: `fetchIconsData` retrying after failed fetch (`icon-picker.test.ts`), `TimezoneButton` rendering inline `<svg>` spinner (not overlay), `OperonPinInput` not showing loading spinner during countdown, `background-tasks` attaching SSE on gateway local-only -> healthy recovery, and `CheckUpdates` not duplicating intervals. **Verify**: `pnpm run check:type && pnpm run lint && rtk bypass pnpm run test:unit` → exit 0, all pass.

## Test plan

- `packages/effects/common-ui/src/components/icon-picker/__tests__/icon-picker.test.ts` — add test asserting rejected fetch clears `PENDING_REQUESTS` and subsequent call retries.
- `packages/kernel/src/__tests__/background-tasks.test.ts` (create) — test `attach()` connects when gateway recovers from local-only to healthy and `detach()` disconnects.
- `packages/effects/layouts/src/widgets/__tests__/check-updates-and-spinner.test.ts` (create) — test `Spinner` inline rendering on `TimezoneButton` + single interval on `visibilitychange` in `CheckUpdates`.

## Done criteria

- [ ] `pnpm run check:type` exits 0
- [ ] `pnpm run lint` exits 0
- [ ] `pnpm run check:circular && pnpm run check:dep` exit 0
- [ ] `rtk bypass pnpm run test:unit` exits 0 with new tests passing
- [ ] `plans/README.md` status row for `007` updated to `DONE`

## STOP conditions

- Any consumer outside `packages/effects/common-ui` imports `{ Spinner } from '@operon-core/shadcn-ui'` expecting a full-screen overlay instead of inline `<Loader2Icon>`.
- Replacing `Sortable` in `draggable-list.vue` changes DOM attribute order expected by existing preferences tests (`widget-registry.test.ts`).

## Maintenance notes

- Keep `OperonSpinner` (`components/spinner`) strictly for full-container loading overlays and `Spinner` (`ui/spinner`) strictly for inline button/text indicators matching `shadcn-vue`.
- Never call Vue lifecycle hooks (`onUnmounted`, `onBeforeUnmount`) inside `onMounted` or async callbacks.
