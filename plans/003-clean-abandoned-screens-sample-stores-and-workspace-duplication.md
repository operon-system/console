# Plan 003: Fix Standalone Workspace Store, Deduplicate Workspace Detail Modals, and Clean Up Sample/Abandoned Screens

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git -C . diff --stat 2299bea..HEAD -- apps/workspaces apps/system apps/tasks/src/stores/sample.ts apps/tasks/src/views/index.vue apps/shell/src/views/_core/fallback apps/shell/src/views/_core/authentication/register.vue apps/shell/src/router/routes/core.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/001-restore-typecheck-and-button-adapter.md`
- **Category**: bug
- **Planned at**: commit `2299bea`, 2026-12-03

## Why this matters

Several screens in `./console` currently ship sample data, dead directories, or broken standalone mutations:
1. `@operon/workspaces` standalone mode mutates an unread `standaloneFallback` array while always reading `kernel.workspace.items`, breaking create/update/delete, and `workspaces/src/views/detail.vue` duplicates edit/delete dialogs inline with missing `plan`/`status`/`toSlug()` validation.
2. Abandoned `apps/tenants/` still sits under `pnpm-workspace.yaml`'s `apps/*` glob with stale `node_modules` and empty `src/` folders.
3. `apps/tasks/src/stores/sample.ts` preloads 100 faker rows in production and silently mutates them on `catch(() => {})` when the daemon is offline instead of displaying an offline error state.
4. `apps/system/src/views/index.vue` renders hardcoded sample cards (`"Development preview... samples"`), dead `useSystemSampleStore`, and `'Invite user modal placeholder'`, while `apps/shell` retains unrouted `fallback/*` files and a silent no-op `/auth/register` view.

## Current state

- **Workspaces store shadowing (`apps/workspaces/src/stores/workspaces.ts:23-27,51-101`)**:
  ```ts
  const workspaces = computed<WorkspaceRecord[]>(() =>
    kernel.workspace.items.length > 0
      ? kernel.workspace.items
      : standaloneFallback.value,
  );
  ```
  `packages/kernel/src/mock.ts:76-100` pre-populates `workspace.items` with 1 item (`local-default`) without defining `createWorkspace`/`updateWorkspace`/`deleteWorkspace`. Thus `createWorkspace`/`updateWorkspace`/`deleteWorkspace` in `workspaces.ts` mutate `standaloneFallback.value` (empty!), while `workspaces` keeps reading `kernel.workspace.items`.
- **Workspace detail modal duplication (`apps/workspaces/src/views/detail.vue:56-128,246-310`)**:
  Inline `<Dialog v-model:open="editOpen">` and `<AlertDialog v-model:open="deleteOpen">` duplicate `workspace-form-dialog.vue` and `workspace-delete-dialog.vue` (used at `apps/workspaces/src/views/index.vue:378-380`), while dropping `plan`, `status`, `toSlug()`, and 2-char validation. Also `workspace-form-dialog.vue:201` hardcodes `Archived` instead of `$t('workspaces.status_archived')`.
- **Abandoned `apps/tenants/`**: exists on disk (`apps/tenants/{.turbo,node_modules,src/{locales,stores,views}}`) with no `package.json`, matching `pnpm-workspace.yaml:11` (`apps/*`).
- **`apps/tasks/src/stores/sample.ts` (line 83) + `apps/tasks/src/views/index.vue` (lines 100–102, 200–205)**:
  `const tasks = ref<Task[]>(hydrateSeedTasks());` loads 100 rows from `tasks.json`. `views/index.vue` calls `syncFromDaemon().catch(() => {})` on mount and in `handleReset` (emitting `$t('tasks.toast_reset_synced')` even if it failed).
- **`apps/system`**: `views/index.vue:68-71` states `"Development preview: users, roles, plugins and audit data below are samples."` with hardcoded placeholder buttons/cards; `stores/sample.ts:9-29` (`useSystemSampleStore`) has 0 importers.
- **`apps/shell` dead fallback/register screens**:
  - `views/_core/authentication/register.vue:75,88-90` has `href: ''` and `handleSubmit(value) { void value; }`, while `login.vue:132` passes `:show-register="false"`.
  - `views/_core/fallback/coming-soon.vue`, `internal-error.vue`, and `offline.vue` are never referenced in routes/views, and `forbidden.vue:4`, `not-found.vue:4`, `internal-error.vue:4`, `offline.vue:4` carry `Fallback*Demo` names.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `pnpm run check:type` | exit 0 |
| I18n integrity | `pnpm run check:i18n` | exit 0, 100% key parity |
| Architecture & circular | `pnpm run check:architecture && pnpm run check:circular` | exit 0 |
| Lint | `pnpm run lint` | exit 0 |
| Unit tests | `rtk bypass pnpm test:unit -- apps/workspaces apps/tasks apps/system apps/shell/src/router` | all pass |

## Scope

**In scope** (the only files you may create/modify/delete):
- `apps/workspaces/src/stores/workspaces.ts`
- `apps/workspaces/src/stores/__tests__/workspaces.test.ts` (create)
- `apps/workspaces/src/views/detail.vue`
- `apps/workspaces/src/components/workspace-form-dialog.vue` (localize `'Archived'` -> `$t('workspaces.status_archived')`)
- `apps/tenants/` (delete entire abandoned directory)
- `apps/tasks/src/stores/sample.ts` -> rename to `apps/tasks/src/stores/tasks.ts` (update imports in `apps/tasks/src/**` and tests)
- `apps/tasks/src/views/index.vue`
- `apps/tasks/src/stores/__tests__/sample.test.ts` -> rename/update to `tasks.test.ts`
- `apps/tasks/src/tasks/components/__tests__/data-table.test.ts`
- `apps/tasks/src/locales/langs/{en-US,vi-VN}/tasks.json` (add daemon offline/sync error keys if needed; update both locales equally!)
- `apps/system/src/stores/sample.ts` (delete)
- `apps/system/src/views/index.vue`
- `apps/system/src/locales/langs/{en-US,vi-VN}/system.json` (keep keys parity if editing)
- `apps/shell/src/views/_core/authentication/register.vue` (delete) + `apps/shell/src/router/routes/core.ts` (remove `Register` route if unlinked; confirm no router tests expect `Register`)
- `apps/shell/src/views/_core/fallback/{coming-soon,internal-error,offline}.vue` (delete if 0 imports) + `{forbidden,not-found}.vue` (`defineOptions` rename)

**Out of scope** (do NOT touch):
- `apps/workspaces/src/components/workspace-form-dialog.vue` full conversion to `FieldGroup`/`ToggleGroup` (covered in Plan 004).
- `apps/shell/src/views/dashboard/analytics/*` (flag product decision before deleting `/dashboard/analytics`; keep out of this cleanup).
- Adding Supabase IAM RPC backends to `apps/system` (do NOT invent backend endpoints — keep `@operon/system` honestly scoped as a coming-soon IAM placeholder reusing `Fallback` / `Empty`).

## Git workflow

- Branch: `advisor/003-clean-abandoned-screens-and-sample-stores`
- Commit style: `fix(workspaces,tasks,system): fix standalone mutations and remove sample/abandoned screens`
- Commit locally with `git commit --no-verify`. Do NOT push.

## Steps

### Step 1: Fix `useWorkspacesStore` standalone fallback and deduplicate `detail.vue`

1. In `apps/workspaces/src/stores/workspaces.ts`:
   - Track `const isStandaloneMode = computed(() => !kernel.workspace.createWorkspace);` (or check mutator presence).
   - Maintain `standaloneFallback = ref<WorkspaceRecord[]>([...kernel.workspace.items])` (lazily synced/seeded once if empty when entering standalone actions) and return `standaloneFallback.value` from `workspaces` whenever `!kernel.workspace.createWorkspace`.
   - When updating or deleting in standalone mode, mutate `standaloneFallback.value` directly so creates/edits/deletes reflect immediately in UI.
2. In `apps/workspaces/src/views/detail.vue`:
   - Delete `editOpen`, `editName`, `editSlug`, `editError`, `isSaving`, `deleteOpen`, `confirmSlug`, `deleteError`, `isDeleting`, `openEdit`, `handleSave`, `openDelete`, `handleDelete` and both inline `<Dialog>`/`<AlertDialog>` blocks (lines 56–128, 246–310).
   - Mount `<WorkspaceFormDialog v-model:open="editOpen" :target="workspace" />` and `<WorkspaceDeleteDialog v-model:open="deleteOpen" :target="workspace" @deleted="goBack" />` (add `deleted` emit on `workspace-delete-dialog.vue` or watch `workspace` after delete).
3. In `apps/workspaces/src/components/workspace-form-dialog.vue:201`, replace hardcoded `Archived` with `{{ $t('workspaces.status_archived') }}`.
4. Delete `apps/tenants/` directory cleanly.

**Verify**: `pnpm -F @operon/workspaces typecheck && pnpm run check:i18n && rtk bypass pnpm test:unit -- apps/workspaces` -> exit 0.

### Step 2: Rename `apps/tasks/src/stores/sample.ts` -> `tasks.ts` and remove silent sample fallback

1. Move `apps/tasks/src/stores/sample.ts` to `apps/tasks/src/stores/tasks.ts` (updating all imports across `apps/tasks/src/`). Keep `hydrateSeedTasks` exported only for unit tests if needed.
2. Initialize `const tasks = ref<Task[]>([]);` and add `const syncError = ref<null | string>(null);` + `daemonOffline` error handling in `syncFromDaemon()` (rethrow or populate `syncError.value` cleanly while clearing stale errors on resolve).
3. In `apps/tasks/src/views/index.vue`:
   - Make `handleReset` `async`, await `store.syncFromDaemon()`, and notify `'error'` cleanly on catch instead of unconditionally firing `$t('tasks.toast_reset_synced')`.
   - Render an offline / sync-error `<Alert variant="destructive">` (matching `shadcn-vue` `composition.md`) with a retry `<Button>` when daemon sync fails instead of silently displaying 100 fake faker rows.
   - Clean `copyTimer` in `onBeforeUnmount`.
4. Update `apps/tasks/src/stores/__tests__/tasks.test.ts` and `apps/tasks/src/tasks/components/__tests__/data-table.test.ts` so tests seed tasks explicitly via store helpers/fixtures rather than relying on initial boot sample rows.

**Verify**: `pnpm -F @operon/tasks typecheck && pnpm run check:i18n && rtk bypass pnpm test:unit -- apps/tasks` -> all pass.

### Step 3: Clean up `@operon/system` preview bloat and dead `shell` auth/fallback views

1. Delete unused `apps/system/src/stores/sample.ts`.
2. Simplify `apps/system/src/views/index.vue` (Ponytail + `shadcn-vue`): replace the hardcoded fake role/plugin preview cards and `'Invite user modal placeholder'` toast with an honest `<Empty>` / `<Fallback status="coming-soon">` screen showing the active `activeTab` route (`Overview` / `Users` / `Roles` / `Audit Logs` / `Plugins`) without fake metrics or unlocalized placeholder toasts, keeping all 5 named routes (`SystemOverview`, `SystemUsers`, `SystemRoles`, `SystemAuditLogs`, `SystemPlugins`) functional for `routing.test.ts` and `app-manifests.test.ts`.
3. Verify via `git grep -n "FallbackComingSoon\|FallbackInternalError\|FallbackOffline\|coming-soon\|internal-error\|AuthenticationRegister\|auth/register\|Register" -- apps packages` that removing `apps/shell/src/views/_core/authentication/register.vue`, the `Register` route in `apps/shell/src/router/routes/core.ts`, and `apps/shell/src/views/_core/fallback/{coming-soon,internal-error,offline}.vue` breaks no active routes or tests; update `forbidden.vue:4` (`Fallback403`) and `not-found.vue:4` (`Fallback404`).

**Verify**: `pnpm run check:type && pnpm run check:architecture && pnpm run check:circular && pnpm run check:i18n && pnpm run lint && rtk bypass pnpm test:unit -- apps/system apps/shell/src/router` -> all pass.

## Test plan

- Add `apps/workspaces/src/stores/__tests__/workspaces.test.ts` modeled after `apps/shell/src/store/__tests__/workspace.test.ts`:
  - Standalone mode (when `kernel.workspace.createWorkspace` is undefined and `items` has `local-default`): `createWorkspace` adds row visible in `workspaces`, `updateWorkspace` edits `local-default` and newly created rows without throwing `Workspace not found`, `deleteWorkspace` removes rows cleanly.
  - Kernel-backed mode: delegates `createWorkspace`/`updateWorkspace`/`deleteWorkspace` to `kernel.workspace.*`.
- Extend `apps/tasks/src/stores/__tests__/tasks.test.ts`: test `syncFromDaemon()` populating `tasks` on daemon success and setting `syncError` on daemon failure without silently showing fake seed tasks.
- Run: `rtk bypass pnpm test:unit -- apps/workspaces apps/tasks apps/system apps/shell/src/router`.

## Done criteria

- [ ] `apps/tenants` directory does not exist (`Test-Path apps/tenants` returns `False`)
- [ ] `apps/tasks/src/stores/sample.ts` and `apps/system/src/stores/sample.ts` do not exist
- [ ] `apps/workspaces/src/views/detail.vue` renders `<WorkspaceFormDialog>` and `<WorkspaceDeleteDialog>` with zero inline modal duplicates
- [ ] `pnpm run check:type && pnpm run check:architecture && pnpm run check:circular && pnpm run check:i18n && pnpm run lint` exit 0
- [ ] `rtk bypass pnpm test:unit -- apps/workspaces apps/tasks apps/system apps/shell/src/router` passes
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

- Removing `register.vue` / `Register` route breaks an unexpected E2E or shell auth test expecting `/auth/register` to exist (keep route pointing to `Login` or report instead of deleting if tested).
- Deleting `apps/tenants` affects any `pnpm install` lockfile resolution cleanly — if `pnpm` metadata complains, stop and report before editing `pnpm-lock.yaml`.
- `system.json` pruning triggers `check:i18n` failures because tests reference specific keys — if so, keep only referenced keys or update tests carefully.

## Maintenance notes

- Follow-up: when real Supabase IAM endpoints (`users`, `roles`, `audit`, `plugins`) are ready, replace `@operon/system`'s `<Empty>` placeholder view-by-view using keys already structured in `apps/system/src/locales/langs/*/system.json`.
- Follow-up: Plan 004 upgrades `workspace-form-dialog.vue` and `workspaces/views/index.vue` to `shadcn-vue` `FieldGroup`/`Field`/`ToggleGroup`/`InputGroup`/`Empty` primitives.
