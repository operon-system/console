import { preferencesManager } from '@operon/preferences';

import { describe, expect, it } from 'vitest';

import { overridesPreferences } from '#/preferences';

const CANONICAL_WIDGET_POSITIONS = new Set([
  'header-left',
  'header-right',
  'none',
  'sidebar-header',
  'user-dropdown',
]);

describe('shell widget preferences contract', () => {
  it('aligns shell widget.order 1-to-1 with defaultPreferences and uses valid positions', () => {
    const defaultKeys = new Set(
      preferencesManager.getInitialPreferences().widget.order,
    );
    const shellOrder = [...(overridesPreferences.widget?.order ?? [])];

    expect(new Set(shellOrder)).toEqual(defaultKeys);
    expect(shellOrder.length).toBe(defaultKeys.size);
    expect(shellOrder).not.toContain('tenantSelector');

    const positionEntries = Object.entries(
      overridesPreferences.widget ?? {},
    ).filter(([key]) => key.endsWith('ButtonPosition'));
    expect(positionEntries.length).toBeGreaterThan(0);
    for (const [, val] of positionEntries) {
      expect(CANONICAL_WIDGET_POSITIONS.has(String(val))).toBe(true);
    }
  });
});
