import type { KernelApiContext } from '@operon/kernel';
import type {
  AccessTokenRecord,
  CreateAccessTokenRequest,
  CreateAccessTokenResponse,
  DeleteAccessTokenResponse,
} from '@operon/sdk';

import { computed, ref } from 'vue';

import { createKernelDaemonClient, useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

function tryUseKernel() {
  try {
    return useKernel();
  } catch {
    return null;
  }
}

export const useAccessTokensStore = defineStore('access-tokens:tokens', () => {
  const kernel = tryUseKernel();
  const daemonApi: KernelApiContext | null =
    kernel?.api && typeof kernel.api.localDaemonFetch === 'function'
      ? kernel.api
      : null;
  const api = daemonApi ? createKernelDaemonClient(daemonApi) : null;

  const items = ref<AccessTokenRecord[]>([]);
  const loading = ref(false);
  const errorMessage = ref<null | string>(null);

  const stats = computed(() => {
    let active = 0;
    let revoked = 0;
    let expired = 0;
    for (const item of items.value) {
      if (item.status === 'active') active += 1;
      else if (item.status === 'revoked') revoked += 1;
      else expired += 1;
    }
    return {
      active,
      expired,
      inactive: revoked + expired,
      revoked,
      total: items.value.length,
    };
  });

  async function fetchAll(): Promise<void> {
    if (!api) {
      items.value = [];
      errorMessage.value = 'Daemon client unavailable';
      return;
    }

    loading.value = true;
    errorMessage.value = null;
    try {
      const response = await api.accessTokens.list();
      items.value = Array.isArray(response.items) ? response.items : [];
    } catch (error) {
      errorMessage.value =
        error instanceof Error
          ? error.message
          : 'Failed to load access tokens';
      throw error;
    } finally {
      loading.value = false;
    }
  }

  async function createToken(
    payload: CreateAccessTokenRequest,
  ): Promise<CreateAccessTokenResponse> {
    if (!api) {
      throw new Error('Daemon client unavailable');
    }
    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      throw new Error('Access token name must not be empty');
    }
    const created = await api.accessTokens.create({
      expiresInDays: payload.expiresInDays,
      name: trimmedName,
    });
    await fetchAll();
    return created;
  }

  async function revokeToken(id: string): Promise<AccessTokenRecord> {
    if (!api) {
      throw new Error('Daemon client unavailable');
    }
    const updated = await api.accessTokens.revoke(id);
    await fetchAll();
    return updated;
  }

  async function deleteToken(id: string): Promise<DeleteAccessTokenResponse> {
    if (!api) {
      throw new Error('Daemon client unavailable');
    }
    const removed = await api.accessTokens.remove(id);
    await fetchAll();
    return removed;
  }

  return {
    createToken,
    deleteToken,
    error: errorMessage,
    fetchAll,
    items,
    loading,
    revokeToken,
    stats,
  };
});
