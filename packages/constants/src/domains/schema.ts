/**
 * Canonical Plugin IDs
 */
export const CANONICAL_PLUGINS = {
  OPERON: 'operon',
  VAULT: 'vault',
} as const;

export type CanonicalPluginId =
  (typeof CANONICAL_PLUGINS)[keyof typeof CANONICAL_PLUGINS];

export const CANONICAL_PLUGIN_IDS = Object.values(
  CANONICAL_PLUGINS,
) as readonly CanonicalPluginId[];

/**
 * Canonical Browser LocalStorage Keys for Admin
 */
export const STORAGE_KEYS = {
  ACTIVE_WORKSPACE_ID: 'OPERON_ACTIVE_WORKSPACE_ID',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
