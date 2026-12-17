/**
 * Checks whether the v2 VS Code workbench shell layout is active (defaults to v2 unless pinned to v1).
 */
export function isVscodeLayoutEnabled(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      const override = localStorage.getItem('operon:layout-version');
      if (override === 'v1') return false;
      if (override === 'v2') return true;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return import.meta.env.VITE_LAYOUT_VERSION !== 'v1';
}
