# Plan 002: Consolidate Duplicated DataTable Toolbars, Bulk Bars, Column Helpers, and Prune Dead Browser Table State

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git -C . diff --stat 2299bea..HEAD -- packages/effects/common-ui/src/components/data-table apps/browsers/src/components/browsers/browsers-table-toolbar.vue apps/browsers/src/components/drivers/drivers-table-toolbar.vue apps/tasks/src/tasks/components/tasks-table-toolbar.vue apps/browsers/src/components/browsers/browsers-table-bulk-bar.vue apps/tasks/src/tasks/components/tasks-table-bulk-bar.vue apps/browsers/src/components/browsers/columns.ts apps/browsers/src/components/drivers/columns.ts apps/tasks/src/tasks/components/columns.ts apps/browsers/src/stores/browsers.ts apps/browsers/src/stores/__tests__/browsers.test.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/001-restore-typecheck-and-button-adapter.md`
- **Category**: tech-debt
- **Planned at**: commit `2299bea`, 2026-12-03

## Why this matters

All three CRUD DataTable screens (`browsers`, `drivers`, and `tasks`) already converged on the unified Option A filter UI (`DataTableFilterMenu` + `DataTableActiveFilters`), yet still copy-paste identical toolbar scaffolding (`InputGroup` search + `/` global `Kbd` shortcut), floating bulk-action bottom bars (`Transition` + `Esc` listener), and `columns.ts` table helpers (`includesFilterFn`, `stopPropagationWrap`). Meanwhile, `DataTableFacetedFilter` in `@operon/common-ui` and ~90 lines of client-side filter/selection state in `useBrowsersStore` (`stats.selected`, `filteredItems`, `selectedIds`, etc.) have zero UI callers. Extracting the minimal shared primitives into `@operon/common-ui` and deleting the dead store/filter code eliminates 3-way drift without adding premature abstraction layers.

## Current state

- **Identical DataTable toolbars across 3 screens**:
  - `apps/browsers/src/components/browsers/browsers-table-toolbar.vue` (lines 125–196)
  - `apps/browsers/src/components/drivers/drivers-table-toolbar.vue` (lines 111–184)
  - `apps/tasks/src/tasks/components/tasks-table-toolbar.vue` (lines 132–226)
  Each duplicates: `searchWrapperRef`, `setSearch()`, `handleGlobalSlash(e)` (`window.addEventListener('keydown', ...)` / `onBeforeUnmount`), `<InputGroup class="bg-background h-8">` + `<Search>` + `<X>` clear + `<Kbd>/</Kbd>`, `<DataTableFilterMenu>`, `<DataTableDensityToggle>`, `<DataTableViewOptions>`, and `<DataTableActiveFilters>`. Only `tasks-table-toolbar.vue` lines 191–211 add a `Pinned` star button beside `<DataTableFilterMenu>`.
- **Identical Bulk Bars across 2 screens**:
  - `apps/browsers/src/components/browsers/browsers-table-bulk-bar.vue` (lines 24–116)
  - `apps/tasks/src/tasks/components/tasks-table-bulk-bar.vue` (lines 116–258)
  Both render `<Transition>` + `fixed bottom-6 left-1/2 z-40 ...`, handle `Escape` key via `window.addEventListener`, show count `<Badge>` + label + `<Separator orientation="vertical" />`, domain action buttons, another `<Separator />`, and `<Button @click="emit('clear')"><X /><Kbd>Esc</Kbd></Button>`.
- **Duplicate `columns.ts` helpers**:
  - `apps/browsers/src/components/browsers/columns.ts` (lines 26–30, 58–67)
  - `apps/browsers/src/components/drivers/columns.ts` (lines 31–35)
  - `apps/tasks/src/tasks/components/columns.ts` (lines 44–59)
  All repeat identical `includesFilterFn` and/or `stopPropagationWrap` functions.
- **Dead shared filter component**:
  - `packages/effects/common-ui/src/components/data-table/index.ts:5` exports `DataTableFacetedFilter` (`data-table-faceted-filter.vue`). Grep across `apps/**/src/**` and `packages/**/src/**` confirms zero callers remain.
- **Dead client-side filter/selection state in `useBrowsersStore`**:
  - `apps/browsers/src/stores/browsers.ts` (lines 56–62, 116–204, 794–855) exports `searchQuery`, `statusFilter`, `proxyFilter`, `platformFilter`, `filteredItems`, `selectedIds`, `selectedProfiles`, `allFilteredSelected`, `toggleSelected`, `toggleSelectAllFiltered`, `clearSelection`, and `stats.selected`. `apps/browsers/src/views/browsers.vue` passes `store.items` straight to `<DataTable>`, which owns filtering and row selection internally. Only `apps/browsers/src/stores/__tests__/browsers.test.ts` touches those dead fields; `batchLaunchSelected` / `batchStopSelected` / `batchRemoveSelected` take explicit `targets?: BrowserProfileRecord[]` or `targetIds?: string[]` from `BrowsersView`.
- **Conventions (`ponytail` + `shadcn-vue`)**:
  - Keep `DataTableToolbar` and `DataTableBulkBar` thin and compositional (`#filters-extra` and `#default` action slots, zero config-object explosion).
  - Use `@operon/common-ui/src/components/data-table/__tests__/data-table.test.ts` for testing `DataTableToolbar` and `DataTableBulkBar`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Architecture & circular check | `pnpm run check:architecture && pnpm run check:circular` | exit 0 |
| Typecheck | `pnpm run check:type` | exit 0 |
| Lint + i18n | `pnpm run lint && pnpm run check:i18n` | exit 0 |
| Unit tests | `rtk bypass pnpm test:unit -- packages/effects/common-ui/src/components/data-table apps/browsers apps/tasks` | all pass |

## Scope

**In scope** (the only files you may create/modify/delete):
- `packages/effects/common-ui/src/components/data-table/data-table-toolbar.vue` (create)
- `packages/effects/common-ui/src/components/data-table/data-table-bulk-bar.vue` (create)
- `packages/effects/common-ui/src/components/data-table/columns-helpers.ts` (create)
- `packages/effects/common-ui/src/components/data-table/data-table-faceted-filter.vue` (delete)
- `packages/effects/common-ui/src/components/data-table/index.ts` (update exports)
- `packages/effects/common-ui/src/components/data-table/__tests__/data-table.test.ts` (add toolbar/bulk-bar/helper tests)
- `apps/browsers/src/components/browsers/browsers-table-toolbar.vue`
- `apps/browsers/src/components/drivers/drivers-table-toolbar.vue`
- `apps/tasks/src/tasks/components/tasks-table-toolbar.vue`
- `apps/browsers/src/components/browsers/browsers-table-bulk-bar.vue`
- `apps/tasks/src/tasks/components/tasks-table-bulk-bar.vue`
- `apps/browsers/src/components/browsers/columns.ts`
- `apps/browsers/src/components/drivers/columns.ts`
- `apps/tasks/src/tasks/components/columns.ts`
- `apps/browsers/src/stores/browsers.ts`
- `apps/browsers/src/stores/__tests__/browsers.test.ts`

**Out of scope** (do NOT touch):
- `apps/browsers/src/components/browsers/browser-form-sheet.vue` or color tokens inside `tasks/data/data.ts` (covered in Plan 004).
- `apps/tasks/src/stores/sample.ts` rename/offline behavior (covered in Plan 003).
- `OperonTableAction` in `packages/@core/ui-kit/shadcn-ui` (leave untouched unless explicitly scoped).
- `apps/browsers/src/components/browsers/browsers-table-metrics.vue` / `drivers-table-metrics.vue` / `tasks-table-metrics.vue` (already thin wrappers around shared `MetricCard` + `resolveTableMetricPresetKey` / `toggleTableMetricPreset`; extraction would be premature abstraction per Ponytail).

## Git workflow

- Branch: `advisor/002-dedupe-datatable-chrome`
- Commit style: `refactor(common-ui,browsers,tasks): extract DataTableToolbar, DataTableBulkBar, and column helpers`
- Commit locally with `git commit --no-verify`. Do NOT push.

## Steps

### Step 1: Add `columns-helpers.ts`, `DataTableToolbar.vue`, and `DataTableBulkBar.vue` in `common-ui`

1. Create `packages/effects/common-ui/src/components/data-table/columns-helpers.ts`:
   - `export function includesFilterFn(row: { getValue: (id: string) => unknown }, id: string, value: string[]): boolean`
   - `export function stopPropagationWrap(className: string, children: VNode[])`
2. Create `packages/effects/common-ui/src/components/data-table/data-table-toolbar.vue`:
   - Props: `table: Table<any>`, `fields: DataTableFilterField[]`, `searchColumnId: string`, `searchPlaceholder: string`, `clearSearchLabel: string`, `density: DataTableDensity` (v-model `'density'`).
   - Renders the unified `InputGroup` search + global `/` shortcut listener (`searchWrapperRef`), `DataTableFilterMenu`, named slot `#filters-extra`, `DataTableDensityToggle`, `DataTableViewOptions`, and `DataTableActiveFilters`.
3. Create `packages/effects/common-ui/src/components/data-table/data-table-bulk-bar.vue`:
   - Props: `count: number`, `selectedLabel: string`, `showCountBadge?: boolean` (default `true`).
   - Emits: `clear: []`.
   - Manages the `Transition`, `Escape` keydown listener (skipping when `[data-state="open"][role="dialog"]` exists), count `Badge`, `Separator`, `#default` actions slot, `Separator`, and `<Kbd>Esc</Kbd>` close button.
4. Remove `data-table-faceted-filter.vue` (first verify `git grep DataTableFacetedFilter -- apps packages` shows only `data-table/` itself) and export `DataTableToolbar`, `DataTableBulkBar`, `includesFilterFn`, and `stopPropagationWrap` from `packages/effects/common-ui/src/components/data-table/index.ts`.

**Verify**: `pnpm -F @operon/common-ui typecheck && rtk bypass pnpm test:unit -- packages/effects/common-ui/src/components/data-table` -> exit 0.

### Step 2: Adopt shared DataTable chrome in `apps/browsers` and `apps/tasks`

1. Update `browsers-table-toolbar.vue`, `drivers-table-toolbar.vue`, and `tasks-table-toolbar.vue` to delegate to `<DataTableToolbar>`, keeping only each screen's `filterFields` computed and (for `tasks`) the `<template #filters-extra>` Pinned button.
2. Update `browsers-table-bulk-bar.vue` and `tasks-table-bulk-bar.vue` to wrap `<DataTableBulkBar :count="..." :selected-label="..." @clear="emit('clear')">` and keep only their domain buttons/dropdowns inside the default slot.
3. Update `apps/browsers/src/components/browsers/columns.ts`, `apps/browsers/src/components/drivers/columns.ts`, and `apps/tasks/src/tasks/components/columns.ts` to import `includesFilterFn` and `stopPropagationWrap` from `@operon/common-ui`.

**Verify**: `pnpm -F @operon/browsers typecheck && pnpm -F @operon/tasks typecheck && rtk bypass pnpm test:unit -- apps/browsers apps/tasks` -> all pass.

### Step 3: Prune dead client-side filter and selection state from `useBrowsersStore`

Before deleting, verify with `git grep -n -E "\b(filteredItems|selectedIds|selectedProfiles|allFilteredSelected|toggleSelected|toggleSelectAllFiltered|clearSelection|searchQuery|statusFilter|proxyFilter|platformFilter|stats\.selected)\b" -- apps/browsers/src` that zero non-test UI components call them (note `browsers.test.ts` may test them; inspect lines 112–135 of `browsers.test.ts` and `batchLaunchSelected`/`batchStopSelected`/`batchRemoveSelected` signatures).
Remove the unused filter refs, selection refs, computeds (`filteredItems`, `selectedProfiles`, `allFilteredSelected`), actions (`toggleSelected`, `toggleSelectAllFiltered`, `clearSelection`), `syncSelectionAndDetail` pruning of `selectedIds`, and `stats.selected`. Make `batchLaunchSelected(targets: BrowserProfileRecord[])`, `batchStopSelected(targets: BrowserProfileRecord[])`, and `batchRemoveSelected(force = false, targetIds: string[] = [])` take explicit row/id arguments (matching how `browsers.vue` calls them), and update `apps/browsers/src/stores/__tests__/browsers.test.ts`.

**Verify**: `pnpm run check:type && pnpm run lint && pnpm run check:i18n && rtk bypass pnpm test:unit -- apps/browsers apps/tasks` -> all pass.

## Test plan

- In `packages/effects/common-ui/src/components/data-table/__tests__/data-table.test.ts`, add unit tests for:
  1. `DataTableToolbar`: renders search `InputGroup`, updates column filter value on input, clears on `X` click, focuses on `/` keypress unless target is an `INPUT`/`TEXTAREA`/`SELECT`, and renders `#filters-extra` slot content.
  2. `DataTableBulkBar`: hides when `count === 0`, renders `#default` actions when `count > 0`, emits `clear` on `Escape` keypress, ignores `Escape` when an open dialog (`[data-state="open"][role="dialog"]`) is present.
  3. `includesFilterFn`: matches array membership cleanly.
- Verify existing `apps/browsers/src/views/__tests__/{browsers,drivers}.test.ts` and `apps/tasks/src/tasks/components/__tests__/data-table.test.ts` stay green without behavior changes.

## Done criteria

- [ ] `DataTableFacetedFilter` removed cleanly (`git grep DataTableFacetedFilter` returns 0 matches)
- [ ] `browsers-table-toolbar.vue`, `drivers-table-toolbar.vue`, `tasks-table-toolbar.vue` each delegate toolbar markup and `/` listener to `<DataTableToolbar>`
- [ ] `browsers-table-bulk-bar.vue` and `tasks-table-bulk-bar.vue` delegate bar shell and `Esc` listener to `<DataTableBulkBar>`
- [ ] `pnpm run check:architecture && pnpm run check:circular && pnpm run check:i18n && pnpm run check:type && pnpm run lint` all exit 0
- [ ] `rtk bypass pnpm test:unit -- packages/effects/common-ui/src/components/data-table apps/browsers apps/tasks` passes
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

- Any test in `apps/browsers` depends on `useBrowsersStore` default `selectedProfiles` without passing `targets` and cannot be trivially updated in `browsers.test.ts`.
- Any external package outside `common-ui`, `browsers`, and `tasks` still imports `DataTableFacetedFilter`.
- `check:i18n` or `check:architecture` fails after adding `data-table` exports.

## Maintenance notes

- New CRUD table screens should compose `<DataTableToolbar>` + `<DataTableBulkBar>` from `@operon/common-ui` instead of copying search listeners or bottom selection bars.
- Any table-specific extra toggle (like `Pinned` on `tasks`) belongs in `<template #filters-extra>`, keeping `<DataTableToolbar>` free of domain props.
