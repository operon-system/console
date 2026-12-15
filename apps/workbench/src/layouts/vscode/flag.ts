/**
 * Checks whether the v2 VS Code workbench shell layout is active.
 */
export function isVscodeLayoutEnabled(): boolean {
  try {
    if (
      typeof localStorage !== 'undefined' &&
      localStorage.getItem('operon:layout-version') === 'v2'
    ) {
      return true;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return import.meta.env.VITE_LAYOUT_VERSION === 'v2';
}
