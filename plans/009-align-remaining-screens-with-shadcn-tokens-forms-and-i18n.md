# Plan 009: Align Remaining Screens with `shadcn-vue` Forms, Semantic Tokens & i18n Parity

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 4cd6415..HEAD -- apps/system/ apps/tasks/ apps/browsers/ apps/chat/ apps/workspaces/ apps/actions/ apps/shell/ packages/@core/ui-kit/` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/007-fix-shared-spinner-lifecycle-hooks-and-timers.md`, `plans/008-add-destructive-confirmations-and-consolidate-screen-ui.md`
- **Category**: tech-debt
- **Planned at**: commit `4cd6415`, 2026-12-03

## Why this matters

Even after Plans 001–005 and 008, many screens still violate `shadcn-vue` rules and bypass i18n:

1. `apps/system/src/views/index.vue` is 100% hardcoded English while 161 keys sit unused in `apps/system/src/locales/langs/{en-US,vi-VN}/system.json`. `task-inspector-schema.ts`, `ChatToolRichView.vue`, `browsers` schemas/dialogs/SSE logs, `workspaces/views/index.vue:134` (wrong key `workspaces.default_plan_desc`), and `analytics.ts` / `use-date-format.ts` (`'vi-VN'` hardcoded) also ship untranslated or misleading UI text alongside ~98 unused locale keys across `workspaces`/`browsers`/`tasks`.
2. Raw Tailwind palette classes (`emerald-*`, `amber-*`, `rose-*`, `red-300`, `sky-*`, `dark:text-*`, `dark:border-neutral-*`) persist across `RunStatusIcon.vue`, `RunStepList.vue`, `browsers`, `tasks`, `workspaces`, `shell`, `drawer.vue`, and `sheet.ts`.
3. Several panels/forms still use custom styled banners instead of `<Alert>` / `<Empty>`, dump body markup inside padded `<Card>` without `<CardHeader>`/`<CardContent>`, omit `<FieldGroup>` / `<Field>` / `<FieldError>` + `data-invalid`/`aria-invalid`, omit `<SelectGroup>` / `<ModelSelectorTrigger>`, loop `<Button>` instead of `<ToggleGroup>`, or add explicit `size-3.5 mr-1.5` classes on button icons instead of `data-icon="inline-start"`.
4. `apps/shell/src/api/core/analytics.ts` and `analytics/index.vue` report `gateway.status: 'ready'` / `system.status: 'healthy'` unconditionally even when local-only or rejected.

## Current state

- **Hardcoded i18n & locale drift**:
  - `apps/system/src/views/index.vue:36-61,86-199` — all headings, card titles, `TAB_CONFIG`, and labels are hardcoded English (`apps/system/src/locales/langs/{en-US,vi-VN}/system.json` has 161 unused keys — inspect `system.json` first and reuse/prune cleanly).
  - `apps/tasks/src/tasks/components/task-inspector-schema.ts:46-240` — all action labels, titles, descriptions, validation errors, and option labels are hardcoded English (instead of `$t(...)` + `getStatusText`/`getPriorityText`/`getLabelText`).
  - `apps/browsers/src/components/browsers/{browser-detail-schema.ts,browser-form-sheet.vue,columns.ts,cookies-dialog.vue}` & `apps/browsers/src/stores/browsers.ts:616-676` — hardcoded English field labels, select options, aria-labels, and SSE feed messages.
  - `apps/chat/src/components/ChatToolRichView.vue:141-308`, `apps/chat/src/composables/use-operon-chat.ts:46,197,206`, `apps/chat/src/ai/local-ops-adapter.ts:130-231,257-385`.
  - `apps/workspaces/src/views/index.vue:134` — renders `$t('workspaces.default_plan_desc')` (`"Limits for your current plan"`) instead of a workspace overview subtitle.
  - `apps/shell/src/api/core/analytics.ts:84,100-114`, `apps/shell/src/composables/use-date-format.ts:16,27`, `apps/shell/src/views/dashboard/analytics/index.vue:464-494`.
- **Raw palette classes**:
  - `apps/actions/src/components/RunStatusIcon.vue:27,31` (`text-amber-500`, `text-emerald-600 dark:text-emerald-400`), `RunStepList.vue:90` (`text-red-300`).
  - `apps/browsers/src/views/browsers.vue:480,483`, `browser-delete-dialog.vue:65`, `browser-detail-schema.ts:155`, `columns.ts:177,216`, `sse-mission-panel.vue:52,54,65,88,144`.
  - `apps/tasks/src/tasks/components/{columns.ts:134,153,tasks-table-row-actions.vue:89,tasks-table-bulk-bar.vue:83,95,107}`, `apps/tasks/src/tasks/data/data.ts:78-204`.
  - `apps/workspaces/src/views/{index.vue:181,348,detail.vue:106}`.
  - `apps/shell/src/components/common/{background-tasks-sheet.vue,gateway-connection-dialog.vue,gateway-status-pill.vue,proxy-bulk-check-dialog.vue,workspace-selector.vue}`.
  - `packages/@core/ui-kit/popup-ui/src/drawer/drawer.vue:225,311` (`dark:border-neutral-800`), `packages/@core/ui-kit/shadcn-ui/src/ui/sheet/sheet.ts:6,14-18` (`dark:border-neutral-700`), `packages/effects/common-ui/src/ui/authentication/third-party-login.vue:20,24` (`dark:border-gray-600`).
- **`shadcn-vue` composition / form / icon gaps**:
  - Custom `<div|Card>` banners/empty states instead of `<Alert>` / `<Empty>`: `apps/actions/src/views/runs.vue:311-316`, `apps/browsers/src/views/browsers.vue:478-496`, `apps/browsers/src/components/drivers/drivers-panel.vue:206-217`, `apps/browsers/src/components/browsers/sse-mission-panel.vue:73-78,193-198`, `apps/workspaces/src/views/index.vue:277-289`, `apps/shell/src/components/common/{proxy-bulk-check-dialog.vue:163-171,workspace-create-dialog.vue:153-159}`, `apps/shell/src/views/_core/authentication/callback.vue:227-240`.
  - Manual active button group instead of `<ToggleGroup>` in `sse-mission-panel.vue:174-191`.
  - Missing `<ModelSelectorTrigger as-child>` wrapper in `apps/chat/src/components/ChatComposer.vue:232-242`; raw `<button>` in `RunStepList.vue:279-285` instead of `<Button variant="link" size="xs">`.
  - Missing `<SelectGroup>` in `apps/shell/src/adapter/component/index.ts:374-386` and `apps/shell/src/components/common/proxy-bulk-check-dialog.vue:183-199`.
  - Forms without `<FieldGroup>` / `<Field>` / `<FieldLabel>` / `<FieldError>` (`data-invalid` + `aria-invalid`): `apps/browsers/src/components/{proxies/proxies-panel.vue:150-213,browsers/cookies-dialog.vue:114-159,browsers/browser-form-sheet.vue}`, `apps/workspaces/src/components/{workspace-delete-dialog.vue:84-103,workspace-form-dialog.vue:220-226}`, `apps/shell/src/views/_core/profile/{index.vue:252-310,components/profile-security-tab.vue:65-98}`, `apps/shell/src/components/common/workspace-create-dialog.vue:105-151`, `packages/@core/ui-kit/form-ui/src/form-render/form-field.vue`.
  - Explicit `size-*`/`mr-*` on icons inside `<Button>` (~38 sites across `tasks`, `browsers`, `workspaces`, `shell`) instead of `data-icon="inline-start"`/`inline-end`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Typecheck | `pnpm run check:type` | exit 0, 42 packages pass |
| i18n parity | `pnpm run check:i18n` | exit 0, 0 missing/leaked/hardcoded Vietnamese keys |
| Lint | `pnpm run lint` | exit 0, 0 errors |
| Unit tests | `rtk bypass pnpm run test:unit` | all suites pass |

## Scope

**In scope**:

- `apps/system/src/views/index.vue`, `apps/system/src/views/__tests__/routing.test.ts`, `apps/system/src/locales/langs/{en-US,vi-VN}/system.json`
- `apps/tasks/src/tasks/{components/task-inspector-schema.ts,data/data.ts,components/columns.ts,components/tasks-table-row-actions.vue,components/tasks-table-bulk-bar.vue,components/__tests__/task-inspector-sheet.test.ts}`, `apps/tasks/src/views/index.vue`, `apps/tasks/src/locales/langs/{en-US,vi-VN}/tasks.json`
- `apps/browsers/src/views/browsers.vue`, `apps/browsers/src/stores/browsers.ts`, `apps/browsers/src/components/{browsers/*,drivers/drivers-panel.vue,proxies/proxies-panel.vue}`, `apps/browsers/src/locales/langs/{en-US,vi-VN}/browsers.json`
- `apps/actions/src/components/{RunStatusIcon.vue,RunStepList.vue}`, `apps/actions/src/views/runs.vue`
- `apps/chat/src/{components/ChatToolRichView.vue,components/ChatComposer.vue,composables/use-operon-chat.ts,ai/local-ops-adapter.ts}`, `apps/chat/src/locales/langs/{en-US,vi-VN}/chat.json`
- `apps/workspaces/src/{views/index.vue,views/detail.vue,components/workspace-form-dialog.vue,components/workspace-delete-dialog.vue}`, `apps/workspaces/src/locales/langs/{en-US,vi-VN}/workspaces.json`
- `apps/shell/src/{adapter/component/index.ts,api/core/analytics.ts,composables/use-date-format.ts,components/common/*,views/_core/profile/*,views/_core/welcome/index.vue,views/_core/authentication/callback.vue,views/dashboard/analytics/index.vue}` (excluding `auth.ts` / `desktop-bridge` handled in Plan 006)
- `packages/@core/ui-kit/popup-ui/src/drawer/drawer.vue`, `packages/@core/ui-kit/shadcn-ui/src/ui/sheet/sheet.ts`, `packages/effects/common-ui/src/ui/authentication/third-party-login.vue`, `packages/@core/ui-kit/form-ui/src/form-render/form-field.vue`

**Out of scope**:

- `MetricCard.vue` `tone` palette classes unless changing `MetricCard` API cleanly without breaking tests
- Authentication / router guard / Tauri files (Plan 006)
- Deleting unused `@operon-core/shadcn-ui` UI directories (Plan 010)

## Git workflow

- Work on `main`; commit locally with `git commit --no-verify` using `refactor(ui,i18n): ...` after all checks pass. Do NOT push unless explicitly instructed.

## Steps

### Step 1: Replace raw palette classes with semantic tokens across micro-apps, shell, and UI kits

Sweep and replace non-`MetricCard` raw `emerald-*`, `amber-*`, `rose-*`, `red-300`, `sky-*`, `dark:text-*`, and `dark:border-neutral-*`/`gray-*` status/border classes with semantic tokens (`text-success`, `bg-success/10`, `border-success/30`, `text-warning`, `bg-warning/10`, `border-warning/30`, `text-destructive`, `border-destructive/30`, `text-primary`, `border-border`, `text-muted-foreground`) in `actions`, `browsers`, `tasks`, `workspaces`, `shell`, `popup-ui/drawer.vue`, `shadcn-ui/sheet.ts`, and `common-ui/third-party-login.vue`. Also check `MetricCard` (`packages/effects/common-ui/src/components/metric-card/MetricCard.vue:37-42`) — map `tone` colors to semantic `--success` / `--warning` / `--destructive` / `--primary` tokens if supported in `theme.css`. **Verify**: `rg` or `Select-String` across `apps/` and `packages/effects/` finds no raw `text-(emerald|amber|rose|red|sky)-[0-9]{3}` or `dark:border-(neutral|gray)-` classes (except deliberate `<Terminal>` dark shell `text-zinc-200` if documented) AND `pnpm run check:type` exits 0.

### Step 2: Standardize `<Alert>`, `<Empty>`, `<Card>` composition, `<ToggleGroup>`, `<SelectGroup>`, `<FieldGroup>` + `FieldError`, and `data-icon`

1. Swap custom status/error/empty blocks in `runs.vue:311`, `browsers.vue:478`, `drivers-panel.vue:206`, `sse-mission-panel.vue:73,193`, `workspaces/views/index.vue:277`, `proxy-bulk-check-dialog.vue:163`, `workspace-create-dialog.vue:153`, `callback.vue:227` to `<Alert>` or `<Empty>`.
2. Convert `sse-mission-panel.vue:174-191` filter tabs to `<ToggleGroup type="single">` + `<ToggleGroupItem>`.
3. Wrap `ModelSelector` trigger `<Button>` in `<ModelSelectorTrigger as-child>` (`ChatComposer.vue:232-242`); convert `<button>` in `RunStepList.vue:279` to `<Button variant="link" size="xs">`; wrap `<SelectItem>` lists in `<SelectGroup>` (`apps/shell/src/adapter/component/index.ts:374`, `proxy-bulk-check-dialog.vue:183,194`).
4. Upgrade forms in `proxies-panel.vue`, `cookies-dialog.vue`, `workspace-delete-dialog.vue`, `workspace-form-dialog.vue`, `browser-form-sheet.vue`, `profile/index.vue`, `profile-security-tab.vue`, `workspace-create-dialog.vue` to use `<FieldGroup>` / `<Field>` (`:data-invalid="Boolean(err)"`) / `<FieldLabel>` / `<FieldError>` (`:aria-invalid="Boolean(err)"`); fix `form-field.vue` `<Button type="button">` and single-child wrapper inside `<FormControl>`.
5. Replace explicit `size-3.5 mr-*` classes on `<Button>` child icons across listed files with `data-icon="inline-start"` / `"inline-end"`. **Verify**: `pnpm run check:type && pnpm run lint` → exit 0.

### Step 3: Wire remaining hardcoded UI strings to i18n, fix analytics accuracy & prune dead keys

1. Inspect `apps/system/src/locales/langs/{en-US,vi-VN}/system.json` (161 keys): wire `apps/system/src/views/index.vue` to `$t('system.*')`, add any missing keys in both `en-US` & `vi-VN`, update `apps/system/src/views/__tests__/routing.test.ts` assertions, and prune genuinely unreferenced keys from `system.json`.
2. Localize `apps/tasks/src/tasks/components/task-inspector-schema.ts` + update `task-inspector-sheet.test.ts`; localize `apps/browsers` schemas/dialogs/columns/SSE logs, `apps/chat` `ChatToolRichView.vue` / `use-operon-chat.ts` / `local-ops-adapter.ts` unaccented strings; fix `workspaces/views/index.vue:134` subtitle key (`workspaces.page_desc` or accurate summary).
3. Use active i18n locale in `apps/shell/src/composables/use-date-format.ts` and `api/core/analytics.ts`, and compute real degraded/local-only `system.status` and `gateway.status` from `Promise.allSettled` results + `getGatewayStatus()` in `analytics.ts` / `analytics/index.vue`.
4. Audit unused keys in `workspaces.json`, `browsers.json`, `tasks.json` (remember keep keys used by dynamic builders!) and prune confirmed dead entries from both `en-US` and `vi-VN`. **Verify**: `pnpm run check:i18n && pnpm run check:type && pnpm run lint && rtk bypass pnpm run test:unit` → exit 0, 100% i18n parity, all tests pass.

## Test plan

- Update `apps/system/src/views/__tests__/routing.test.ts` and `apps/tasks/src/tasks/components/__tests__/task-inspector-sheet.test.ts` expectations for `$t(...)` keys.
- Add unit tests for `analytics.ts` reporting `'degraded'` / `'local-only'` when gateway is local-only or API calls reject, and for `TaskInspectorSheet` `data-invalid` / `FieldError` rendering on empty title.

## Done criteria

- [ ] Zero non-`Terminal` raw `emerald-*`/`amber-*`/`rose-*`/`red-300`/`sky-*` classes in `apps/` and `packages/effects/`
- [ ] Zero hardcoded `'vi-VN'` or `system/views/index.vue` untranslated copy
- [ ] `pnpm run check:i18n` reports 100% `en-US <-> vi-VN` parity and 0 missing/leaked keys
- [ ] `pnpm run check:type && pnpm run lint && rtk bypass pnpm run test:unit` exit 0
- [ ] `plans/README.md` status row for `009` updated to `DONE`

## STOP conditions

- Dynamic i18n key construction (`$t(\`prefix.\${val}\`)`) would cause `check:i18n` to miss keys that appear "unused" — always grep for prefix patterns before deleting any locale key!
- Modifying `shadcn-ui/src/ui/sheet/sheet.ts` breaks visual snapshots or shell drawer styling unexpectedly.

## Maintenance notes

- New views/schemas must never hardcode English text or `'vi-VN'`; every user-visible string belongs in `locales/langs/{en-US,vi-VN}/*.json`.
- Status indicators across cards, tables, and timelines must use semantic CSS tokens (`success`, `warning`, `destructive`, `primary`, `muted-foreground`).
