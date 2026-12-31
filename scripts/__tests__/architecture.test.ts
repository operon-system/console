import { describe, expect, it } from 'vitest';

// @ts-expect-error The checker is a native Node ESM script.
import {
  importSpecifiers,
  violatesBoundary,
  violatesExternalBoundary,
} from '../check-architecture.mjs';

describe('application boundaries', () => {
  it('blocks cross-app and shared-to-app imports on either platform', () => {
    expect(
      violatesBoundary('apps/system/src/view.ts', 'apps/workbench/src/api.ts'),
    ).toBe(true);
    expect(
      violatesBoundary(
        String.raw`apps\system\src\view.ts`,
        String.raw`apps\workspaces\src`,
      ),
    ).toBe(true);
    expect(
      violatesBoundary('packages/utils/src/index.ts', 'apps/workbench'),
    ).toBe(true);
    expect(
      violatesBoundary('apps/workbench/src/router.ts', 'apps/system'),
    ).toBe(false);
    expect(violatesBoundary('apps/system/src/view.ts', 'packages/kernel')).toBe(
      false,
    );
    expect(
      violatesBoundary('apps/system/src/view.ts', 'apps/system/src/store.ts'),
    ).toBe(false);
  });

  it('blocks @operon-core runtime imports from packages/* and kernel imports from effects/*', () => {
    expect(
      violatesBoundary(
        'packages/@core/ui-kit/shadcn-ui/src/index.ts',
        'packages/constants',
      ),
    ).toBe(true);
    expect(
      violatesBoundary(
        'packages/@core/ui-kit/shadcn-ui/src/index.ts',
        'packages/kernel',
      ),
    ).toBe(true);
    expect(
      violatesBoundary(
        'packages/@core/ui-kit/shadcn-ui/src/index.ts',
        'packages/@core/base/shared',
      ),
    ).toBe(false);
    expect(
      violatesBoundary(
        'packages/@core/base/design/vite.config.ts',
        'internal/vite-config',
      ),
    ).toBe(false);
    expect(
      violatesBoundary(
        'packages/kernel/src/tokens.ts',
        'packages/effects/common-ui',
      ),
    ).toBe(true);
    expect(
      violatesBoundary(
        'packages/effects/common-ui/src/index.ts',
        'packages/kernel',
      ),
    ).toBe(false);
  });

  it('restricts @tauri-apps/* imports and dependencies to apps/workbench/*', () => {
    expect(
      violatesExternalBoundary(
        'apps/browsers/src/bootstrap.ts',
        '@tauri-apps/api/core',
      ),
    ).toBe(true);
    expect(
      violatesExternalBoundary(
        'apps/quiz/package.json',
        '@tauri-apps/plugin-notification',
      ),
    ).toBe(true);
    expect(
      violatesExternalBoundary(
        'packages/kernel/src/web-gateway-token.ts',
        '@tauri-apps/api/core',
      ),
    ).toBe(true);
    expect(
      violatesExternalBoundary(
        'apps/workbench/src/kernel/gateway-token.ts',
        '@tauri-apps/api/core',
      ),
    ).toBe(false);
    expect(
      violatesExternalBoundary(
        'apps/workbench/package.json',
        '@tauri-apps/api',
      ),
    ).toBe(false);
  });

  it('finds imports after generic TypeScript arrow functions', () => {
    expect(
      importSpecifiers(
        'const identity = <T>(value: T) => value; import("@operon/workbench");',
        'module.ts',
      ),
    ).toEqual(['@operon/workbench']);
  });

  it('finds imports, re-exports, dynamic imports and import types inside Vue scripts', () => {
    const source = `<script setup lang="ts">
      import { api } from '../../workbench/src/api';
      export { item } from '@operon/workspaces';
      const view = () => import('@operon/workbench');
      type Host = import('@operon/workbench').Host;
      const value = require('@operon/system');
    </script><template><p>import('@operon/ignored')</p></template>`;
    expect(importSpecifiers(source, 'view.vue')).toEqual([
      '../../workbench/src/api',
      '@operon/workspaces',
      '@operon/workbench',
      '@operon/workbench',
      '@operon/system',
    ]);
  });
});
