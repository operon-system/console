# Plan 012: Build Greenfield `vscode-layout` v2 (`@operon-core/vscode-layout`) with Status Bar & Legacy Layout Preserved

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md` — unless a reviewer dispatched you and told you they maintain the index.
>
> **Drift check (run first)**: `git diff --stat 5d771cec..HEAD -- apps/shell/package.json apps/shell/src/app.vue apps/shell/src/layouts/index.ts apps/shell/src/router/access.ts apps/shell/src/router/routes/core.ts apps/shell/src/layouts/widgets/window-controls.vue pnpm-workspace.yaml` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW (additive greenfield package + opt-in switch; legacy `@operon-core/layout-ui` and `@operon/layouts` stay untouched)
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `5d771cec` (`./console`), parent repo commit `c7f5a03d` (`./operon`), 2026-12-04

## Why this matters

`OperonAdminLayout` (`packages/@core/ui-kit/layout-ui`) and `BasicLayout` (`packages/effects/layouts`) carry legacy Vben preferences (`widget.order`, 16 button-position fields, duplicate `DesktopTitlebar` + `LayoutHeader` stacked bars on Tauri Desktop, missing Status Bar, and sidebar `hidden` vs `collapsed` duality). Refactoring those files in place keeps legacy abstractions alive and risks regressions on existing screens.

Creating a lean, greenfield **`@operon-core/vscode-layout`** package (`packages/@core/ui-kit/vscode-layout`) that directly composes `@operon-core/shadcn-ui`'s `Sidebar*` primitives and `@operon-core/menu-ui`, paired with a parallel `apps/shell/src/layouts/vscode/` integration, delivers a pure VS Code Workbench shell from zero — single unified `TitleBar` (`h-9`) across Web and Tauri Desktop, `ContextKey` `when` rules, an extensible `StatusBar` (`h-6`) with `registerStatusBarItem`, CSS containment (`[contain:layout_style]`), and a GPU ghost-sash drag resizer — while keeping the old `@operon-core/layout-ui` and `packages/effects/layouts` completely untouched.

## Current state

- **Workspace package discovery & typecheck gate**:
  - `console/pnpm-workspace.yaml:6`: `packages/@core/ui-kit/*` is already included as a workspace package glob.
  - `console/scripts/check-typecheck-coverage.mjs:6-12`: EVERY directory matching `workspacePackages()` with `src/` or `tsconfig.json` MUST define `"typecheck": "vue-tsc --noEmit"` in `package.json` or `pnpm check:type` fails.
  - `console/scripts/check-architecture.mjs:14`: `if (from.startsWith('packages/') && targetApp) return true;` — packages under `packages/` MUST NEVER import anything from `apps/`.
- **Legacy layout shell routing (`apps/shell`)**:
  - `console/apps/shell/src/app.vue:113-118`:
    ```vue
    <DesktopShell v-if="isDesktop">
      <RouterView />
    </DesktopShell>
    <RouterView v-else />
    ```
  - `console/apps/shell/src/layouts/index.ts:1-5`:
    ```ts
    const BasicLayout = () => import('./basic.vue');
    const IFrameView = () =>
      import('@operon/layouts').then((m) => m.IFrameView);
    export { BasicLayout, IFrameView };
    ```
  - `console/apps/shell/src/router/routes/core.ts:8,26,49`: imports `BasicLayout` **directly from `'#/layouts/basic.vue'`** instead of `'#/layouts'`, and defines standalone routes (`Welcome`, `FallbackNotFound`) that do not wrap `BasicLayout`.
  - `console/apps/shell/src/router/access.ts:14,25-28`: maps `layoutMap = { BasicLayout, IFrameView }` imported from `'#/layouts'`.
  - `console/apps/shell/src/layouts/widgets/window-controls.vue:46-50`: uses `isTauriEnvironment()`, `minimizeWindow()`, `toggleMaximizeWindow()`, `closeWindow()` from `#/adapter/desktop`.
  - `console/apps/shell/src/components/common/gateway-status-pill.vue:14-15`: uses `useGatewayHeartbeat({ autoStart: false })` and `useBackgroundTasks()` from `@operon/kernel`.
- **DOM ID contracts required by existing modals, drawers, and scroll helpers** (`packages/@core/base/shared/src/constants/globals.ts:13-15`):
  - `ELEMENT_ID_MAIN_CONTENT = '__operon_main_content'` (portal target for `@operon-core/popup-ui` `Modal` & `Drawer` `appendToMain`).
  - `ELEMENT_ID_LAYOUT_SCROLL = '__operon_layout_scroll'` (target for scroll lock and `BackTop`).
- **Existing `shadcn-ui` primitives to reuse directly** (`packages/@core/ui-kit/shadcn-ui`):
  - `SidebarProvider`, `Sidebar`, `SidebarInset`, `SidebarHeader`, `SidebarContent`, `SidebarFooter` in `src/ui/sidebar/` (already include desktop icon rail, `discreteResize`, `[contain:layout_style]`, mobile `<Sheet>` drawer with `<SheetHeader class="sr-only"><SheetTitle>/<SheetDescription>`, and `TooltipProvider`).
  - `Button` sizes in `src/ui/button/button.ts:22-30`: `xs` (`h-6 px-2 text-xs`), `sm` (`h-8`), `icon-xs` (`size-6`), `icon-sm` (`size-8`), `icon` (`size-9`). Notice `StatusBarPart` (`h-6`) MUST use `size="xs"` / `size="icon-xs"`, and `TitleBarPart` (`h-9`) MUST use `size="icon-xs"` or `size="icon-sm"` so triggers fit comfortably inside the bar.
  - `Menu` in `packages/@core/ui-kit/menu-ui` (`@operon-core/menu-ui`) handles hierarchical `accessMenus`, icon strings (`lucide:*`), `collapse`, and route active selection (`accordion`, `default-active`, `@select`).
  - `Menubar*`, `Command*`, `Popover*`, `DropdownMenu*`, `Avatar*` (`AvatarFallback` required), `Badge`, `Kbd`/`KbdGroup`, `Spinner`, `Separator`, `Tooltip*` already exist in `src/ui/*`.
- **Naming, `shadcn-vue` & wording rules** (`./GLOSSARY.json`, `components.json`, & `shadcn-vue` rules):
  - Strictly `pnpm` (no `npm`/`yarn`).
  - File naming: **all Vue components in `@operon-core/vscode-layout` and `apps/shell/src/layouts/vscode/` MUST use `kebab-case.vue`** (`workbench-shell.vue`, `titlebar-part.vue`, `sidebar-part.vue`, `editor-area-part.vue`, `statusbar-part.vue`), matching `@operon-core/layout-ui`, `@operon-core/menu-ui`, and `apps/shell/src/layouts/**`.
  - Identifier naming: consistently spell `Sidebar` as one word (`sidebarVisible`, `sidebarMode`, `canToggleSidebar`, `sidebarWidth`, `--workbench-sidebar-width`), matching `shadcn-ui` `Sidebar*`.
  - `shadcn-vue` style (`new-york-v4`, `iconLibrary: "lucide"` -> import icons from `@lucide/vue` as `Component` objects, never string keys).
  - **Items always inside Groups**: every `MenubarItem` / `MenubarSub` MUST be wrapped in `<MenubarGroup>` (or `<MenubarRadioGroup>`), every `CommandItem` in `<CommandGroup>`, and every `DropdownMenuItem` in `<DropdownMenuGroup>`.
  - **Overlays**: every `<SheetContent>` MUST include `<SheetHeader class="sr-only"><SheetTitle>...<SheetDescription>...`. NEVER add manual Tailwind `z-*` classes onto `Sheet`, `Popover`, `Tooltip`, `DropdownMenu`, or `Menubar` overlay content.
  - **Icons**: inside `<Button>`, use `data-icon="inline-start"` or `data-icon="inline-end"`. NEVER add `size-*` / `w-*` / `h-*` classes to icons placed inside `Button`, `MenubarItem`, `CommandItem`, `DropdownMenuItem`, or `Tooltip`.
  - **Layout & Tokens**: semantic tokens (`bg-sidebar`, `bg-background-deep`, `text-foreground`, `text-muted-foreground`, `text-destructive`, `text-warning`, `text-success`, `border-border`), `cn()` for conditional classes, `flex` + `gap-*` (zero `space-x-*`/`space-y-*`), `size-*` for equal dimensions, `truncate`, ZERO manual `dark:` overrides, and Simple English in copy & comments (avoid words listed in `./GLOSSARY.json`).

## Commands you will need

All commands run from `c:\Users\ndtu6\Repository\operon\console` unless noted:

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Workspace install (after adding new package) | `pnpm install --local-only` (fallback: `pnpm install`) | exit 0 |
| Auto-format new files | `pnpm exec vsh lint --format` | exit 0 |
| Lint & format check | `pnpm lint` (`vsh lint`) | exit 0, 0 errors |
| Architecture & circular deps | `pnpm check:architecture && pnpm check:circular` | exit 0 |
| Dependency hygiene | `pnpm check:dep` | new package reports zero unused deps |
| Package build + typecheck | `pnpm --filter @operon-core/vscode-layout typecheck && pnpm --filter @operon-core/vscode-layout build` | exit 0 |
| Typecheck coverage & shell | `pnpm run check:type-coverage && pnpm --filter @operon/shell typecheck` | exit 0 |
| Unit tests | `pnpm exec vitest run packages/@core/ui-kit/vscode-layout apps/shell` | all tests pass |

## Scope

**In scope** (create or edit ONLY these paths):

- `packages/@core/ui-kit/vscode-layout/` (brand-new workspace package):
  - `package.json`
  - `tsconfig.json`
  - `tsdown.config.ts`
  - `src/index.ts`
  - `src/types.ts`
  - `src/context/workbench-context.ts`
  - `src/registry/status-bar-registry.ts`
  - `src/hooks/use-ghost-sash.ts`
  - `src/components/workbench-shell.vue`
  - `src/components/titlebar-part.vue`
  - `src/components/sidebar-part.vue`
  - `src/components/editor-area-part.vue`
  - `src/components/statusbar-part.vue`
  - `src/__tests__/status-bar-registry.test.ts`
  - `src/__tests__/workbench-context.test.ts`
  - `src/__tests__/workbench-shell.test.ts`
- `apps/shell/`:
  - `package.json` (add `"@operon-core/vscode-layout": "workspace:*"`)
  - `src/layouts/vscode/flag.ts` (new)
  - `src/layouts/vscode/vscode-workbench-layout.vue` (new)
  - `src/layouts/vscode/titlebar-menubar.vue` (new)
  - `src/layouts/vscode/command-center.vue` (new)
  - `src/layouts/vscode/workbench-user-menu.vue` (new)
  - `src/layouts/vscode/use-shell-status-items.ts` (new)
  - `src/layouts/vscode/__tests__/shell-status-items.test.ts` (new)
  - `src/layouts/index.ts` (keep `BasicLayout` async resolver switching lazily between `./vscode/vscode-workbench-layout.vue` when enabled and `./basic.vue` for v1)
  - `src/router/routes/core.ts` (import `BasicLayout` from `#/layouts` instead of `#/layouts/basic.vue` so root routes follow the v1/v2 switch)
  - `src/app.vue` (when `isVscodeLayoutV2Enabled()` is active, render `<RouterView />` directly for layout routes and render a thin desktop window bar only for standalone/non-layout desktop views; otherwise render legacy `<DesktopShell>`)

**Out of scope** (DO NOT touch):

- `packages/@core/ui-kit/layout-ui/**` — legacy v1 kept completely untouched.
- `packages/effects/layouts/**` — legacy `BasicLayout` & `widget-zones.ts` kept untouched.
- `packages/@core/preferences/**` — do not alter existing preference schemas or trigger snapshot diffs.
- `apps/shell/src/layouts/basic.vue` and `apps/shell/src/layouts/widgets/desktop-*.vue` — legacy v1 shell kept completely intact so switching back has zero risk.

## Git workflow

- Commit inside `./console` on a clean feature branch (e.g., `feat/vscode-layout-v2`) with conventional commits (`feat(vscode-layout): add greenfield workbench shell and status bar`, `feat(shell): wire opt-in vscode workbench v2`).
- Run `pnpm exec vsh lint --format` before committing.
- Do NOT push unless explicitly asked.

---

## Steps

### Step 1: Scaffold `@operon-core/vscode-layout` Package Manifest & Config

Create the new package under `packages/@core/ui-kit/vscode-layout/`:

- `package.json`:
  - `"name": "@operon-core/vscode-layout"`, `"version": "5.8.0"`, `"type": "module"`, `"private": true`, `"exports": { ".": { "types": "./src/index.ts", "default": "./dist/index.mjs" } }`.
  - `"scripts"`: `{ "build": "pnpm exec tsdown", "typecheck": "vue-tsc --noEmit" }`.
  - `"dependencies"`: ONLY packages imported in `src/` — `"@lucide/vue": "catalog:"`, `"@operon-core/shadcn-ui": "workspace:*"`, `"@operon-core/shared": "workspace:*"`, `"vue": "catalog:"` (do NOT include `@operon-core/icons` or unused deps so `vsh check-dep` stays green).
  - `"devDependencies"`: `{ "unplugin-vue": "catalog:" }`.
- `tsconfig.json`: exact copy of `packages/@core/ui-kit/layout-ui/tsconfig.json`.
- `tsdown.config.ts`: exact copy of `packages/@core/ui-kit/layout-ui/tsdown.config.ts`.
- Create minimal placeholder `src/index.ts` and run `pnpm install --local-only` (or `pnpm install`).

**Verify**: `pnpm --filter @operon-core/vscode-layout typecheck` → exits 0.

---

### Step 2: Implement Workbench ContextKeys & Status Bar Service

Inside `packages/@core/ui-kit/vscode-layout/src/`:

1. `types.ts`: Define uniform `Sidebar` types (`Sidebar`, not `SideBar`):
   - `SidebarMode = 'expanded' | 'rail' | 'hidden'` (single state machine; eliminates old `collapsed` + `hidden` conflict)
   - `StatusBarAlignment = 'left' | 'right'`
   - `StatusBarTone = 'default' | 'info' | 'success' | 'warning' | 'error'`

2. `context/workbench-context.ts`:
   - `WorkbenchContextKeys` readonly shape:
     ```ts
     export interface WorkbenchContextKeys {
       canToggleSidebar: boolean;
       commandCenterVisible: boolean;
       hasSidebar: boolean;
       inZenMode: boolean;
       isDesktop: boolean;
       isMobile: boolean;
       sidebarCollapsed: boolean;
       sidebarVisible: boolean;
       statusBarVisible: boolean;
       titlebarVisible: boolean;
     }
     ```
   - `WorkbenchService` provided via `provideWorkbenchService` / injected via `useWorkbenchService`: exposes reactive `contextKeys`, `sidebarWidth`, `sidebarMode`, `mobileDrawerOpen`, and methods `setSidebarMode(mode)`, `toggleSidebar()`, `setSidebarWidth(px)`, `toggleStatusBar()`, `toggleZenMode()`.
   - When `isMobile` is `true`, `toggleSidebar()` toggles `mobileDrawerOpen` instead of mutating desktop `sidebarMode`.

3. `registry/status-bar-registry.ts`:
   - `StatusBarItem` matching VS Code `IStatusbarEntry`:
     ```ts
     export interface StatusBarItem {
       id: string;
       alignment: StatusBarAlignment;
       /** Higher priority sits closer to the outer edge (left/right), matching VS Code. */
       priority?: number;
       text?: string;
       icon?: Component;
       tooltip?: string;
       ariaLabel?: string;
       tone?: StatusBarTone;
       spinning?: boolean;
       badgeCount?: number;
       when?: (ctx: WorkbenchContextKeys) => boolean;
       onClick?: () => void;
       component?: Component;
     }
     ```
   - Upsert by `id`, `registerStatusBarItem(item) => Disposer`, `useStatusBarItem(getter)` (auto-tracks reactive changes & disposes via `onScopeDispose`), and `useStatusBarItems(alignment, ctxGetter)` sorted by priority (for `'left'`, highest priority first -> nearest left edge; for `'right'`, highest priority last -> nearest right edge, matching VS Code).

**Verify**: `pnpm --filter @operon-core/vscode-layout typecheck` → exits 0.

---

### Step 3: Implement GPU Ghost Sash & Zero-Reflow Parts (Composing `shadcn-ui` Sidebar)

Inside `packages/@core/ui-kit/vscode-layout/src/`:

1. `hooks/use-ghost-sash.ts`:
   - Tracks horizontal `mousedown`/`mousemove`/`mouseup` resize between `[minWidth, maxWidth]` (default `180..360`).
   - Supports VS Code **snap-to-hide**: dragging below `collapseThreshold` (e.g. `120px`) snaps visual guide preview to `0px` and triggers `onSnapClose()` on release.
   - During `mousemove`, updates ONLY `ghostOffsetX` (`transform: translate3d(${x}px, 0, 0)`) and sets `document.documentElement.dataset.workbenchResizing = 'true'`. Commits width once on `mouseup`.

2. `components/workbench-shell.vue`:
   - 3-row CSS Grid shell (`grid-rows-[auto_minmax(0,1fr)_auto] h-full min-h-0 w-full overflow-hidden bg-sidebar text-foreground`):
     - Row 1: `<slot name="titlebar">` (`flex-none`)
     - Row 2: Wraps `<SidebarProvider>` (from `@operon-core/shadcn-ui`) in `class="min-h-0 flex-1 overflow-hidden"` with controlled `:open="contextKeys.sidebarMode !== 'rail'"`, `:open-mobile="mobileDrawerOpen"`, `:is-mobile="contextKeys.isMobile"`, `:sidebar-width="`${sidebarWidth}px`"`, `sidebar-width-icon="56px"` -> renders `<slot name="sidebar">` + `<slot name="editor">` (`SidebarInset` wrapper).
     - Row 3: `<slot name="statusbar">` (`flex-none`)
     - Portals/dialogs slot: `<slot name="extra">`
   - Sets CSS vars `--workbench-titlebar-height`, `--workbench-sidebar-width`, `--workbench-statusbar-height` on root.
   - Optional `Ctrl+B` / `Cmd+B` keyboard shortcut calling `toggleSidebar()` when `canToggleSidebar` is true.

3. `components/titlebar-part.vue`:
   - Height `36px` (`h-9`), `shrink-0 select-none flex items-center gap-2 border-b border-border/60 bg-sidebar px-2 text-xs [contain:layout_style]`.
   - 3 zones: Left (`.no-drag` + `@dblclick.stop`: `#left` slot), Center (`flex-1 flex justify-center min-w-0` + `data-tauri-drag-region` spacers flanking `.no-drag` `#center`), Right (`.no-drag` + `@dblclick.stop`: `#right` slot, using `<Button variant="ghost" size="icon-xs">` / `size="icon-sm"`, `<Separator orientation="vertical" />`, and `#window-controls`).

4. `components/sidebar-part.vue`:
   - Directly composes `@operon-core/shadcn-ui`'s `<Sidebar>` (`:collapsible="isMobile ? 'offcanvas' : 'icon'"`, `:discrete-resize="true"`, `:variant="inset ? 'inset' : 'sidebar'"`), `<SidebarHeader>`, `<SidebarContent>` (with `OperonScrollbar`), and `<SidebarFooter>`.
   - Desktop (`!isMobile`): hidden cleanly when `sidebarMode === 'hidden'`; supports `#header`, `#default` (menu slot), `#footer`, drag handle, and `workbench-ghost-sash` (`transform: translate3d`).
   - Mobile (`isMobile`): inherits `Sidebar.vue`'s accessible `<Sheet>` (`<SheetHeader class="sr-only"><SheetTitle>...<SheetDescription>...`, zero manual `z-*` classes).

5. `components/editor-area-part.vue`:
   - Composes `@operon-core/shadcn-ui`'s `<SidebarInset>` (`[contain:layout_style]`, `in-data-[workbench-resizing=true]:pointer-events-none`, optional framed inset card classes).
   - Optional `#tabbar` slot at top (`flex-none [contain:layout_style]`).
   - Single isolated scroll container (`:id="ELEMENT_ID_LAYOUT_SCROLL"`, `flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]`) housing `<main :id="ELEMENT_ID_MAIN_CONTENT" class="relative flex min-h-full min-w-0 flex-col [contain:layout_style]">`.

6. `components/statusbar-part.vue`:
   - `28px` (`h-7`, driven by `--workbench-statusbar-height`) bottom bar (`flex w-full shrink-0 items-center justify-between border-t border-border/60 bg-sidebar px-2.5 text-xs text-muted-foreground select-none [contain:layout_style]`).
   - Renders sorted items from `useStatusBarItems('left')` and `useStatusBarItems('right')`:
     - Uses `<Button variant="ghost" size="xs">` (`h-6`) + `<Tooltip>` (`<TooltipTrigger as-child>` + `<TooltipContent>` without manual `z-*`).
     - Renders `<Spinner data-icon="inline-start" />` when `item.spinning`, `<component :is="item.icon" data-icon="inline-start" />` (never attach `size-*` to the icon), item `text`, `<Badge variant="secondary">` when `item.badgeCount > 0`, semantic `tone` text classes (`text-warning`, `text-destructive`, `text-success`), or custom `item.component`, separated cleanly by `<Separator orientation="vertical" />` if grouped, plus optional `#left` / `#right` slots.

7. Export canonical public API in `src/index.ts`: `WorkbenchShell`, `TitleBarPart` (`titlebar-part.vue`), `SidebarPart` (`sidebar-part.vue`), `EditorAreaPart` (`editor-area-part.vue`), `StatusBarPart` (`statusbar-part.vue`), `provideWorkbenchService`, `useWorkbenchService`, `registerStatusBarItem`, `useStatusBarItem`, `useStatusBarItems`, and `useGhostSash`.

**Verify**:

- `pnpm --filter @operon-core/vscode-layout typecheck` → exits 0
- `pnpm --filter @operon-core/vscode-layout build` → exits 0, produces `dist/index.mjs` + `.d.ts`

---

### Step 4: Write Unit Tests for `@operon-core/vscode-layout`

Create 3 test suites under `packages/@core/ui-kit/vscode-layout/src/__tests__/`:

1. `workbench-context.test.ts`: verifies `WorkbenchContextKeys` across `desktop` vs `mobile`, `zenMode`, `hasSidebar`, `canToggleSidebar`, and `toggleSidebar()` mode transitions (`expanded` <-> `rail` on desktop, `mobileDrawerOpen` on mobile).
2. `status-bar-registry.test.ts`: verifies `registerStatusBarItem` upsert by `id`, `priority` sorting on `'left'` vs `'right'`, `when(ctx)` filtering, and scope cleanup (`onScopeDispose`).
3. `workbench-shell.test.ts`: mounts `WorkbenchShell` + parts: verifies DOM IDs (`#__operon_layout_scroll`, `#__operon_main_content`), `TitleBarPart` & `StatusBarPart` (`Button size="xs"`) rendering, GPU ghost-sash drag commit on `mouseup` + snap-close threshold, and mobile `<Sheet>` drawer toggle.

**Verify**: `pnpm exec vitest run packages/@core/ui-kit/vscode-layout` → all 3 test files pass.

---

### Step 5: Build Shell v2 Integration (`apps/shell/src/layouts/vscode/`) with Explicit Switch

Keep `apps/shell/src/layouts/basic.vue`, `packages/@core/ui-kit/layout-ui`, and `packages/effects/layouts` untouched; build `apps/shell/src/layouts/vscode/`:

1. Add `"@operon-core/vscode-layout": "workspace:*"` and `"@operon-core/menu-ui": "workspace:*"` to `apps/shell/package.json`.
2. `apps/shell/src/layouts/vscode/flag.ts`:
   - `export function isVscodeLayoutEnabled(): boolean` reading `localStorage.getItem('operon:layout-version') === 'v2' || import.meta.env.VITE_LAYOUT_VERSION === 'v2'`.
3. `apps/shell/src/layouts/vscode/titlebar-menubar.vue`:
   - Unified `Menubar` (`Menubar`, `MenubarMenu`, `MenubarTrigger`, `MenubarContent`) active on **both Web & Desktop**:
     - Every item inside `<MenubarGroup>`, option sets inside `<MenubarRadioGroup>` + `<MenubarRadioItem>`, booleans via `<MenubarCheckboxItem>`.
     - **`Operon`**: Version (`MenubarLabel`), Check Updates (`v-if="isDesktop"`), Lock Screen, Log Out.
     - **`Workspace`**: Command Palette (`Ctrl+Shift+P`), Workspaces (`/workspaces`), Refresh.
     - **`View`**: Appearance submenu (`MenubarSub` > `MenubarSubTrigger` + `MenubarSubContent` > `MenubarGroup` / `MenubarRadioGroup`) -> Theme (`Light` / `Dark` / `Auto`), Language (`en-US` / `vi-VN`), Primary Sidebar (`Ctrl+B`), Status Bar (`Show` / `Hide`), Fullscreen (`F11`), plus Zoom (`v-if="isDesktop"`).
     - **`Window`** (`v-if="isDesktop"`): Minimize, Maximize, Close.
4. `apps/shell/src/layouts/vscode/command-center.vue`:
   - Built strictly with `@operon-core/shadcn-ui`: `<Button variant="outline" size="xs" class="w-64 justify-between">` (or `h-7`), `<Search data-icon="inline-start" />` (`@lucide/vue`, no `size-*` class on icon), active workspace name (`truncate`), and `<KbdGroup><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup>`. Clicking opens workspace `<Popover>` (`<Command>` > `<CommandInput>`, `<CommandList>`, `<CommandEmpty>`, `<CommandGroup>` > `<CommandItem>`) or triggers Global Command Palette.
5. `apps/shell/src/layouts/vscode/workbench-user-menu.vue`:
   - Lightweight `h-7` trigger built with `@operon-core/shadcn-ui` `<DropdownMenu>` + `<Button variant="ghost" size="icon-xs">` + `<Avatar><AvatarImage /><AvatarFallback>...</AvatarFallback></Avatar>` + `<DropdownMenuContent>` with `<DropdownMenuGroup>` items (Profile, Docs, GitHub, Log Out), ensuring zero height overflow inside `h-9` TitleBar.
6. `apps/shell/src/layouts/vscode/use-shell-status-items.ts`:
   - Registers live StatusBar items via `useStatusBarItem`:
     - Left: `gateway-status` (from `useGatewayHeartbeat` — reactive icon, tone, tooltip, click triggers reconnect or opens `BackgroundTasksSheet`) and `background-tasks` count when `> 0`.
     - Right: `active-workspace` indicator & `app-version`.
   - Unit test in `apps/shell/src/layouts/vscode/__tests__/shell-status-items.test.ts`.
7. `apps/shell/src/layouts/vscode/vscode-workbench-layout.vue`:
   - Composes `WorkbenchShell`, `TitleBarPart`, `SidebarPart`, `EditorAreaPart`, `StatusBarPart` from `@operon-core/vscode-layout`:
     - Top (`TitleBarPart`): `OperonLogo` (`@operon-core/shadcn-ui`), `titlebar-menubar.vue`, `command-center.vue`, `ToggleSidebar` `<Button variant="ghost" size="icon-xs">`, `Notification` (imported read-only from `@operon/layouts` with `<template #trigger><Button variant="ghost" size="icon-xs">...</Button></template>`), `workbench-user-menu.vue`, and `WindowControls` (`#/layouts/widgets/window-controls.vue`) when `isDesktop`.
     - Left Sidebar (`SidebarPart`): reuses `@operon-core/menu-ui`'s `<Menu>` driven by `useAccessStore().accessMenus` (preserving hierarchical routes, `lucide:*` icons, active highlighting, and collapsed tooltips without rewriting recursive menu code).
     - Main & Extras (`EditorAreaPart` + `#extra`): `<RouterView />`, `<ShellToolDialogs />`, `<BackgroundTasksSheet />`, `<GatewayAuthDialog />`, `LockScreen` (`@operon/layouts`), `<OperonBackTop />` (`@operon-core/shadcn-ui`).
8. Routing & Shell Switch:
   - `apps/shell/src/layouts/index.ts`: keep exported name `BasicLayout`:
     ```ts
     const BasicLayout = () =>
       isVscodeLayoutEnabled()
         ? import('./vscode/vscode-workbench-layout.vue')
         : import('./basic.vue');
     ```
   - `apps/shell/src/router/routes/core.ts`: change `const BasicLayout = () => import('#/layouts/basic.vue');` on line 8 to `import { BasicLayout } from '#/layouts';` so root routes follow `isVscodeLayoutEnabled()`.
   - `apps/shell/src/app.vue`: when `isVscodeLayoutEnabled()` is `true`, skip legacy `<DesktopShell>` on layout routes; render a minimal standalone `WindowControls` top strip ONLY when `isDesktop && route.matched.some((r) => r.name === 'Welcome' || r.name === 'FallbackNotFound')` (explicitly matching only non-layout routes from `core.ts` so micro-app routes `/workspaces`, `/chat`, `/browsers`, `/tasks`, `/actions` never get a duplicate top bar).

**Verify**:

- `pnpm exec vsh lint --format` → exit 0
- `pnpm check:architecture && pnpm check:circular && pnpm check:dep` → zero violations & zero unused deps
- `pnpm run check:type-coverage && pnpm --filter @operon-core/vscode-layout --filter @operon/shell typecheck` → exit 0
- `pnpm exec vitest run packages/@core/ui-kit/vscode-layout apps/shell` → all pass

---

## Test plan

- **Unit tests** (modeled after `packages/@core/ui-kit/layout-ui/src/__tests__/operon-layout-modern.test.ts`):
  - `packages/@core/ui-kit/vscode-layout/src/__tests__/workbench-context.test.ts`
  - `packages/@core/ui-kit/vscode-layout/src/__tests__/status-bar-registry.test.ts`
  - `packages/@core/ui-kit/vscode-layout/src/__tests__/workbench-shell.test.ts`
  - `apps/shell/src/layouts/vscode/__tests__/shell-status-items.test.ts`
- **Verification command**: `pnpm exec vitest run packages/@core/ui-kit/vscode-layout apps/shell` → all suites pass.

## Done criteria

- [ ] `@operon-core/layout-ui` and `packages/effects/layouts` have zero modifications (`git diff packages/@core/ui-kit/layout-ui packages/effects/layouts` is empty).
- [ ] `packages/@core/ui-kit/vscode-layout` builds (`tsdown`), passes `vue-tsc --noEmit`, and passes `pnpm run check:type-coverage`.
- [ ] `pnpm lint`, `pnpm check:architecture`, `pnpm check:circular`, and `pnpm check:dep` pass with zero new issues.
- [ ] All unit tests in `packages/@core/ui-kit/vscode-layout` and `apps/shell` pass.
- [ ] `plans/README.md` status row for `012` updated to `DONE`.

## STOP conditions

Stop and report back (do not improvise) if:

1. Replacing `apps/shell/src/router/routes/core.ts:8` direct import causes circular import errors during `vite build` or `pnpm check:circular`.
2. Importing `#/adapter/desktop` or `#/store` into `packages/@core/ui-kit/vscode-layout` is ever needed — STOP; UI primitives under `packages/@core/` must stay platform agnostic and receive app bindings from `apps/shell/src/layouts/vscode/`.
3. A step's verification (`vue-tsc`, `vitest`, `vsh lint`, `vsh check-dep`) fails twice after a targeted fix attempt.

## Maintenance notes

- Once v2 (`localStorage.setItem('operon:layout-version', 'v2')` or `VITE_LAYOUT_VERSION=v2`) is validated in browser & Tauri Desktop, switching the default return value of `isVscodeLayoutEnabled()` to `true` flips the entire shell safely, and legacy v1 packages (`@operon-core/layout-ui`, `@operon/layouts`) can be retired in a dedicated cleanup plan.
- Micro-apps (`@operon/chat`, `@operon/workspaces`, `@operon/browsers`, `@operon/tasks`, `@operon/actions`) can declare `@operon-core/vscode-layout` in their own `package.json` when ready to call `useStatusBarItem(...)` for module-specific Status Bar icons.
