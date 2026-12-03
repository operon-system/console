# Plan 001: Restore `@operon-core/shadcn-ui` Typecheck Gate and Fix Button Adapter Loading State

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git -C . diff --stat 2299bea..HEAD -- packages/@core/ui-kit/shadcn-ui/src/components/ai-elements/test-results apps/shell/src/adapter/component/index.ts apps/shell/src/adapter/__tests__/form-adapter.test.ts packages/@core/ui-kit/popup-ui/src/modal/modal.vue packages/@core/ui-kit/popup-ui/src/drawer/drawer.vue packages/@core/ui-kit/popup-ui/src/alert/alert.vue`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `2299bea`, 2026-12-03

## Why this matters

`pnpm check:type` currently exits 2 across the monorepo because `@operon-core/shadcn-ui` contains 13 unexported `.vue` files in `src/components/ai-elements/test-results/` importing nonexistent symbols from `./context` (11 `vue-tsc` errors). Fixing that restores a green monorepo verification gate so every subsequent plan can verify type safety end to end. Second, `apps/shell/src/adapter/component/index.ts` overrides popup `DefaultButton` and `PrimaryButton` with raw `shadcn-vue` `Button`, which lacks a `loading` prop and ignores `:disabled` on `OperonDrawer` and `alert()` confirm buttons, allowing double submits during async actions.

## Current state

- `packages/@core/ui-kit/shadcn-ui/src/components/ai-elements/test-results/context.ts` (lines 1–32) exports only `TestResultsSummaryData`, `TestResultsContextValue`, `TestResultsKey`, `provideTestResults`, and `useTestResults`.
- `packages/@core/ui-kit/shadcn-ui/src/components/ai-elements/test-results/index.ts` (lines 1–5):
  ```ts
  export * from './context';
  export { default as TestResults } from './TestResults.vue';
  export { default as TestResultsHeader } from './TestResultsHeader.vue';
  export { default as TestResultsProgress } from './TestResultsProgress.vue';
  export { default as TestResultsSummary } from './TestResultsSummary.vue';
  ```
- Meanwhile, 13 unexported sibling `.vue` files remain in that folder (`Test.vue`, `TestDuration.vue`, `TestError.vue`, `TestErrorMessage.vue`, `TestErrorStack.vue`, `TestName.vue`, `TestResultsContent.vue`, `TestResultsDuration.vue`, `TestStatus.vue`, `TestSuite.vue`, `TestSuiteContent.vue`, `TestSuiteName.vue`, `TestSuiteStats.vue`). `Test.vue:4,10` imports `TestStatusType` and `TestContextKey` from `./context`, causing 11 TS2305/TS2724 failures in `pnpm -F @operon-core/shadcn-ui typecheck`. Across all `apps/` and `packages/`, only the 4 exported `TestResults*` components have callers (`apps/actions/src/views/run-detail.vue:79-82` and `apps/chat/src/components/ChatToolRichView.vue:69-72`).
- `apps/shell/src/adapter/component/index.ts` (lines 285–316):
  ```ts
      DefaultButton: (props, { attrs, slots }) => {
        return h(
          Button,
          { size: 'sm', ...props, ...attrs, variant: 'outline' },
          slots,
        );
      },
      ...
      PrimaryButton: (props, { attrs, slots }) => {
        return h(
          Button,
          { size: 'sm', ...props, ...attrs, variant: 'default' },
          slots,
        );
      },
  ```
- `packages/@core/ui-kit/shadcn-ui/src/ui/button/Button.vue` (lines 13–35) only accepts `variant`, `size`, `class`, and `PrimitiveProps` — `loading` is not a prop, whereas `packages/@core/ui-kit/shadcn-ui/src/components/button/button.vue` (`OperonButton`, lines 15–41) accepts `loading?: boolean`, computes `isDisabled = props.disabled || props.loading`, and renders `<LoaderCircle>` when loading.
- `packages/@core/ui-kit/popup-ui/src/modal/modal.vue` (lines 456–467), `drawer/drawer.vue` (lines 330–335), and `alert/alert.vue` (lines 208–212) pass `:loading="confirmLoading || submitting"`, and `drawer.vue`/`alert.vue` do not bind `:disabled` on `PrimaryButton`.
- Conventions (`shadcn-vue` + `ponytail`): deletion beats maintaining speculative dead files (`Test*.vue`); use `OperonButton` or native `Button` + `<Spinner data-icon="inline-start" />` + `disabled` with minimal diff and without breaking `@operon-core/shadcn-ui` boundaries (`packages/*` never import `apps/*`).

## Commands you will need

Run all commands from `c:\Users\ndtu6\Repository\operon\console` (or repo root `./console`):

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck single package | `pnpm -F @operon-core/shadcn-ui typecheck` | exit 0, no TS errors |
| Full typecheck | `pnpm run check:type` | exit 0 across 42 packages |
| Shell adapter + popup tests | `rtk bypass pnpm test:unit -- apps/shell/src/adapter/__tests__/form-adapter.test.ts packages/@core/ui-kit/popup-ui` | all tests pass |
| Full checks | `pnpm run check:architecture && pnpm run check:circular && pnpm run lint && pnpm run check:i18n` | exit 0 |

## Scope

**In scope** (the only files you should create/modify/delete):
- Delete the 13 unexported dead `.vue` files in `packages/@core/ui-kit/shadcn-ui/src/components/ai-elements/test-results/`:
  - `Test.vue`
  - `TestDuration.vue`
  - `TestError.vue`
  - `TestErrorMessage.vue`
  - `TestErrorStack.vue`
  - `TestName.vue`
  - `TestResultsContent.vue`
  - `TestResultsDuration.vue`
  - `TestStatus.vue`
  - `TestSuite.vue`
  - `TestSuiteContent.vue`
  - `TestSuiteName.vue`
  - `TestSuiteStats.vue`
- Modify:
  - `apps/shell/src/adapter/component/index.ts`
  - `packages/@core/ui-kit/popup-ui/src/modal/modal.vue`
  - `packages/@core/ui-kit/popup-ui/src/drawer/drawer.vue`
  - `packages/@core/ui-kit/popup-ui/src/alert/alert.vue`
  - `apps/shell/src/adapter/__tests__/form-adapter.test.ts` (update/extend tests)

**Out of scope** (do NOT touch):
- `packages/@core/ui-kit/shadcn-ui/src/components/ai-elements/test-results/{context.ts,index.ts,TestResults.vue,TestResultsHeader.vue,TestResultsProgress.vue,TestResultsSummary.vue}` — active callers in `actions` and `chat` depend on these exact exports.
- Any other files under `packages/@core/ui-kit/shadcn-ui/src/ui/` or `apps/actions/` / `apps/chat/`.
- `pnpm-workspace.yaml` or dependency removals (handled separately).

## Git workflow

- Branch: `advisor/001-restore-typecheck-and-button-adapter`
- Commit style: Conventional Commits (see `CONTRIBUTING.md`): e.g. `fix(shadcn-ui,shell): prune broken test-results dead files and preserve button loading state`
- Commit locally with `git commit --no-verify`. Do NOT push unless explicitly instructed by the operator.

## Steps

### Step 1: Verify zero external callers and remove the 13 dead `test-results` `.vue` files

Check first with `git grep -n -E "TestResultsContent|TestResultsDuration|TestSuite|TestError|TestDuration|TestName|TestStatus|\bTest\b" -- "packages/@core/ui-kit/shadcn-ui/src/components/ai-elements/test-results"` and across `apps/`/`packages/` to confirm none of the 13 files are imported outside `test-results/` itself.
Delete only those 13 unexported `.vue` files while keeping `context.ts`, `index.ts`, `TestResults.vue`, `TestResultsHeader.vue`, `TestResultsProgress.vue`, and `TestResultsSummary.vue`.

**Verify**: `pnpm -F @operon-core/shadcn-ui typecheck` -> exit 0 with zero errors.

### Step 2: Preserve `loading` spinner and `disabled` state in `DefaultButton` and `PrimaryButton`

Read `apps/shell/src/adapter/component/index.ts` around lines 1–50 and lines 275–330.
Import `Spinner` (or `OperonButton`) from `@operon-core/shadcn-ui`:
- Option matching `shadcn-vue` `composition.md` ("Button has no isPending/isLoading prop — compose with Spinner + data-icon + disabled"): update the `DefaultButton` and `PrimaryButton` functional wrappers in `apps/shell/src/adapter/component/index.ts` to read `loading` (`Boolean(props.loading ?? attrs.loading)`), pass `:disabled="Boolean(props.disabled ?? attrs.disabled) || isLoading"` onto `<Button>`, strip `loading` from DOM fallthrough attributes, and prepend `h(Spinner, { 'data-icon': 'inline-start' })` when `isLoading` is true.
- Also in `packages/@core/ui-kit/popup-ui/src/`:
  - `modal/modal.vue:460`: change `:disabled="confirmDisabled"` to `:disabled="confirmDisabled || confirmLoading || submitting"`
  - `drawer/drawer.vue:332`: add `:disabled="confirmLoading || submitting"`
  - `alert/alert.vue:210`: add `:disabled="loading || submitting"`

**Verify**: `pnpm -F @operon/shell typecheck && pnpm -F @operon-core/popup-ui typecheck` -> exit 0.

### Step 3: Verify monorepo verification baseline

Run the full typecheck, architecture, circular, i18n, and lint gates.

**Verify**: `pnpm run check:type && pnpm run check:architecture && pnpm run check:circular && pnpm run check:i18n && pnpm run lint` -> all exit 0.

## Test plan

- Model test after `apps/shell/src/adapter/__tests__/form-adapter.test.ts` and `packages/@core/ui-kit/popup-ui/src/modal/__tests__/modal.test.ts`:
  - Assert that `components.PrimaryButton` / `components.DefaultButton` registered by `initComponentAdapter()`:
    1. Set DOM `disabled` attribute when `:loading="true"` is passed.
    2. Do not forward a literal `loading="true"` HTML attribute onto `<button>`.
    3. Render `<Spinner>` / spinner SVG indicator while `loading` is true.
- Run: `rtk bypass pnpm test:unit -- apps/shell/src/adapter/__tests__/form-adapter.test.ts packages/@core/ui-kit/popup-ui` -> all pass.

## Done criteria

- [ ] `pnpm -F @operon-core/shadcn-ui typecheck` exits 0
- [ ] `pnpm run check:type` exits 0 across all packages
- [ ] `pnpm run lint && pnpm run check:architecture && pnpm run check:circular && pnpm run check:i18n` exit 0
- [ ] `rtk bypass pnpm test:unit -- apps/shell/src/adapter/__tests__/form-adapter.test.ts packages/@core/ui-kit/popup-ui` passes with new adapter loading assertions
- [ ] Only the listed in-scope files are changed (`git status`)
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

- Any app or package imports one of the 13 `test-results/*.vue` files listed for deletion (report exact caller instead of deleting blindly).
- `Button` inside `@operon-core/shadcn-ui` rejects `<Spinner>` composition due to styling overrides in `popup-ui` tests.
- `pnpm run check:type` fails in an unrelated package after fixing `test-results/`.

## Maintenance notes

- If full per-case/per-suite `ai-elements/test-results` trees are needed later, re-add only the needed files from the shadcn-vue `@ai-elements` registry along with complete `TestContext` / `TestSuiteContext` definitions in `context.ts` and exports in `index.ts`.
- Any future adapter registration in `apps/shell/src/adapter/component/index.ts` wrapping raw `shadcn-vue` `Button` must explicitly handle `loading` and `disabled` rather than expecting `Button` to accept `OperonButtonProps`.
