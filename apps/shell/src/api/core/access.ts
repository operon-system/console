import { CANONICAL_PLUGIN_IDS } from '@operon/constants';

export interface EffectiveAccess {
  isSuperadmin: boolean;
  permissions: string[];
  workspacePermissions: Record<string, string[]>;
}

/**
 * Resets cached access state.
 */
export function clearAccessCache(): void {}

/**
 * Retrieves effective local operator access permissions.
 */
export async function getEffectiveAccess(): Promise<EffectiveAccess> {
  return {
    isSuperadmin: false,
    permissions: ['local_operator'],
    workspacePermissions: {},
  };
}

/**
 * Retrieves installed local plugin IDs.
 */
export async function listInstalledPlugins(): Promise<string[]> {
  return [...CANONICAL_PLUGIN_IDS];
}
