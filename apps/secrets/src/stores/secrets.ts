import type { KernelApiContext } from '@operon/kernel';
import type {
  SecretOpResult,
  SecretRow,
  SecretStoreStatus,
  SetSecretRequest,
} from '@operon/sdk';

import { computed, ref } from 'vue';

import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

function tryUseKernel() {
  try {
    return useKernel();
  } catch {
    return null;
  }
}

export const useSecretsStore = defineStore('secrets:secrets', () => {
  const kernel = tryUseKernel();
  const gatewayApi: KernelApiContext | null =
    kernel?.api && typeof kernel.api.localGatewayFetch === 'function'
      ? kernel.api
      : null;
  const api = gatewayApi ? createKernelGatewayClient(gatewayApi) : null;

  const status = ref<null | SecretStoreStatus>(null);
  const items = ref<SecretRow[]>([]);
  const loading = ref(false);
  const errorMessage = ref<null | string>(null);

  const count = computed(() => status.value?.local_count ?? items.value.length);
  const storePath = computed(() => status.value?.store_path ?? '');

  async function fetchAll(): Promise<void> {
    if (!api) {
      status.value = null;
      items.value = [];
      errorMessage.value = 'Gateway client unavailable';
      return;
    }

    loading.value = true;
    errorMessage.value = null;
    try {
      const [storeStatus, credentialList] = await Promise.all([
        api.secrets.status(),
        api.secrets.credentials.list(),
      ]);
      status.value = storeStatus;
      items.value = Array.isArray(credentialList.local)
        ? credentialList.local
        : [];
    } catch (error) {
      errorMessage.value =
        error instanceof Error ? error.message : 'Failed to load secrets';
      throw error;
    } finally {
      loading.value = false;
    }
  }

  async function saveSecret(
    payload: SetSecretRequest,
  ): Promise<SecretOpResult> {
    if (!api) {
      throw new Error('Gateway client unavailable');
    }
    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      throw new Error('Secret name must not be empty');
    }
    const result = await api.secrets.credentials.set({
      name: trimmedName,
      value: payload.value,
    });
    await fetchAll();
    return result;
  }

  async function deleteSecret(name: string): Promise<SecretOpResult> {
    if (!api) {
      throw new Error('Gateway client unavailable');
    }
    const result = await api.secrets.credentials.remove(name);
    await fetchAll();
    return result;
  }

  return {
    count,
    deleteSecret,
    error: errorMessage,
    fetchAll,
    items,
    loading,
    saveSecret,
    status,
    storePath,
  };
});
