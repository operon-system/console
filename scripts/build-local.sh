#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== [1/5] Checking VPS Disk Space & Safety ==="
DISK_USAGE=$(df / --output=pcent | tail -1 | tr -dc '0-9')
echo "Current disk usage: ${DISK_USAGE}%"
if [ "$DISK_USAGE" -gt 85 ]; then
  echo "WARNING: Disk usage exceeds 85%. Cleaning temporary turbo caches..."
  rm -rf .turbo apps/workbench/.turbo
fi

echo "=== [2/5] Running Core Preferences Unit Tests ==="
pnpm test:unit packages/@core/preferences/__tests__/preferences.test.ts

echo "=== [3/5] Building @operon/workbench (Local Only) ==="
export NODE_OPTIONS="--max-old-space-size=3072"
if [ -d "apps/workbench/dist" ] && [ -f "apps/workbench/dist/index.html" ]; then
  rm -rf apps/workbench/dist.bak
  cp -a apps/workbench/dist apps/workbench/dist.bak
fi
trap 'if [ ! -f "apps/workbench/dist/index.html" ] && [ -d "apps/workbench/dist.bak" ]; then echo "Restoring previous dist backup to prevent Nginx 403..."; rm -rf apps/workbench/dist && mv apps/workbench/dist.bak apps/workbench/dist; fi' EXIT

pnpm exec turbo build --filter="@operon/workbench^..." --concurrency=1
pnpm --filter @operon/workbench run build
rm -rf apps/workbench/dist.bak

echo "=== [4/5] Writing Build Metadata to dist ==="
COMMIT_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
BUILD_TIME=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
TAILSCALE_URL="${TAILSCALE_URL:-}"
cat <<EOF > apps/workbench/dist/.build-meta.json
{
  "commit": "${COMMIT_HASH}",
  "buildTime": "${BUILD_TIME}",
  "mode": "local-production",
  "tailscaleHost": "${TAILSCALE_URL}"
}
EOF

echo "=== [5/5] Finalizing Local Build ==="
if [ "${1:-}" = "--reload-nginx" ]; then
  nginx -t -q && systemctl reload nginx
fi

echo ""
echo "============================================================"
echo "  LOCAL BUILD SUCCESSFUL! (Zero Git Push)"
echo "  - Commit: ${COMMIT_HASH}"
echo "  - Build Time: ${BUILD_TIME}"
if [ -n "${TAILSCALE_URL}" ]; then
  echo "  - Tailscale URL: ${TAILSCALE_URL}"
fi
echo "  - Localhost URL: http://127.0.0.1/"
echo "============================================================"
