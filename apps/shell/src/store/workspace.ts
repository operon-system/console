import type { Workspace, WorkspaceStatus } from '#/api/core/workspace';

import { computed, ref } from 'vue';

import { WORKSPACE_STATUS } from '@operon/constants';
import { createKernelDaemonClient } from '@operon/kernel';

import { defineStore } from 'pinia';

import {
  createWorkspace as createWorkspaceRecord,
  deleteWorkspace as deleteWorkspaceRecord,
  getActiveWorkspaceId,
  listWorkspaces,
  LOCAL_DEFAULT_WORKSPACE_ID,
  setActiveWorkspaceId,
  updateWorkspace as updateWorkspaceRecord,
} from '#/api/core/workspace';
import { localDaemonFetch } from '#/kernel/local-daemon-fetch';
import { $t } from '#/locales';
import { useNotificationStore } from '#/store/notification';
import { captureError, setBugsinkTag } from '#/utils/bugsink';

export { LOCAL_DEFAULT_WORKSPACE_ID };

export interface WorkspacePatchInput {
  name?: string;
  plan?: string;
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

function createSilentDaemonClient() {
  return createKernelDaemonClient({
    daemonPort: 8765,
    localDaemonFetch: (endpoint, options) =>
      localDaemonFetch(endpoint, { ...options, silent: true }),
  });
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const workspaces = ref<Workspace[]>([]);
  const activeWorkspaceId = ref<string>(getActiveWorkspaceId());
  const isLoading = ref<boolean>(false);

  const activeWorkspace = computed<null | Workspace>(() => {
    if (workspaces.value.length === 0) return null;
    return (
      workspaces.value.find((t) => t.id === activeWorkspaceId.value) ||
      workspaces.value[0] ||
      null
    );
  });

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
        activeWorkspaceId.value = fallback.id;
        setActiveWorkspaceId(fallback.id);
      }
    }
    if (activeWorkspaceId.value) {
      setBugsinkTag('workspace_id', activeWorkspaceId.value);
    }
  }

  async function fetchWorkspaces(force = false) {
    if (workspaces.value.length > 0 && !force) {
      return workspaces.value;
    }
    try {
      isLoading.value = true;
      const list = await listWorkspaces();
      workspaces.value = Array.isArray(list) ? list : [];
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

    activeWorkspaceId.value = id;
    setActiveWorkspaceId(id);
    setBugsinkTag('workspace_id', id);

    if (notify && target) {
      void useNotificationStore().push({
        channels: ['in-app'],
        link: '/workspaces',
        severity: 'success',
        title: $t('page.workspace.switched_to', { name: target.name }),
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('opn:workspace-changed', {
          detail: { workspace: target, workspaceId: id },
        }),
      );
    }
  }

  async function createWorkspace(data: {
    name: string;
    plan?: string;
    slug: string;
  }) {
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
      const created = await createWorkspaceRecord({
        name: trimmedName,
        plan: data.plan || 'local',
        slug: cleanSlug,
      });
      if (created?.id) {
        workspaces.value = [created, ...workspaces.value];
        setWorkspace(created.id, false);
      }
      return created;
    } finally {
      isLoading.value = false;
    }
  }

  async function updateWorkspace(id: string, patch: WorkspacePatchInput) {
    const existing = workspaces.value.find((t) => t.id === id);
    if (!existing) {
      throw new Error($t('page.workspace.not_found'));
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
      const updated = await updateWorkspaceRecord(
        id,
        {
          metadata: existing.metadata,
          name: nextName,
          plan: patch.plan,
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
    } finally {
      isLoading.value = false;
    }
  }

  async function deleteWorkspace(id: string) {
    if (id === LOCAL_DEFAULT_WORKSPACE_ID) {
      throw new Error($t('page.workspace.cannot_delete_default'));
    }

    const existing = workspaces.value.find((t) => t.id === id);
    if (!existing) {
      throw new Error($t('page.workspace.not_found'));
    }

    if (workspaces.value.length <= 1) {
      throw new Error($t('page.workspace.cannot_delete_last'));
    }

    let ownedBrowserIds: string[] = [];
    let runningCount = 0;
    if (typeof fetch !== 'undefined') {
      try {
        const rows = await createSilentDaemonClient().browsers.list({
          scope: 'workspace',
          workspaceId: id,
        });
        if (Array.isArray(rows)) {
          runningCount = rows.filter((b) => b.isOnline).length;
          ownedBrowserIds = rows.map((b) => b.id).filter(Boolean);
        }
      } catch {
        // Daemon may be offline in web-only mode; ignore unreachable probe
      }
    }

    if (runningCount > 0) {
      throw new Error(
        $t('page.workspace.running_browsers_block', {
          count: runningCount,
        }),
      );
    }

    try {
      isLoading.value = true;
      await deleteWorkspaceRecord(id);
    } finally {
      isLoading.value = false;
    }

    const next = workspaces.value.filter((t) => t.id !== id);
    workspaces.value = next;

    if (activeWorkspaceId.value === id) {
      const fallback =
        next.find((t) => t.status === WORKSPACE_STATUS.ACTIVE) || next[0];
      if (fallback) {
        setWorkspace(fallback.id, false);
      }
    }

    if (ownedBrowserIds.length > 0 && typeof fetch !== 'undefined') {
      try {
        await createSilentDaemonClient().browsers.batchDelete({
          force: false,
          ids: ownedBrowserIds,
        });
      } catch {
        // Non-blocking if daemon went offline mid-request
      }
    }
  }

  function $reset() {
    workspaces.value = [];
    activeWorkspaceId.value = '';
    setBugsinkTag('workspace_id', null);
    isLoading.value = false;
  }

  return {
    $reset,
    activeWorkspace,
    activeWorkspaceId,
    createWorkspace,
    deleteWorkspace,
    fetchWorkspaces,
    isLoading,
    setWorkspace,
    updateWorkspace,
    workspaces,
  };
});
