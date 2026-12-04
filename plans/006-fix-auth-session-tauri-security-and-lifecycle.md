# Plan 006: Fix Auth Session Flows, Lock-Screen Storage & Tauri Desktop Security

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report — do not improvise. When done, update the status row for this plan in `plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 4cd6415..HEAD -- apps/shell/src/store/auth.ts apps/shell/src/router/guard.ts apps/shell/src/api/core/auth.ts apps/shell/src/views/_core/authentication/ apps/shell/src/kernel/host-kernel.ts apps/shell/src/store/notification.ts apps/shell/src/app.vue apps/shell/src-tauri/ packages/stores/src/modules/access.ts` If any in-scope file changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `4cd6415`, 2026-12-03

## Why this matters

Several high-severity correctness, security, and lifecycle gaps currently live in the web/Tauri authentication boundary:

1. OAuth (`completeOAuthSession`) and desktop deep-link sign-ins skip `generateAccess()`, leaving `requiresCloud: true` routes absent until reload, while `handleSessionExpired()` never clears `userInfo`, `isAccessChecked`, or opens `AuthenticationLoginExpiredModal` (`guard.ts:154` aborts navigation silently).
2. `useAccessStore().lockScreen()` persists raw plaintext `lockScreenPassword` into browser storage (`DEV` unencrypted `localStorage`; `PROD` static key).
3. `DesktopBridge` passes `window.location.href` (rejected by `sanitizeRedirectPath`), runs raw `btoa` that throws on UTF-8 machine names, and leaks hidden `<iframe>` elements.
4. Tauri's `lib.rs` permits `javascript:`/`data:` schemes in `on_navigation`, enables `"withGlobalTauri": true` + release DevTools, writes unredacted URLs/errors to `~/.operon/logs/desktop.log`, and `tray.rs` emits `"trigger-check-update"` with zero listener and hardcoded Vietnamese `"Mở Admin"` / `"Admin Console"` labels.

Fixing these together closes real privilege, PII/secret leakage, session-recovery, and desktop IPC holes.

## Current state

- `apps/shell/src/store/auth.ts:48-93,110-120,193-199` — `completeOAuthSession` skips route/menu generation; `commitSessionTokens` skips clearing `refreshToken` when omitted (`if (refreshToken)`); `authLogin` defaults missing roles to `['superadmin']`; `handleSessionExpired` omits `userStore.setUserInfo(null)` / `accessStore.setIsAccessChecked(false)` / `accessStore.setLoginExpired(true)`:

```ts
    if (refreshToken) {
      accessStore.setRefreshToken(refreshToken);
    }
    ...
    const { accessibleMenus, accessibleRoutes } = await generateAccess({
      roles: userInfo?.roles || ['superadmin'],
      router,
      routes: accessRoutes,
    });
```

- `apps/shell/src/router/guard.ts:119-134,150-158` — manually checks `fromRedirect.startsWith('/')` instead of reusing `sanitizeRedirectPath` (already imported at line 17), and returns `false` silently when `handleSessionExpired()` returns `'modal'`.
- `apps/shell/src/api/core/auth.ts:100,131,197` — passes raw `email` into `captureError(..., { ..., email })`.
- `packages/stores/src/modules/access.ts:37,72-75,97-110` — persists plaintext `lockScreenPassword`. (Note: inspect unlock verification callers in `packages/effects/layouts/src/widgets/lock-screen/lock-screen.vue` and `apps/shell/src/layouts/basic.vue` before editing.)
- `apps/shell/src/views/_core/authentication/desktop-bridge.vue:112-115,160-163` & `desktop-protocol.ts:28-33`:

```ts
function goToLogin() {
  const currentUrl = encodeURIComponent(window.location.href);
  router.push(`/auth/login?redirect=${currentUrl}`);
}
function handleCopyTokenBundle() {
  const bundle = btoa(JSON.stringify(authPayload.value));
```

- `apps/shell/src-tauri/src/lib.rs:58-75,181-189`, `apps/shell/src-tauri/tauri.conf.json:13`, `apps/shell/src-tauri/Cargo.toml:16`, `apps/shell/src-tauri/src/tray.rs:8-36` — `on_navigation` logs raw `url.as_str()` and returns `true` for `"javascript"` and `"data"`; `withGlobalTauri: true`; `devtools` un-gated; tray emits unhandled `"trigger-check-update"` and shows `"Mở Admin"` / `"Admin Console"`.
- `apps/shell/src/kernel/host-kernel.ts:103`, `apps/shell/src/store/notification.ts:205-218`, `apps/shell/src/app.vue:112` — unconditional `res.json()`, missing `$reset()`, and discarded `initDesktopAuthHandling()` unlisten callback.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Typecheck | `pnpm run check:type` | exit 0, 42 packages pass |
| Lint | `pnpm run lint` | exit 0, 0 errors |
| Unit tests | `rtk bypass pnpm exec vitest run --dom apps/shell packages/stores` | all tests pass |
| Rust check | `pnpm run tauri:check` | `cargo check` exits 0 |

## Scope

**In scope**:

- `packages/stores/src/modules/access.ts`, lock-screen unlock verification caller (if checking `lockScreenPassword` directly), and lock-screen unit tests
- `apps/shell/src/store/auth.ts`, `apps/shell/src/router/guard.ts`, `apps/shell/src/api/core/auth.ts`
- `apps/shell/src/views/_core/authentication/desktop-bridge.vue`, `desktop-protocol.ts`
- `apps/shell/src/kernel/host-kernel.ts`, `apps/shell/src/store/notification.ts`, `apps/shell/src/app.vue`
- `apps/shell/src/adapter/desktop/index.ts`, `apps/shell/src/adapter/desktop/updater.ts` (wire `trigger-check-update` listener + redact log args)
- `apps/shell/src-tauri/Cargo.toml`, `apps/shell/src-tauri/tauri.conf.json`, `apps/shell/src-tauri/src/lib.rs`, `apps/shell/src-tauri/src/tray.rs`
- New/updated tests under `apps/shell/src/router/__tests__/`, `apps/shell/src/store/__tests__/`, `apps/shell/src/views/_core/authentication/__tests__/`, `packages/stores/src/modules/__tests__/`, and `apps/shell/src-tauri/src/lib.rs` `#[cfg(test)]`

**Out of scope**:

- `apps/shell/src-tauri/capabilities/default.json` permissions outside `devtools` / `withGlobalTauri` (do not broaden plugin capabilities)
- Rewriting `supabaseRequest` or OAuth provider config

## Git workflow

- Work on `main` (or short feature branch); commit locally with `git commit --no-verify` using `fix(shell,tauri): ...` style only after all checks pass. Do NOT push unless explicitly instructed.

## Steps

### Step 1: Harden `useAccessStore` lock-screen password hashing & lock-screen unlock callers

Grep `lockScreenPassword` across `console/` first to locate every consumer checking the unlock password (`packages/effects/layouts/src/widgets/lock-screen/` / `apps/shell/`). Add a small Web Crypto helper (`sha256` with random per-lock salt using `crypto.subtle.digest` with safe fallback if unavailable in Node/test non-HTTPS or synchronous caller cleanup), store `lockScreenPasswordHash?: { hash: string; salt: string }` (or salt:hash string) in `useAccessStore`, update `verifyLockScreenPassword(candidate: string): Promise<boolean>` and callers, and stop persisting plaintext passwords. **Verify**: `rtk bypass pnpm exec vitest run --dom packages/stores apps/shell` → exit 0.

### Step 2: Fix `useAuthStore`, `router/guard.ts`, and `api/core/auth.ts`

1. Extract shared `syncAccessRoutes(userInfo)` helper in `apps/shell/src/store/auth.ts` (calling `generateAccess({ roles: userInfo?.roles ?? [], router, routes: accessRoutes })`, `accessStore.setAccessMenus`, `accessStore.setAccessRoutes`, `accessStore.setIsAccessChecked(true)`) — remove `['superadmin']` fallback and invoke it in both `authLogin` and `completeOAuthSession`.
2. In `commitSessionTokens`, always call `accessStore.setRefreshToken(refreshToken ?? null)`.
3. In `handleSessionExpired()`, reset `userStore.setUserInfo(null)` and `accessStore.setIsAccessChecked(false)`, trigger `accessStore.setLoginExpired(true)` when cloud session died, and let `guard.ts:150-158` fall through to `bootstrapLocalOperatorSession` / `handleUnauthenticatedNavigation` (unless the target explicitly `requiresCloudAccess`, which prompts the login modal cleanly).
4. Replace manual `from.query.redirect` validation in `apps/shell/src/router/guard.ts:119-134` with `sanitizeRedirectPath(from.query.redirect, redirectPath)`.
5. Remove `email` from `errorContext` objects passed to `captureError` in `apps/shell/src/api/core/auth.ts:100,131,197`. **Verify**: `pnpm -F @operon/shell typecheck && rtk bypass pnpm exec vitest run --dom apps/shell/src/router/__tests__ apps/shell/src/api/core/__tests__` → exit 0.

### Step 3: Fix `DesktopBridge`, `localDaemonFetch`, notification store `$reset`, and `app.vue` listener cleanup

1. In `desktop-bridge.vue:112-115`, use `encodeURIComponent(route.fullPath)` in `goToLogin()`.
2. At `desktop-bridge.vue:160-163`, encode UTF-8 strings safely before `btoa` (`const bytes = new TextEncoder().encode(json); btoa(Array.from(bytes, (b) => String.fromCodePoint(b)).join(''))`).
3. In `desktop-protocol.ts:28-33`, remove the appended hidden `<iframe>` after a short timeout (`window.setTimeout(() => iframe.remove(), 2000)`).
4. In `apps/shell/src/kernel/host-kernel.ts:103` (and `packages/kernel/src/mock.ts:46`), return `undefined as T` when `res.status === 204` or response text is empty instead of unconditionally running `res.json()`.
5. Add `$reset()` clearing `items` and local storage in `apps/shell/src/store/notification.ts`.
6. Store and invoke the unlisten callback returned by `initDesktopAuthHandling()` inside `onBeforeUnmount` in `apps/shell/src/app.vue`. **Verify**: `pnpm -F @operon/shell typecheck && pnpm -F @operon/kernel typecheck` → exit 0.

### Step 4: Harden Tauri navigation/logging/devtools and fix tray events & labels

1. In `apps/shell/src-tauri/src/lib.rs`: reject `javascript` and `data` schemes in `on_navigation` (allow only `about` if `url.as_str() == "about:blank"`, plus `blob` and loopback/`tauri`/`asset`); strip query/fragment via `url.origin()` + `url.path()` before calling `log_to_file` (and gate `DEBUG` navigation logs behind `cfg!(debug_assertions)`); gate `toggle_devtools` and `open_devtools` registration behind `#[cfg(debug_assertions)]` (same for `"devtools"` feature in `Cargo.toml` if unused in release).
2. In `apps/shell/src-tauri/tauri.conf.json:13`, set `"withGlobalTauri": false`.
3. In `apps/shell/src/adapter/desktop/index.ts:147-162`, sanitize URL query/fragment/token strings via `sanitizeUrl` before forwarding to `append_log`, and guard DevTools shortcut calls gracefully when release build returns disabled.
4. In `apps/shell/src-tauri/src/tray.rs:8-20`, replace Vietnamese/"Admin" labels with `"Open Operon"`, `"Check for Updates..."`, `"Quit"`, tooltip `"Operon"`, and listen for `'trigger-check-update'` in `apps/shell/src/adapter/desktop/updater.ts` (calling `checkForUpdates(false)`) with proper cleanup. **Verify**: `pnpm run tauri:check` → exits 0 with 0 errors (skip cleanly ONLY if Rust toolchain is missing in environment and mark BLOCKED if so).

### Step 5: Add unit tests & run full check gate

Add unit tests covering Steps 1–4 (`useAuthStore` `completeOAuthSession` & `handleSessionExpired`, `resolvePostAuthRedirect` protocol-relative rejection, `DesktopBridge` UTF-8 bundle & login path, `localDaemonFetch` 204 response, `useAccessStore` lock-screen hash verify, and Rust `#[cfg(test)]` helper tests for `on_navigation` scheme & URL redaction). **Verify**: `pnpm run check:type && pnpm run lint && pnpm run test:unit` → exit 0, 0 failures.

## Test plan

- `apps/shell/src/store/__tests__/auth.test.ts` (create): tests `completeOAuthSession` invokes `generateAccess`, clears stale `refreshToken`, `authLogin` falls back to `[]` (never `superadmin`), `handleSessionExpired` clears `userInfo` & sets `loginExpired`.
- `apps/shell/src/router/__tests__/guard.test.ts` (create): tests `resolvePostAuthRedirect` rejects `//evil.com` & `/\evil.com`.
- `packages/stores/src/modules/__tests__/access.test.ts` (create): tests `lockScreen` hashes password & `verifyLockScreenPassword` validates without exposing raw password.
- `apps/shell/src-tauri/src/lib.rs` `#[cfg(test)]`: tests navigation scheme allowlist (`javascript:` / `data:` blocked, `http://127.0.0.1` / `tauri://` allowed) and log URL redaction strips `?code=` / `#access_token=`.

## Done criteria

- [ ] `pnpm run check:type` exits 0
- [ ] `pnpm run lint` exits 0
- [ ] `pnpm run tauri:check` exits 0
- [ ] `rtk bypass pnpm run test:unit` exits 0 with new auth/guard/access/bridge tests passing
- [ ] `git status` shows only in-scope files modified
- [ ] `plans/README.md` status row for `006` updated to `DONE`

## STOP conditions

- Any lock-screen consumer outside `apps/shell` and `packages/effects/layouts` requires synchronous access to plaintext `lockScreenPassword`.
- Tauri plugin updater or `@tauri-apps/api/event` behavior differs from `listen('trigger-check-update', ...)`.
- `cargo check` fails on missing Windows SDK / WebView2 toolchain in the execution environment (report exact error).

## Maintenance notes

- Any future OAuth provider or desktop deep-link handler MUST go through `completeOAuthSession` so `generateAccess` and `refreshToken` clearing stay consistent.
- Never log full URLs or unredacted query/fragment values in `on_navigation` or `console.error` bridges.
