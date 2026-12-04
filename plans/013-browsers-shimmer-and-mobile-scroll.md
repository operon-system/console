# Plan 013: Integrate `shadcn-vue` Shimmer Loading States and Mobile-First Horizontal Scroll on `Browsers`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat e739a771..HEAD -- packages/@core/base/design apps/browsers packages/effects/common-ui`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx / ux / perf
- **Planned at**: commit `e739a771`, 2026-12-04

## Why this matters

1. **Missing `shimmer` CSS utility & disconnected loading UX on `Browsers`:** Components in `@operon-core/shadcn-ui` (`TraceLine.vue:18`, `TraceTitle.vue:14`, `AttachmentTitle.vue:16`) already apply the `shimmer` and `shimmer-none` classes, yet neither `@operon-core/design` nor `@operon/tailwind-config` defines `@utility shimmer` or `@keyframes shimmer`. Meanwhile, `@operon-core/shadcn-ui` ships a JS/motion-driven `<Shimmer>` component (`Shimmer.vue` using `motion-v`) that computes spread strictly from plain string VNodes. Adding native Tailwind v4 `shimmer` / `shimmer-once` / `shimmer-reverse` / `shimmer-none` utilities matching `shadcn-vue.com/docs/utilities/shimmer` unlocks lightweight CSS shimmer for initial heartbeat connect, profile launch/stop mutations, driver download/extract progress, proxy import/fetch states, and SSE reconnect indicators with zero extra runtime overhead.
2. **Cramped mobile tabs and header compression (`dồn UI`) on `Browsers`:** In `apps/browsers/src/views/browsers.vue:648-675`, `<TabsList>` hardcodes `grid w-full grid-cols-5 sm:inline-flex`, forcing 5 icon+label+badge tabs into ~64px columns on mobile viewports instead of clean horizontal touch scrolling with non-shrinking tab triggers and responsive header wrapping.

## Current state

- **Design / Tailwind theme (`packages/@core/base/design/src/css/ui.css`, `internal/tailwind-config/src/theme.css`):**
  - `packages/@core/base/design/src/css/ui.css:1-97` defines `.side-content` and slide keyframes, with zero `shimmer` rules.
  - `packages/@core/ui-kit/shadcn-ui/src/ui/trace/TraceTitle.vue:14`:
    ```vue
    :class="cn('min-w-0 truncate motion-reduce:shimmer-none', props.class)"
    ```
  - `packages/@core/ui-kit/shadcn-ui/src/ui/trace/TraceLine.vue:18` applies `data-[status=running]:*:data-[slot=trace-title]:shimmer`.
- **Browsers tabs & initial heartbeat skeleton (`apps/browsers/src/views/browsers.vue`):**
  - Lines `647-676`:
    ```vue
      <template #header-left>
        <TabsList
          class="grid w-full grid-cols-5 sm:inline-flex sm:w-fit sm:grid-cols-none"
        >
          <TabsTrigger value="profiles" class="text-ui-label">
            <Globe />
            <span>{{ $t('browsers.cmd_tab_profiles') }}</span>
            <Badge variant="secondary">{{ store.stats.total }}</Badge>
          </TabsTrigger>
          ...
        </TabsList>
      </template>
    ```
  - Lines `690-701`:
    ```vue
      <!-- Loading Skeleton on Initial Heartbeat -->
      <div v-if="daemon.isInitialChecking.value" class="flex flex-col gap-4">
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card v-for="idx in 4" :key="idx" class="border-border p-4">
            <Skeleton class="h-3.5 w-24" />
            <Skeleton class="mt-2 h-6 w-12" />
          </Card>
        </div>
        <Card class="border-border p-4">
          <Skeleton v-for="idx in 4" :key="idx" class="mb-3 h-10 w-full" />
        </Card>
      </div>
    ```
  - Lines `785-800` (`#status` slot): renders static `Running` / `Idle` badges without reflecting `store.isMutating(profile.id)`.
- **Row actions & Driver progress (`apps/browsers/src/components/`):**
  - `browsers/browsers-table-row-actions.vue:44-61`: renders `<Spinner v-if="mutating" />` + static `$t('browsers.action_stop')` / `$t('browsers.action_run')` label.
  - `drivers/drivers-panel.vue:315-324`: renders bare `<Skeleton>` boxes during `driversLoading && drivers.length === 0`.
  - `drivers/drivers-panel.vue:400-421`: renders `<Loader2 class="size-3 shrink-0 animate-spin" />` + plain stage/percent `<span>` inside `<Badge>`.
  - `browsers/command-center-hud.vue:46-98` & `packages/effects/common-ui/src/components/page/page.vue:67-80`: Page `#header-left` wraps `#header-right` cleanly only if inner children do not overflow horizontally; `CommandCenterHud` uses `flex-wrap`.
- **Conventions & Contracts:**
  - `console/AGENTS.md` / `apps/browsers`: All UI strings MUST use `$t('browsers.*')` with 100% parity between `apps/browsers/src/locales/langs/en-US/browsers.json` and `apps/browsers/src/locales/langs/vi-VN/browsers.json`, enforced by `pnpm check:i18n`.
  - Semantic tokens only (`text-muted-foreground`, `text-foreground`, `bg-primary`, etc.) — no raw color palettes or inline CSS hacks.
  - Respect reduced motion: `.shimmer` MUST disable animation under `prefers-reduced-motion: reduce` / `motion-reduce:shimmer-none`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Format check | `pnpm exec oxfmt --check packages/@core/base/design apps/browsers` | exit 0 |
| Lint check | `pnpm exec oxlint apps/browsers` | exit 0, 0 errors |
| i18n parity | `pnpm check:i18n` | `STATUS: PASS` |
| Browsers typecheck | `pnpm --filter @operon/browsers typecheck` | exit 0 |
| Browsers unit tests | `pnpm exec vitest run apps/browsers` | all test files pass |

## Scope

**In scope** (the only files you should modify):
- `packages/@core/base/design/src/css/ui.css`
- `apps/browsers/src/views/browsers.vue`
- `apps/browsers/src/components/browsers/browsers-table-row-actions.vue`
- `apps/browsers/src/components/browsers/command-center-hud.vue`
- `apps/browsers/src/components/browsers/sse-mission-panel.vue`
- `apps/browsers/src/components/drivers/drivers-panel.vue`
- `apps/browsers/src/locales/langs/en-US/browsers.json`
- `apps/browsers/src/locales/langs/vi-VN/browsers.json`
- `apps/browsers/src/views/__tests__/browsers.test.ts` (and/or `drivers.test.ts`)

**Out of scope** (do NOT touch):
- `packages/@core/ui-kit/shadcn-ui/src/components/shimmer/Shimmer.vue` (keep existing `motion-v` component backward-compatible for `ai-elements`)
- `apps/shell`, `apps/chat`, `apps/tasks`, `apps/workspaces`
- Any change to Pinia store contracts or daemon API calls (`useBrowsersStore`, `useBrowserDriversStore`, `useProxiesStore`)
- `packages/effects/common-ui/src/components/page/page.vue` or `OperonVxeToolbar.vue` (already use `min-w-0` + `flex-wrap` properly; fix belongs inside `browsers.vue`'s `#header-left`/`#header-right` callers)

## Git workflow

- Branch from `main`: e.g. `feat/browsers-shimmer-mobile`
- Commit per logical unit using conventional commits (`feat(design): ...`, `feat(browsers): ...`).
- Use `git commit --no-verify` only if finishing locally; do NOT push unless instructed by the user.

## Steps

### Step 1: Add CSS `shimmer` utilities in `@operon-core/design` (Tailwind v4 compatible)

Add `shadcn-vue` CSS shimmer utilities to `packages/@core/base/design/src/css/ui.css` so every app (including `apps/browsers` and `@operon-core/shadcn-ui` `TraceLine`/`AttachmentTitle`) supports `shimmer`, `shimmer-once`, `shimmer-reverse`, and `shimmer-none` using semantic `currentColor` gradient sweep:

```css
@keyframes operon-shimmer {
  0% {
    background-position: 100% 50%;
  }

  100% {
    background-position: 0% 50%;
  }
}

@utility shimmer {
  --shimmer-angle: 90deg;
  --shimmer-spread: 24px;
  --shimmer-duration: 2s;
  --shimmer-color: hsl(var(--foreground));
  color: transparent;
  background-color: currentcolor;
  background-image: linear-gradient(
    var(--shimmer-angle),
    transparent calc(50% - var(--shimmer-spread)),
    var(--shimmer-color) 50%,
    transparent calc(50% + var(--shimmer-spread))
  );
  background-repeat: no-repeat;
  background-position: 100% 50%;
  background-size: 250% 100%;
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: operon-shimmer var(--shimmer-duration) linear infinite;
}

@utility shimmer-once {
  animation-iteration-count: 1;
}

@utility shimmer-reverse {
  animation-direction: reverse;
}

@utility shimmer-none {
  color: inherit;
  background-image: none;
  background-clip: border-box;
  -webkit-background-clip: border-box;
  -webkit-text-fill-color: currentcolor;
  animation: none;
}

@media (prefers-reduced-motion: reduce) {
  .shimmer {
    color: inherit;
    background-image: none;
    -webkit-text-fill-color: currentcolor;
    animation: none;
  }
}
```

**Verify**: `pnpm --filter @operon/browsers build` (or `vue-tsc --noEmit`) builds CSS cleanly without unknown at-rule errors.

### Step 2: Add bilingual loading/shimmer locale keys in `apps/browsers`

Add exact matching keys to BOTH `apps/browsers/src/locales/langs/en-US/browsers.json` and `apps/browsers/src/locales/langs/vi-VN/browsers.json`:
- `daemon_connecting`: `"Checking local browser daemon..."` / `"Đang kết nối daemon trình duyệt cục bộ..."`
- `status_mutating`: `"Updating..."` / `"Đang xử lý..."`
- `drivers_loading_label`: `"Loading Chrome/Chromium releases..."` / `"Đang tải danh sách phiên bản trình duyệt..."`
- `sse_reconnecting`: `"Reconnecting live stream..."` / `"Đang kết nối lại luồng sự kiện..."`

**Verify**: `pnpm check:i18n` → prints `STATUS: PASS (100% i18n parity & zero missing keys)`.

### Step 3: Fix mobile-first horizontal scroll on `Browsers` header tabs & HUD (avoid squishing UI)

In `apps/browsers/src/views/browsers.vue`:
1. On `#header-left` `TabsList` (lines `648-675`), replace the cramped 5-column mobile grid:
   - Old: `class="grid w-full grid-cols-5 sm:inline-flex sm:w-fit sm:grid-cols-none"`
   - New: `class="flex w-full max-w-full flex-nowrap items-center justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:inline-flex sm:w-fit"`
   - Add `class="text-ui-label shrink-0 whitespace-nowrap"` on every `<TabsTrigger>` so labels and counters never truncate or compress on narrow screens (`320px–639px`).
2. Guard `CommandCenterHud` (`apps/browsers/src/components/browsers/command-center-hud.vue:46`): ensure container uses `class="flex w-full max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:w-auto sm:flex-wrap sm:overflow-visible"` with `shrink-0 whitespace-nowrap` on action `<Button>`s so top-right action buttons can swipe horizontally on narrow phones without crowding or forcing vertical multi-line bloat.
3. Also verify `browsers-table-metrics.vue` cards keep `min-w-0` so mobile horizontal/grid containers never clip KPI numbers.

**Verify**: `pnpm exec oxlint apps/browsers && pnpm --filter @operon/browsers typecheck` → exit 0.

### Step 4: Integrate `shimmer` across all Browsers loading states

1. **Initial Heartbeat Skeleton (`apps/browsers/src/views/browsers.vue:690-701`):**
   Keep `<Skeleton>` geometry unchanged and add a crisp header line right above it:
   ```vue
   <div class="flex items-center gap-2 text-xs text-muted-foreground">
     <span class="size-2 shrink-0 rounded-full bg-primary/60 animate-pulse"></span>
     <span class="shimmer motion-reduce:shimmer-none font-medium">
       {{ $t('browsers.daemon_connecting') }}
     </span>
   </div>
   ```
2. **Profile Run/Stop Mutation State (`apps/browsers/src/views/browsers.vue:785-800` & `browsers-table-row-actions.vue:44-61`):**
   - In `browsers.vue` `#status` slot: add a `v-if="store.isMutating(profile.id)"` badge showing `<span class="shimmer motion-reduce:shimmer-none">{{ $t('browsers.status_mutating') }}</span>`.
   - In `browsers-table-row-actions.vue`: when `mutating` is true, add `class="shimmer motion-reduce:shimmer-none"` on the trailing action `<span>`.
3. **Drivers Loading & Download/Extract Progress (`apps/browsers/src/components/drivers/drivers-panel.vue:315-324, 400-421`):**
   - Add `<span class="shimmer motion-reduce:shimmer-none text-xs font-medium">{{ $t('browsers.drivers_loading_label') }}</span>` above the loading `<Skeleton>` grid.
   - Inside the active download/extract `<Badge>` (lines `414-420`), add `class="shimmer motion-reduce:shimmer-none"` on the progress `<span>`.
4. **Live SSE Reconnecting Status (`apps/browsers/src/components/browsers/sse-mission-panel.vue:150-165`):**
   - When `sseStatus !== 'open'`, show `<span class="shimmer motion-reduce:shimmer-none text-ui-caption">{{ $t('browsers.sse_reconnecting') }}</span>` neatly in the SSE card status indicator.

**Verify**: `pnpm exec oxfmt --check packages/@core/base/design apps/browsers && pnpm exec oxlint apps/browsers && pnpm check:i18n && pnpm --filter @operon/browsers typecheck` → exit 0.

## Test plan

Model tests after `apps/browsers/src/views/__tests__/browsers.test.ts` and `apps/browsers/src/views/__tests__/drivers.test.ts`:
1. In `apps/browsers/src/views/__tests__/browsers.test.ts`:
   - Add test asserting initial heartbeat state renders `[data-testid]` / `.shimmer` loading status (`$t('browsers.daemon_connecting')`).
   - Add test asserting `<TabsList>` uses horizontal scroll classes (`overflow-x-auto`, `flex-nowrap`) rather than `grid-cols-5` and each `<TabsTrigger>` includes `shrink-0`.
   - Add test asserting mutating a profile renders `.shimmer` status badge (`status_mutating`).
2. In `apps/browsers/src/views/__tests__/drivers.test.ts`:
   - Assert active `downloading`/`extracting` progress badge renders `.shimmer` class on its text span.

**Verification**: `pnpm exec vitest run apps/browsers` → all test files pass, including the new assertions.

## Done criteria

- [ ] `pnpm exec oxfmt --check packages/@core/base/design apps/browsers` exits 0
- [ ] `pnpm exec oxlint apps/browsers` exits 0 with 0 warnings/errors
- [ ] `pnpm check:i18n` reports `STATUS: PASS` (`0` missing keys)
- [ ] `pnpm --filter @operon/browsers typecheck` exits 0
- [ ] `pnpm exec vitest run apps/browsers` passes cleanly
- [ ] `git grep -n "grid-cols-5" apps/browsers/` returns no matches
- [ ] `plans/README.md` status row for `013` updated to `DONE`

## STOP conditions

Stop and report back if:
- Tailwind v4 in `@operon/tailwind-config/theme` fails to compile custom `@utility shimmer` with `background-clip: text` (`-webkit-text-fill-color: transparent` conflict in Safari/Chromium).
- Any existing `browsers.test.ts` or `drivers.test.ts` snapshot/selector depends strictly on `grid-cols-5` class names or fixed DOM index order inside loading blocks.
- Adding styles touches files outside `@operon-core/design` and `apps/browsers`.

## Maintenance notes

- If dark mode theme contrast makes `--foreground` overly bright inside `.shimmer`, tune `--shimmer-color` in `@utility shimmer` once in `packages/@core/base/design/src/css/ui.css` — every app screen and `@operon-core/shadcn-ui` (`TraceTitle`, `AttachmentTitle`) inherits it automatically.
- Keep JS-based `<Shimmer>` (`motion-v` in `shadcn-ui/src/components/shimmer/Shimmer.vue`) limited to streaming AI markdown blocks where dynamic character spread calculation is explicitly needed.
