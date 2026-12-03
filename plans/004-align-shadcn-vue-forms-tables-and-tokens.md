# Plan 004: Align Screens with `shadcn-vue` Forms, Tables, Groups, Semantic Tokens, and Fix Proxy/Profile Bugs

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git -C . diff --stat 2299bea..HEAD -- apps/browsers/src/components/browsers/browser-form-sheet.vue apps/browsers/src/components/browsers/trash-panel.vue apps/browsers/src/components/proxies/proxies-panel.vue apps/browsers/src/components/browsers/cookies-dialog.vue apps/browsers/src/components/browsers/browsers-table-row-actions.vue apps/workspaces/src/views/index.vue apps/workspaces/src/components/workspace-form-dialog.vue apps/tasks/src/tasks/components/tasks-table-toolbar.vue apps/tasks/src/tasks/components/tasks-table-row-actions.vue apps/shell/src/api/core/user.ts apps/shell/src/views/_core/profile/index.vue apps/shell/src/views/_core/authentication/desktop-bridge.vue apps/shell/src/views/_core/authentication/reset-password.vue`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: `plans/001-restore-typecheck-and-button-adapter.md`, `plans/003-clean-abandoned-screens-sample-stores-and-workspace-duplication.md`
- **Category**: tech-debt
- **Planned at**: commit `2299bea`, 2026-12-03

## Why this matters

Even though `internal/tailwind-config/src/theme.css` (lines 178–230) already exposes semantic `destructive`, `success`, and `warning` palettes, and `@operon-core/shadcn-ui/components.json` targets `new-york-v4`, multiple domain and shell screens still violate `shadcn-vue` composition and form rules while introducing user-facing bugs:
1. `BrowserFormSheet` lets `proxyId` (pool proxy) and `proxy` (custom URI) drift out of sync and submits conflicting values, while using `space-y-*`, raw amber callout `div`s instead of `<Alert>`, raw `div > Label + Input`, and ungrouped `<SelectItem>` lists.
2. `TrashPanel` and `ProxiesPanel` render raw HTML `<table>` elements instead of `<Table>`, and multiple `<SelectContent>` / `<DropdownMenuContent>` blocks omit `<SelectGroup>` / `<DropdownMenuGroup>`.
3. `ProfileView` casts `getCurrentUser()` `as any` to read missing `bio`/`email` fields (rendering blank email and overwriting `username` with `'admin'` on save), `WorkspacesView` uses `div.relative` instead of `<InputGroup>` and `<Button>` loops instead of `<ToggleGroup>`, and `ResetPasswordView` omits loading spinner and upfront token check.

## Current state

- **`BrowserFormSheet` `proxyId`/`proxy` desync & `shadcn-vue` drift** (`apps/browsers/src/components/browsers/browser-form-sheet.vue`):
  - Lines 89–90: independent `proxy` and `proxyId` refs (`'__custom__'`), never synchronized when switching pool selection vs typing URI (lines 568–596); both sent on submit (lines 256–288).
  - Lines 343, 352, 398, 560: `space-y-4` / `space-y-3` instead of `flex flex-col gap-*`.
  - Lines 345–350: custom amber warning `div` (`border-amber-500/40 bg-amber-500/10 text-amber-500`) instead of `<Alert>`.
  - Lines 354–653: raw `div > Label + Input` instead of `<FieldGroup>` + `<Field>` + `<FieldLabel>`.
  - Lines 410–420 and 572–583: `<SelectContent>` without `<SelectGroup>`.
- **Raw `<table>` and missing Groups in `browsers`**:
  - `apps/browsers/src/components/browsers/trash-panel.vue` (line 80): `<table v-else class="w-full text-left text-xs">` instead of `@operon-core/shadcn-ui` `<Table>`.
  - `apps/browsers/src/components/proxies/proxies-panel.vue` (line 216): `<table v-else ...>` + line 247 raw emerald classes + line 178 `<SelectContent>` without `<SelectGroup>`.
  - `apps/browsers/src/components/browsers/cookies-dialog.vue:119` and `browsers-table-row-actions.vue:82`: missing `<SelectGroup>` / `<DropdownMenuGroup>`, and `browsers-table-row-actions.vue:64-66,84-94` puts `mr-2 size-3.5` on icons inside `<DropdownMenuItem>` / `<Button>`.
- **`workspaces` UI & forms** (`apps/workspaces/src/`):
  - `views/index.vue`: lines 207–216 use `div.relative > Search + Input.pl-8` instead of `<InputGroup>`; lines 222–249 omit `<SelectGroup>` in both filters.
  - `components/workspace-form-dialog.vue`: lines 147–190 use raw `div > Label + Input` (`space`/gap without `<Field>`) and a `v-for` `<Button>` row for plans (lines 173–188) instead of `<ToggleGroup>` + `<ToggleGroupItem>`; lines 197–205 omit `<SelectGroup>`.
- **`shell` Profile, Desktop Bridge, Reset Password**:
  - `apps/shell/src/api/core/user.ts:43-52`: `getCurrentUser()` omits `email` and `bio` (`meta.introduction`) from the returned object, causing `apps/shell/src/views/_core/profile/index.vue:87-90` (`(res as any).bio`, `(res as any).email`) to read `undefined` and line 110 to write `username: email.value || 'admin'`. Also line 70 falls back initials to `'TQ'` and line 173 renders `profile.superAdminBadge` unconditionally.
  - `apps/shell/src/views/_core/authentication/desktop-bridge.vue:293-301`: `<SelectContent>` omits `<SelectGroup>`.
  - `apps/shell/src/views/_core/authentication/reset-password.vue:21-27,51-95`: lacks upfront missing-token `<Alert>`, uses raw `div > Label + Input` instead of `<FieldGroup>`+`<Field>`, and submit `<Button>` lacks `<Spinner data-icon="inline-start" />`.
- **Raw palette tokens vs `theme.css` semantic tokens**:
  - `internal/tailwind-config/src/theme.css:178-230` already provides `--color-destructive`, `--color-success`, `--color-warning` (`text-success`, `bg-success/10`, `border-success/40`, `text-warning`, `text-destructive`). Yet `tasks-table-row-actions.vue:176` uses `text-rose-600 focus:text-rose-600 dark:text-rose-400 dark:focus:text-rose-400`, `tasks-table-toolbar.vue:198,207` uses `amber-*`, `browsers-table-bulk-bar.vue:69,79` uses `text-emerald-500` / `text-amber-500`, and `system`/`actions` repeat raw palette + `dark:` overrides.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `pnpm run check:type` | exit 0 |
| Lint + Stylelint | `pnpm run lint` | exit 0 |
| Architecture & i18n | `pnpm run check:architecture && pnpm run check:circular && pnpm run check:i18n` | exit 0 |
| Affected tests | `rtk bypass pnpm test:unit -- apps/browsers apps/tasks apps/workspaces apps/shell` | all pass |

## Scope

**In scope** (the only files you may modify):
- `apps/browsers/src/components/browsers/browser-form-sheet.vue`
- `apps/browsers/src/components/browsers/trash-panel.vue`
- `apps/browsers/src/components/proxies/proxies-panel.vue`
- `apps/browsers/src/components/browsers/cookies-dialog.vue`
- `apps/browsers/src/components/browsers/browsers-table-row-actions.vue`
- `apps/browsers/src/components/browsers/browsers-table-bulk-bar.vue`
- `apps/browsers/src/components/browsers/__tests__/browser-form-sheet.test.ts` (create)
- `apps/workspaces/src/views/index.vue`
- `apps/workspaces/src/components/workspace-form-dialog.vue`
- `apps/tasks/src/tasks/components/tasks-table-toolbar.vue`
- `apps/tasks/src/tasks/components/tasks-table-row-actions.vue`
- `apps/shell/src/api/core/user.ts`
- `apps/shell/src/views/_core/profile/index.vue`
- `apps/shell/src/views/_core/authentication/desktop-bridge.vue`
- `apps/shell/src/views/_core/authentication/reset-password.vue`

**Out of scope** (do NOT touch):
- `packages/@core/ui-kit/shadcn-ui/` primitives (keep UI library untouched).
- `apps/shell/src/adapter/component/index.ts` `FallbackComponent` migration across `form-ui` (separate large migration; keep auth `Login`/`ForgetPassword` schema API intact here).
- `apps/actions/` views (covered in Plan 005).

## Git workflow

- Branch: `advisor/004-align-shadcn-vue-forms-tables-tokens`
- Commit style: `refactor(ui): align forms, tables, menus, and status tokens with shadcn-vue`
- Commit locally with `git commit --no-verify`. Do NOT push.

## Steps

### Step 1: Fix `BrowserFormSheet` `proxyId`/`proxy` sync bug and `shadcn-vue` composition

1. In `apps/browsers/src/components/browsers/browser-form-sheet.vue`:
   - When `proxyId` changes to a pool ID (`!== '__custom__'`), clear `proxy` (or disable custom `Input` with a note/placeholder from the selected pool item) and omit `proxy` (`null` on patch / `undefined` on create) on submit; when `proxyId === '__custom__'`, omit `proxyId`.
   - Replace `space-y-4` / `space-y-3` with `flex flex-col gap-4` / `flex flex-col gap-3`.
   - Replace the amber warning `div` (lines 345–350) with `<Alert>` + `<AlertDescription>`.
   - Convert field blocks to `<FieldGroup>` + `<Field>` + `<FieldLabel :for="...">`, link `for`/`id` pairs, and wrap `<SelectItem>` lists in `<SelectGroup>`.

**Verify**: `pnpm -F @operon/browsers typecheck && pnpm run lint` -> exit 0.

### Step 2: Convert raw `<table>` panels and wrap missing `*Group` & semantic tokens in `browsers` & `tasks`

1. In `trash-panel.vue` and `proxies-panel.vue`, replace `<table ...>` with `<Table>`, `<TableHeader>`, `<TableBody>`, `<TableRow>`, `<TableHead>`, `<TableCell>` from `@operon-core/shadcn-ui`. Wrap `proxies-panel.vue:178` & `cookies-dialog.vue:119` `<SelectItem>`s in `<SelectGroup>`.
2. Wrap `browsers-table-row-actions.vue:82` & `drivers-table-row-actions.vue:47` `<DropdownMenuItem>`s in `<DropdownMenuGroup>` and replace `mr-2 size-3.5` inside `<Button>` / `<DropdownMenuItem>` with `data-icon="inline-start"` on `<Button>` icons and clean CSS sizing on menu icons.
3. Replace raw palette classes with semantic tokens from `theme.css`:
   - `tasks-table-row-actions.vue:176`: `text-rose-600 ... dark:text-rose-400` -> `text-destructive focus:text-destructive`.
   - `browsers-table-bulk-bar.vue:69,79`: `text-emerald-500` / `text-amber-500` -> `text-success` / `text-warning`.
   - `proxies-panel.vue:247`: `border-emerald-500/30 bg-emerald-500/10 text-emerald-500` -> `border-success/30 bg-success/10 text-success`.
   - `tasks-table-toolbar.vue:198,207`: `amber-*` -> `border-warning/40 bg-warning/10 text-warning` (use `cn()` instead of inline classes).

**Verify**: `pnpm -F @operon/browsers typecheck && pnpm -F @operon/tasks typecheck && pnpm run lint` -> exit 0.

### Step 3: Upgrade `workspaces`, `profile`, `desktop-bridge`, and `reset-password`

1. `apps/workspaces/src/views/index.vue`: replace `div.relative > Search + Input.pl-8` (lines 207–216) with `<InputGroup>` + `<InputGroupAddon align="inline-start">` + `<InputGroupInput>`, wrap both `<SelectContent>` item lists (lines 222–249) in `<SelectGroup>`, and check empty state uses `<Empty>`.
2. `apps/workspaces/src/components/workspace-form-dialog.vue`: replace `v-for <Button>` plan selector (lines 172–188) with `<ToggleGroup v-model="formPlan" type="single">`, wrap `<SelectContent>` in `<SelectGroup>`, and migrate form rows to `<FieldGroup>` + `<Field>` + `<FieldLabel :for="...">` + `<FieldError>` when `formError` applies cleanly.
3. `apps/shell/src/api/core/user.ts` & `apps/shell/src/views/_core/profile/index.vue`:
   - Add typed optional/normalized `email` and `bio` (`meta.introduction || ''`) to `UserInfo` returned by `getCurrentUser()`.
   - Remove `as any` casts at `profile/index.vue:87-88` and `'admin'` fallback at line 110; change `'TQ'` default initials to `'OP'` (or derived from `fullName` / `email`), gate `superAdminBadge` (line 173) on `userStore.userInfo?.roles?.includes('superadmin')`, and compose profile header with `<Card>`/`<CardContent>` + `lucide` icons without manual button sizing drift.
4. `desktop-bridge.vue:293`: wrap `<SelectItem>` in `<SelectGroup>`.
5. `reset-password.vue`: check `!recoveryToken.value && !accessStore.accessToken` on mount to render `<Alert variant="destructive">` linking back to `/auth/forget-password`, wrap fields in `<FieldGroup>`+`<Field>`, and render `<Spinner v-if="loading" data-icon="inline-start" />` inside submit `<Button>`.

**Verify**: `pnpm run check:type && pnpm run lint && pnpm run check:i18n && rtk bypass pnpm test:unit -- apps/browsers apps/tasks apps/workspaces apps/shell` -> all exit 0.

## Test plan

- Add `apps/browsers/src/components/browsers/__tests__/browser-form-sheet.test.ts` (modeled after `apps/browsers/src/components/browsers/__tests__/browser-detail-sheet.test.ts`):
  1. Selecting a pool `proxyId` clears custom `proxy` on submit (`proxy: null` / omitted) and submits `proxyId`.
  2. Selecting `'__custom__'` with a URI submits `proxy` and clears `proxyId` (`null` / omitted).
- Add assertions in `apps/shell/src/api/core/__tests__/` (checking existing `auth.test.ts` / `system.test.ts` pattern) confirming `getCurrentUser()` populates `email` and `bio` cleanly.
- Run: `rtk bypass pnpm test:unit -- apps/browsers apps/tasks apps/workspaces apps/shell`.

## Done criteria

- [ ] Zero raw `<table` tags remain in `apps/browsers/src/` (`git grep "<table" -- apps/browsers/src` returns 0 matches)
- [ ] Zero `space-y-` or raw `text-rose-` / `text-emerald-` in modified files (`git grep -E "space-y-|text-rose-|text-emerald-|as any" -- <modified files>` returns 0)
- [ ] All `<SelectContent>` and `<DropdownMenuContent>` in modified files wrap items inside `<SelectGroup>` / `<DropdownMenuGroup>`
- [ ] `pnpm run check:type && pnpm run lint && pnpm run check:i18n` exit 0
- [ ] `rtk bypass pnpm test:unit -- apps/browsers apps/tasks apps/workspaces apps/shell` passes
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

- Stylelint or CSS bundle fails to resolve `text-success` / `text-warning` in any micro-app build (verify `pnpm build:browsers && pnpm build:tasks && pnpm build:workspaces`).
- `workspaces.json` or `tasks.json` lacks a needed aria/label i18n key — add matching entries to BOTH `en-US` and `vi-VN` or stop if unclear.
- Any `browsers` or `shell` Playwright selector in `e2e/` relies on removed custom classes instead of semantic roles/testids — grep `e2e/` before altering element tags/roles.

## Maintenance notes

- Always check `internal/tailwind-config/src/theme.css` semantic tokens (`success`, `warning`, `destructive`, `primary`, `muted`) before introducing Tailwind palette colors or `dark:` overrides.
- Follow `shadcn-vue/rules/forms.md` for all new dialogs/sheets: `<FieldGroup>` + `<Field>` + `<FieldLabel>`, `<ToggleGroup>` for 2–7 discrete choices, `<SelectGroup>` inside `<SelectContent>`.
