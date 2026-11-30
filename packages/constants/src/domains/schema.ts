/**
 * Canonical PostgREST / Supabase Database Schemas
 */
export const SUPABASE_SCHEMA = {
  OPERON: 'operon',
  PUBLIC: 'public',
  SECRETS: 'secrets',
} as const;

export type SupabaseSchema =
  (typeof SUPABASE_SCHEMA)[keyof typeof SUPABASE_SCHEMA];

export const SUPABASE_SCHEMA_VALUES = Object.values(
  SUPABASE_SCHEMA,
) as readonly SupabaseSchema[];

/**
 * Canonical Plugin IDs (matching supabase/migrations and public.system_plugins.id)
 */
export const CANONICAL_PLUGINS = {
  IDENTITY: 'identity',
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
  AUTH_BANNER_MODE: 'operon:auth-banner-mode',
  GUEST_ORDERS: 'OPERON_GUEST_ORDERS',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
