# Release lifecycle & CI/CD

GitHub Releases stores immutable binaries; the `release-state` branch stores the release registry, audit log, and channel `latest.json` feeds.

## Sources of truth

- `release/version.json`: product version (`pnpm release:version 5.8.1` syncs root, shell, Tauri, and Cargo manifests).
- `subsystem.json`: pinned `operon-system/operon` commit.
- `release/config.json`: repo, platforms, Rust toolchain, retention.
- `release-state/registry.json`: published tags, hashes, status (`active` / `revoked` / `archived`), channel pointers, audit history.

## CI/CD workflows

Automated push/tag builds run centrally in parent repository `operon-system/operon` (`.github/workflows/console-*.yml`). Inside `console/.github/workflows/`, there are **6** workflows (reused via `workflow_call` or triggered manually via `workflow_dispatch`):

| Workflow | Trigger (in `console/`) | Role |
| --- | --- | --- |
| `quality.yml` | `pull_request`, `workflow_call`, `workflow_dispatch` | Reusable `Frontend quality` gate (`pnpm release:check`, checks, lint, unit tests) |
| `preview-build.yml` | `pull_request` (same-repo), `workflow_dispatch` | Unsigned portable `.zip` preview (7d) |
| `deploy-pages.yml` | `workflow_dispatch` | Manual fallback (primary deploy on `main` runs in `operon/.github/workflows/console-deploy-pages.yml`) |
| `release.yml` | `workflow_dispatch` | Manual fallback (primary nightly/beta/stable release runs in `operon/.github/workflows/console-release.yml`) |
| `release-prepare.yml` | `workflow_dispatch` | Manual fallback (primary runs in `operon/.github/workflows/console-release-prepare.yml`) |
| `release-manage.yml` | `workflow_dispatch`, `schedule` (Sun 04:17 UTC `prune`) | Channel `promote`, `revoke`, `reconcile`, and nightly `prune` (primary schedule/dispatch also mirrored in `operon/.github/workflows/console-release-manage.yml`) |

### 1. PR & Post-Merge (`main`) Flow

```mermaid
flowchart LR
  PR["Pull Request -> main"] --> Q_PR["Quality (quality.yml)<br/>Required status check"]
  PR --> PREV["Desktop preview (preview-build.yml)<br/>Unsigned portable .zip (7d)"]

  Q_PR -- "Checks pass -> Merge" --> MAIN["Push / Merge -> main"]

  MAIN --> F1_Q["Flow 1: Release -> Job 1: Quality<br/>(reusable quality.yml gate)"]
  MAIN --> F2["Flow 2: Dependabot Updates<br/>Rebases open dependency PRs"]

  F1_Q --> F1_B["Job 2: Signed Windows x64<br/>Checkout console + operon<br/>Build & Minisign nightly.RUN.ATTEMPT"]
  F1_B --> F1_P["Job 3: Publish immutable release<br/>GitHub Releases + release-state/nightly"]
```

### 2. Beta & Stable Release Flow

```mermaid
flowchart LR
  PREP["Manual Dispatch:<br/>Prepare product release"] --> PR_VER["Creates Version PR<br/>+ dispatches Quality"]
  PR_VER --> MERGE_VER["Review & Merge -> main"]
  MERGE_VER --> TAG["Push Tag<br/>console-vX.Y.Z or console-vX.Y.Z-beta.N"]

  TAG --> REL_Q["Release -> Job 1: Quality"]
  REL_Q --> REL_B["Job 2: Signed Windows x64<br/>env: release-build"]
  REL_B --> GATE{"Channel?"}

  GATE -- "beta" --> PUB_BETA["Job 3: Publish (release-prerelease)<br/>Advances updates/beta/latest.json"]
  GATE -- "stable (Admin Approval)" --> PUB_STABLE["Job 3: Publish (release-stable)<br/>Advances updates/stable/latest.json"]
```

### 3. Release Governance Flow (`release-manage.yml`)

```mermaid
flowchart LR
  MANUAL["Manual Dispatch<br/>(promote | revoke | reconcile | prune)"] --> MGR["Manage releases<br/>env: release-management"]
  CRON["Weekly Cron<br/>(Sun 04:17 UTC -> prune)"] --> MGR

  MGR --> REG["Branch: release-state<br/>registry.json + channel latest.json"]
  MGR --> ASSETS["GitHub Releases<br/>Metadata / Latest flag / Nightly retention"]
```

## Creating a beta or stable release

1. Run **Prepare product release** (`release-prepare.yml`) with `5.8.1` or `5.9.0-beta.1`, then merge the generated PR once checks pass.
2. Tag the merged `main` commit (must match `release/version.json`; never re-tag an existing version):
   ```sh
   git fetch origin main && git tag console-v5.8.1 origin/main && git spush origin console-v5.8.1
   ```
3. Approve `release-stable` in GitHub Actions for stable tags.

## Artifact contract & feeds

Every release publishes immutable assets verified by SHA-256 and Ed25519 Minisign (against Tauri's public key, with SemVer bound in trusted comments):

- `Operon-VERSION-windows-x86_64-setup.exe` + `.sig`
- `Operon-VERSION-windows-x86_64-portable.zip`
- `release-manifest.json`, `latest.json`, `checksums.sha256`

Channel feeds (`https://raw.githubusercontent.com/operon-system/operon/release-state/updates/<channel>/latest.json`): `stable`, `beta`, `nightly`.

## Channel operations & repo bootstrap

- **Manage releases** (`release-manage.yml`):
  - `promote`: advance a channel to an existing tag (no downgrades; no prereleases on `stable`).
  - `revoke`: clear channel pointers and mark release revoked (requires `reason`; ship a higher patch to update installed clients).
  - `reconcile`: register an already-published GitHub release after a state-branch failure.
  - `prune`: keep $\ge 14$ nightlies and 30 days of builds; `stable`, `beta`, and active channel targets are never pruned.
- **One-time repo setup** (idempotent): `node scripts/release/configure-github.mjs --apply`
  - Required secrets: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, plus variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Local updater simulation

Test Minisign signing, feed serving (`http://127.0.0.1:4567/latest.json`), and signature verification locally without CI or production keys:

```sh
pnpm updater:simulate                                # Generate, serve, and self-verify in one run
pnpm updater:simulate --server-only --apply-config   # Patch tauri.conf.json temporarily & serve for pnpm dev:desktop (Ctrl+C restores)
```

Options: `--port <4567>`, `--version <5.9.0>`, `--apply-config`, `--server-only`, `--dry-run`.
