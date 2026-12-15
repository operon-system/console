# Plan 011: Move Table Utility Actions (`Refresh`, `Import CSV`, `Export CSV`) into `DataTableToolbar` Top-Right

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md` — unless a reviewer dispatched you and told you they maintain the index.
>
> **Drift check (run first)**: `git diff --stat 4cd6415..HEAD -- packages/effects/common-ui/src/components/data-table/ apps/tasks/src/ apps/browsers/src/` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none (Plans 001–010 are DONE)
- **Category**: tech-debt
- **Planned at**: commit `4cd6415`, 2026-12-03

## Why this matters

Every table view currently duplicates `Refresh`, `Import CSV`, and `Export CSV` buttons in its page or panel header (`apps/tasks/src/views/index.vue`, `apps/browsers/src/components/browsers/command-center-hud.vue`, `apps/browsers/src/components/drivers/drivers-panel.vue`), while `DataTableToolbar` already renders `DataTableDensityToggle` and `DataTableViewOptions` (`Columns`) in the table's top-right row. Placing table utility actions in the page header mixes page-level creation CTAs with table-level actions, forces every new table screen to re-implement button styling and loading spinners, and raises maintenance cost. Moving `Refresh`, `Import CSV`, and `Export CSV` (plus an `#actions-extra` slot) into `DataTableToolbar`'s top-right region keeps page headers clean and gives every `DataTable` one consistent toolbar contract.

## Current state

- `packages/effects/common-ui/src/components/data-table/data-table-toolbar.vue:124-132` — top-right slot only renders density toggle and columns menu:
  ```html
  <div class="flex shrink-0 items-center gap-2">
    <DataTableDensityToggle
      :model-value="density"
      @update:model-value="
        (val: DataTableDensity) => emit('update:density', val)
      "
    />
    <DataTableViewOptions :table="table" />
  </div>
  ```
- `packages/effects/common-ui/src/components/data-table/data-table-view-options.vue:73-82` — uses manual icon sizing class `class="size-3.5 opacity-70"` instead of `shadcn-vue` `data-icon="inline-start"`.
- `apps/tasks/src/views/index.vue:291-322` — puts `Refresh` (`handleReset`) and `Export CSV` (`handleExportCsv(store.tasks)`) in the page header right next to `New Task`, while `tasks-table-toolbar.vue:107-139` renders `<DataTableToolbar>` right below.
- `apps/browsers/src/components/browsers/command-center-hud.vue:91-126` — puts `Refresh` and `Import CSV` in the page header right next to `Stop All`, `New Profile`, and `Telemetry Rail`, while `browsers-table-toolbar.vue:106-114` renders `<DataTableToolbar>`.
- `apps/browsers/src/components/drivers/drivers-panel.vue:190-202` — puts `Refresh` (`refreshAll`) in the panel header, while `drivers-table-toolbar.vue:93-102` renders `<DataTableToolbar>`.
- **Conventions (`shadcn-vue` + `ponytail`)**:
  - Use `@operon-core/shadcn-ui` `Button` (`variant="outline" size="sm"`) and `Spinner` (when `refreshing` is true) with `data-icon="inline-start"` on icons — never add `size-3.5` / `w-* h-*` sizing classes to icons inside `<Button>`.
  - Use `flex flex-wrap items-center gap-2` (never `space-x-*`).
  - Keep `en-US` and `vi-VN` locale keys at 100% parity (`pnpm check:i18n`).

## Commands you will need

| Purpose     | Command           | Expected on success     |
| ----------- | ----------------- | ----------------------- |
| Typecheck   | `pnpm check:type` | exit 0 (all packages)   |
| i18n parity | `pnpm check:i18n` | exit 0 (0 missing keys) |
| Unit tests  | `pnpm test:unit`  | all pass                |
| Lint        | `pnpm lint`       | exit 0                  |

## Scope

**In scope** (the only files you should modify):

- `packages/effects/common-ui/src/components/data-table/data-table-toolbar.vue`
- `packages/effects/common-ui/src/components/data-table/data-table-view-options.vue`
- `packages/locales/src/langs/en-US/common.json`
- `packages/locales/src/langs/vi-VN/common.json`
- `apps/tasks/src/tasks/components/tasks-table-toolbar.vue`
- `apps/tasks/src/views/index.vue`
- `apps/browsers/src/components/browsers/browsers-table-toolbar.vue`
- `apps/browsers/src/components/browsers/command-center-hud.vue`
- `apps/browsers/src/views/browsers.vue`
- `apps/browsers/src/components/drivers/drivers-table-toolbar.vue`
- `apps/browsers/src/components/drivers/drivers-panel.vue`
- `packages/effects/common-ui/src/components/data-table/__tests__/data-table-toolbar.test.ts` (create)
- `apps/browsers/src/views/__tests__/browsers.test.ts` and `apps/browsers/src/views/__tests__/drivers.test.ts` (update if selectors/props changed)

**Out of scope** (do NOT touch):

- `apps/browsers/src/components/proxies/proxies-panel.vue` and `apps/browsers/src/components/browsers/trash-panel.vue` — neither uses `DataTable` yet (`<Table>` only).
- `apps/actions/src/views/runs.vue` — does not use `DataTable`.
- `DataTable` pagination, density persistence, or row selection logic in `data-table.vue`.

## Git workflow

- Branch: `advisor/011-unify-datatable-top-right-actions`
- Commit message style: `refactor(common-ui,tables): centralize refresh and csv actions in DataTableToolbar`
- Do NOT push.

## Steps

### Step 1: Add common table i18n keys and support top-right utility actions in `DataTableToolbar`

1. In `packages/locales/src/langs/en-US/common.json` and `vi-VN/common.json` under `common.table`:
   - Add `"importCsv": "Import CSV"` (`vi-VN`: `"Nhập CSV"`) and `"exportCsv": "Export CSV"` (`vi-VN`: `"Xuất CSV"`).
2. In `packages/effects/common-ui/src/components/data-table/data-table-view-options.vue:80`:
   - Replace `<Settings2 class="size-3.5 opacity-70" />` on the trigger `<Button>` with `<Settings2 data-icon="inline-start" />` (and remove `h-8 gap-1.5 font-normal` override if redundant, keeping `data-testid="data-table-columns-trigger"`).
3. In `packages/effects/common-ui/src/components/data-table/data-table-toolbar.vue`:
   - Add optional props to `defineProps`:
     - `actionsDisabled?: boolean` (default `false`)
     - `exportLabel?: string`
     - `importLabel?: string`
     - `onExportCsv?: () => void`
     - `onImportCsv?: () => void`
     - `onRefresh?: () => void`
     - `refreshing?: boolean` (default `false`)
   - In the top-right `<div class="flex shrink-0 flex-wrap items-center gap-2">` (lines 124–132), render in order:
     1. `<slot name="actions-extra"></slot>`
     2. Refresh `<Button v-if="onRefresh" variant="outline" size="sm" data-testid="data-table-refresh" :disabled="actionsDisabled || refreshing" @click="onRefresh">` with `<Spinner v-if="refreshing" data-icon="inline-start" />`, `<RefreshCw v-else data-icon="inline-start" />`, and `<span class="hidden sm:inline">{{ $t('common.refresh') }}</span>`.
     3. Import CSV `<Button v-if="onImportCsv" variant="outline" size="sm" data-testid="data-table-import-csv" :disabled="actionsDisabled" @click="onImportCsv">` with `<Upload data-icon="inline-start" />` and `<span class="hidden sm:inline">{{ importLabel || $t('common.table.importCsv') }}</span>`.
     4. Export CSV `<Button v-if="onExportCsv" variant="outline" size="sm" data-testid="data-table-export-csv" :disabled="actionsDisabled" @click="onExportCsv">` with `<Download data-icon="inline-start" />` and `<span class="hidden sm:inline">{{ exportLabel || $t('common.table.exportCsv') }}</span>`.
     5. `<DataTableDensityToggle ... />`
     6. `<DataTableViewOptions :table="table" />`

**Verify**: `pnpm check:type && pnpm check:i18n` → exit 0.

### Step 2: Migrate `Tasks` (`tasks-table-toolbar.vue` & `apps/tasks/src/views/index.vue`)

1. In `apps/tasks/src/tasks/components/tasks-table-toolbar.vue`:
   - Accept optional `onExportCsv?: () => void`, `onRefresh?: () => void`, `refreshing?: boolean` props and forward them to `<DataTableToolbar>`.
2. In `apps/tasks/src/views/index.vue`:
   - Remove the `Refresh` and `Export CSV` `<Button>` elements from the page header right (`lines 292-313`), leaving only `+ New Task`.
   - Remove unused `RefreshCw` / `Download` imports if no longer referenced in `index.vue`.
   - Pass `:refreshing="store.loading"`, `:on-refresh="handleReset"`, `:on-export-csv="() => handleExportCsv(store.tasks)"` to `<TasksTableToolbar>`.

**Verify**: `pnpm --filter @operon/tasks typecheck` → exit 0.

### Step 3: Migrate `Browsers` (`browsers-table-toolbar.vue`, `command-center-hud.vue`, `browsers.vue`)

1. In `apps/browsers/src/components/browsers/browsers-table-toolbar.vue`:
   - Accept optional `actionsDisabled?: boolean`, `onImportCsv?: () => void`, `onRefresh?: () => void`, `refreshing?: boolean` props and forward them to `<DataTableToolbar>`.
2. In `apps/browsers/src/components/browsers/command-center-hud.vue`:
   - Remove the `Refresh` (`lines 91-103`) and `Import CSV` (`lines 105-116`) buttons, plus their `refresh` / `importCsv` emits, unused `RefreshCw` / `FileSpreadsheet` imports, and unused `loading` prop if nothing else uses it.
   - Keep `Stop All`, `+ New Profile`, and `Telemetry Rail`.
3. In `apps/browsers/src/views/browsers.vue`:
   - Remove `@refresh` and `@import-csv` (and `:loading` if removed) from `<CommandCenterHud>`.
   - Pass `:actions-disabled="!gateway.isHealthy.value"`, `:refreshing="store.loading"`, `:on-refresh="handleRefresh"`, `:on-import-csv="() => (importCsvOpen = true)"` to `<BrowsersTableToolbar>`.

**Verify**: `pnpm --filter @operon/browsers typecheck` → exit 0.

### Step 4: Migrate `Drivers` (`drivers-table-toolbar.vue`, `drivers-panel.vue`)

1. In `apps/browsers/src/components/drivers/drivers-table-toolbar.vue`:
   - Accept optional `actionsDisabled?: boolean`, `onRefresh?: () => void`, `refreshing?: boolean` props and forward them to `<DataTableToolbar>`.
2. In `apps/browsers/src/components/drivers/drivers-panel.vue`:
   - Remove the standalone `Refresh` `<Button>` from the panel header (`lines 190-202`) and unused `RefreshCw` import.
   - Pass `:actions-disabled="!gateway.isHealthy.value"`, `:refreshing="driversStore.driversLoading"`, `:on-refresh="refreshAll"` to `<DriversTableToolbar>`.

**Verify**: `pnpm check:type && pnpm check:i18n` → exit 0.

### Step 5: Add `DataTableToolbar` unit tests and run full verification

1. Create `packages/effects/common-ui/src/components/data-table/__tests__/data-table-toolbar.test.ts` testing:
   - Refresh, Import CSV, and Export CSV buttons only render when their callbacks are passed.
   - Clicking each button invokes its callback; `refreshing: true` disables Refresh and renders `<Spinner>`.
   - `actionsDisabled: true` disables Refresh, Import CSV, and Export CSV.
   - `#actions-extra` slot renders alongside `DataTableViewOptions`.
2. Update `apps/browsers/src/views/__tests__/browsers.test.ts` or `drivers.test.ts` if any test queries the moved Refresh/Import button.
3. Run `pnpm check:type && pnpm check:i18n && pnpm test:unit && pnpm lint`.

**Verify**: All commands exit 0 with 0 errors.

## Test plan

- `packages/effects/common-ui/src/components/data-table/__tests__/data-table-toolbar.test.ts`: renders/omits conditional buttons, firing callbacks, `refreshing` spinner state, `actionsDisabled`, and `#actions-extra`.
- Existing `apps/browsers/src/views/__tests__/browsers.test.ts`, `drivers.test.ts`, `apps/tasks/src/views/__tests__/tasks-delete-confirm.test.ts` pass.
- Verification: `pnpm check:type && pnpm check:i18n && pnpm test:unit && pnpm lint` → exit 0.

## Done criteria

- [ ] `DataTableToolbar` renders `Refresh`, `Import CSV`, `Export CSV`, `#actions-extra`, density toggle, and `DataTableViewOptions` (`Columns`) in its top-right group.
- [ ] `Tasks`, `Browsers`, and `Drivers` page/panel headers no longer contain `Refresh`, `Import CSV`, or `Export CSV` buttons.
- [ ] `pnpm check:type` exits 0.
- [ ] `pnpm check:i18n` exits 0.
- [ ] `pnpm test:unit` exits 0 (all tests pass including `data-table-toolbar.test.ts`).
- [ ] `pnpm lint` exits 0.
- [ ] `plans/README.md` status row updated to `DONE`.

## STOP conditions

Stop and report back (do not improvise) if:

- Any excerpt in "Current state" does not match the live file (note: `browsers.vue`, `tasks/views/index.vue`, or `runs.vue` may have uncommitted edits in the working tree; check `git diff` if running in the main tree).
- `Spinner` is not exported from `@operon-core/shadcn-ui` (verify export in `packages/@core/ui-kit/shadcn-ui/src/index.ts` first).
- `pnpm check:type` or `pnpm test:unit` fails twice after a reasonable fix attempt.

## Maintenance notes

- Future `DataTable` screens must pass `:on-refresh` / `:on-import-csv` / `:on-export-csv` to `DataTableToolbar` rather than adding table utility buttons to the page header.
- Keep page headers reserved for page title, primary creation CTA (`New Task`, `New Profile`), and view-level toggles (`Telemetry Rail`).
