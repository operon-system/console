import type { Workspace, WorkspaceStatus } from '#/api/core/workspace';

import { computed, ref } from 'vue';

import { WORKSPACE_STATUS } from '@operon/constants';
import { KernelApiError, subscribeGatewayEvents } from '@operon/kernel';

import { defineStore } from 'pinia';

import * as workspaceApi from '#/api/core/workspace';
import { $t } from '#/locales';
import { useNotificationStore } from '#/store/notification';
import { captureError, setBugsinkTag } from '#/utils/bugsink';

function readOptionalApiFn<T>(key: string): null | T {
  if (!Object.hasOwn(workspaceApi, key)) {
    return null;
  }
  const fn = (workspaceApi as Record<string, unknown>)[key];
  return typeof fn === 'function' ? (fn as T) : null;
}

export interface WorkspacePatchInput {
  name?: string;
  slug?: string;
  status?: WorkspaceStatus;
}

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replaceAll(/[^\w\s-]/g, '')
    .replaceAll(/[\s_]+/g, '-')
    .replaceAll(/-+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
}

function formatWorkspaceError(error: unknown, fallback: string): Error {
  if (error instanceof KernelApiError && error.status === 0) {
    return new Error($t('page.workspace.gateway_required'));
  }
  if (error instanceof Error) {
    return error;
  }
  return new Error(fallback);
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const workspaces = ref<Workspace[]>([]);
  const activeWorkspaceId = ref<string>(workspaceApi.getActiveWorkspaceId());
  const isLoading = ref<boolean>(false);
  const isUnreachableFallback = ref<boolean>(false);

  let stopGatewaySse: (() => void) | null = null;
  let switchSeq = 0;

  const activeWorkspace = computed<null | Workspace>(() => {
    if (workspaces.value.length === 0) return null;
    return (
      workspaces.value.find((t) => t.id === activeWorkspaceId.value) ||
      workspaces.value[0] ||
      null
    );
  });

  function emitWorkspaceChanged(id: string, target?: Workspace) {
    setBugsinkTag('workspace_id', id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('opn:workspace-changed', {
          detail: { workspace: target, workspaceId: id },
        }),
      );
    }
  }

  function applyLocalActiveWorkspace(id: string) {
    activeWorkspaceId.value = id;
    workspaceApi.setActiveWorkspaceId(id);
    const target = workspaces.value.find((t) => t.id === id);
    emitWorkspaceChanged(id, target);
  }

  function ensureValidActiveWorkspace() {
    const currentActiveExists = workspaces.value.some(
      (t) =>
        t.id === activeWorkspaceId.value &&
        t.status === WORKSPACE_STATUS.ACTIVE,
    );
    if (!currentActiveExists && workspaces.value.length > 0) {
      const fallback =
        workspaces.value.find((t) => t.status === WORKSPACE_STATUS.ACTIVE) ||
        workspaces.value[0];
      if (fallback?.id) {
        applyLocalActiveWorkspace(fallback.id);
        return;
      }
    }
    if (activeWorkspaceId.value) {
      setBugsinkTag('workspace_id', activeWorkspaceId.value);
    }
  }

  async function fetchWorkspaces(force = false) {
    if (workspaces.value.length > 0 && !force && !isUnreachableFallback.value) {
      return workspaces.value;
    }
    try {
      isLoading.value = true;
      const prevActiveId = activeWorkspaceId.value;
      const syncFn = readOptionalApiFn<
        typeof workspaceApi.syncWorkspacesWithGateway
      >('syncWorkspacesWithGateway');
      if (syncFn) {
        const synced = await syncFn();
        workspaces.value = Array.isArray(synced.items) ? synced.items : [];
        isUnreachableFallback.value = Boolean(synced.unreachable);
        if (synced.activeWorkspaceId) {
          activeWorkspaceId.value = synced.activeWorkspaceId;
          workspaceApi.setActiveWorkspaceId(synced.activeWorkspaceId);
          if (synced.activeWorkspaceId !== prevActiveId) {
            emitWorkspaceChanged(
              synced.activeWorkspaceId,
              workspaces.value.find((t) => t.id === synced.activeWorkspaceId),
            );
          }
        } else if (synced.unreachable) {
          activeWorkspaceId.value = '';
          workspaceApi.setActiveWorkspaceId('');
          setBugsinkTag('workspace_id', null);
          if (prevActiveId) {
            emitWorkspaceChanged('');
          }
        }
      } else {
        const list = await workspaceApi.listWorkspaces();
        workspaces.value = Array.isArray(list) ? list : [];
        isUnreachableFallback.value = false;
      }
      ensureValidActiveWorkspace();
      return workspaces.value;
    } catch (error) {
      captureError(error, { action: 'fetchWorkspaces' });
      ensureValidActiveWorkspace();
      return workspaces.value;
    } finally {
      isLoading.value = false;
    }
  }

  function setWorkspace(id: string, notify = true) {
    if (activeWorkspaceId.value === id) return;
    const target = workspaces.value.find((t) => t.id === id);
    if (target && target.status !== WORKSPACE_STATUS.ACTIVE) {
      void useNotificationStore().push({
        channels: ['in-app', 'toast'],
        severity: 'error',
        title: $t('page.workspace.inactive_switch_blocked'),
      });
      return;
    }

    const previousId = activeWorkspaceId.value;
    applyLocalActiveWorkspace(id);

    if (notify && target) {
      void useNotificationStore().push({
        channels: ['in-app'],
        link: '/workspaces',
        severity: 'success',
        title: $t('page.workspace.switched_to', { name: target.name }),
      });
    }

    const switchFn = readOptionalApiFn<
      typeof workspaceApi.switchLocalWorkspace
    >('switchLocalWorkspace');
    if (switchFn) {
      const seq = ++switchSeq;
      void switchFn(id).catch((error) => {
        if (seq !== switchSeq) return;
        applyLocalActiveWorkspace(previousId);
        void useNotificationStore().push({
          channels: ['in-app', 'toast'],
          severity: 'error',
          title: formatWorkspaceError(error, $t('page.workspace.fetch_failed'))
            .message,
        });
      });
    }
  }

  async function applyGatewayWorkspaceSwitch(id: string) {
    if (!id) return;
    if (!workspaces.value.some((w) => w.id === id)) {
      await fetchWorkspaces(true);
    }
    if (activeWorkspaceId.value !== id) {
      applyLocalActiveWorkspace(id);
    }
  }

  function bindGatewaySync(gatewayPort = 8765) {
    if (stopGatewaySse || typeof fetch === 'undefined') return;
    stopGatewaySse = subscribeGatewayEvents(gatewayPort, {
      onEvent: (event) => {
        if (
          event.type === 'workspace_switched' &&
          typeof event.workspaceId === 'string'
        ) {
          void applyGatewayWorkspaceSwitch(event.workspaceId);
        } else if (event.type === 'workspace_changed') {
          void fetchWorkspaces(true);
        }
      },
      onOpen: () => {
        void fetchWorkspaces(true);
      },
    });
  }

  function unbindGatewaySync() {
    if (stopGatewaySse) {
      stopGatewaySse();
      stopGatewaySse = null;
    }
  }

  async function createWorkspace(data: { name: string; slug: string }) {
    const trimmedName = data.name.trim();
    const cleanSlug = normalizeSlug(data.slug || trimmedName);
    if (trimmedName.length < 2 || cleanSlug.length < 2) {
      throw new Error($t('page.workspace.invalid_slug'));
    }

    const duplicateSlug = workspaces.value.some(
      (t) => t.slug.toLowerCase() === cleanSlug.toLowerCase(),
    );
    if (duplicateSlug) {
      throw new Error($t('page.workspace.duplicate_slug'));
    }

    try {
      isLoading.value = true;
      const created = await workspaceApi.createWorkspace({
        name: trimmedName,
        slug: cleanSlug,
      });
      if (created?.id) {
        workspaces.value = [
          created,
          ...workspaces.value.filter((t) => t.id !== created.id),
        ];
        isUnreachableFallback.value = false;
        setWorkspace(created.id, false);
      }
      return created;
    } catch (error) {
      throw formatWorkspaceError(error, $t('page.workspace.create_failed'));
    } finally {
      isLoading.value = false;
    }
  }

  async function updateWorkspace(id: string, patch: WorkspacePatchInput) {
    const existing = workspaces.value.find((t) => t.id === id);
    if (!existing) {
      throw new Error($t('page.workspace.not_found'));
    }
    if (existing.is_default) {
      throw new Error($t('page.workspace.cannot_edit_default'));
    }

    const nextName =
      patch.name === undefined ? existing.name : patch.name.trim();
    const nextSlug =
      patch.slug === undefined ? existing.slug : normalizeSlug(patch.slug);
    if (nextName.length < 2 || nextSlug.length < 2) {
      throw new Error($t('page.workspace.invalid_slug'));
    }

    const duplicateSlug = workspaces.value.some(
      (t) => t.id !== id && t.slug.toLowerCase() === nextSlug.toLowerCase(),
    );
    if (duplicateSlug) {
      throw new Error($t('page.workspace.duplicate_slug'));
    }

    try {
      isLoading.value = true;
      const updated = await workspaceApi.updateWorkspace(
        id,
        {
          metadata: existing.metadata,
          name: nextName,
          slug: nextSlug,
          status: patch.status,
        },
        existing,
      );
      workspaces.value = workspaces.value.map((t) =>
        t.id === id ? updated : t,
      );
      if (
        id === activeWorkspaceId.value &&
        updated.status !== WORKSPACE_STATUS.ACTIVE
      ) {
        ensureValidActiveWorkspace();
      }
      return updated;
    } catch (error) {
      throw formatWorkspaceError(error, $t('page.workspace.update_failed'));
    } finally {
      isLoading.value = false;
    }
  }

  async function deleteWorkspace(id: string) {
    const existing = workspaces.value.find((t) => t.id === id);
    if (!existing) {
      throw new Error($t('page.workspace.not_found'));
    }
    if (existing.is_default) {
      throw new Error($t('page.workspace.cannot_delete_default'));
    }

    if (workspaces.value.length <= 1) {
      throw new Error($t('page.workspace.cannot_delete_last'));
    }

    let deletedResponse: Awaited<
      ReturnType<typeof workspaceApi.deleteWorkspace>
    >;
    try {
      isLoading.value = true;
      deletedResponse = await workspaceApi.deleteWorkspace(id);
    } catch (error) {
      throw formatWorkspaceError(error, $t('page.workspace.delete_failed'));
    } finally {
      isLoading.value = false;
    }

    const next = workspaces.value.filter((t) => t.id !== id);
    workspaces.value = next;

    const nextActiveFromGateway =
      deletedResponse &&
      typeof deletedResponse === 'object' &&
      'activeWorkspaceId' in deletedResponse
        ? deletedResponse.activeWorkspaceId
        : '';

    if (activeWorkspaceId.value === id) {
      const fallback =
        next.find((t) => t.id === nextActiveFromGateway) ||
        next.find((t) => t.status === WORKSPACE_STATUS.ACTIVE) ||
        next[0];
      if (fallback) {
        applyLocalActiveWorkspace(fallback.id);
      }
    }
  }

  function $reset() {
    unbindGatewaySync();
    workspaces.value = [];
    activeWorkspaceId.value = '';
    isUnreachableFallback.value = false;
    setBugsinkTag('workspace_id', null);
    isLoading.value = false;
  }

  return {
    $reset,
    activeWorkspace,
    activeWorkspaceId,
    applyGatewayWorkspaceSwitch,
    bindGatewaySync,
    createWorkspace,
    deleteWorkspace,
    fetchWorkspaces,
    isLoading,
    isUnreachableFallback,
    setWorkspace,
    unbindGatewaySync,
    updateWorkspace,
    workspaces,
  };
});
