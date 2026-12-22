import type { Router } from 'vue-router';

import type { KernelContext, KernelWorkspaceRecord } from '@operon/kernel';

import type { Workspace } from '#/api/core/workspace';

import { reactive } from 'vue';

import { registerGatewayTokenResolver } from '@operon/kernel';
import { useAccessStore, useUserStore } from '@operon/stores';

import { getActiveWorkspaceId, getCurrentUser, updateUserProfile } from '#/api';
import { useNotificationStore } from '#/store/notification';
import { useWorkspaceStore } from '#/store/workspace';

import { getGatewayToken } from './gateway-token';
import { localGatewayFetch } from './local-gateway-fetch';

/**
 * Creates the real Host Kernel Context wired into Desktop's runtime.
 */
export function createHostKernel(router?: Router): KernelContext {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const notificationStore = useNotificationStore();
  const workspaceStore = useWorkspaceStore();

  const auth = reactive({
    get accessToken() {
      return accessStore.accessToken || null;
    },
    get isSuperadmin() {
      return userStore.userRoles?.includes('superadmin') ?? false;
    },
    get roles() {
      return userStore.userRoles?.length
        ? userStore.userRoles
        : ['local_operator'];
    },
    get workspaceId() {
      return workspaceStore.activeWorkspaceId || getActiveWorkspaceId() || null;
    },
    get userId() {
      return userStore.userInfo?.userId || 'local-operator';
    },
    get username() {
      return userStore.userInfo?.username || 'operator';
    },
  });

  const gatewayPort = 8765;
  registerGatewayTokenResolver(getGatewayToken);
  void getGatewayToken();

  const api = {
    gatewayPort,
    localGatewayFetch: <T = unknown>(
      endpoint: string,
      options?: Parameters<KernelContext['api']['localGatewayFetch']>[1],
    ) => localGatewayFetch<T>(endpoint, options, gatewayPort),
  };

  const events = {
    navigate: (path: string) => {
      if (router) {
        void router.push(path);
      }
    },
    notify: (
      type: 'error' | 'info' | 'success' | 'warning',
      message: string,
    ) => {
      void notificationStore.push({
        channels:
          type === 'error' || type === 'warning'
            ? ['in-app', 'toast']
            : ['in-app'],
        severity: type,
        title: message,
      });
    },
  };

  const notifications = {
    getPermission: () => notificationStore.getPermission(),
    get platform() {
      return notificationStore.platform;
    },
    push: async (payload: Parameters<typeof notificationStore.push>[0]) => {
      await notificationStore.push(payload);
    },
    requestPermission: () => notificationStore.requestPermission(),
  };

  function mapWorkspaceToKernelRecord(t: Workspace): KernelWorkspaceRecord {
    return {
      avatarUrl: t.avatar_url ?? null,
      createdAt: t.created_at,
      createdBy: t.created_by ?? null,
      id: t.id,
      isDefault: Boolean(t.is_default),
      metadata: t.metadata,
      name: t.name,
      slug: t.slug,
      status: t.status,
      updatedAt: t.updated_at,
    };
  }

  const workspace = reactive({
    get activeId() {
      return workspaceStore.activeWorkspaceId || getActiveWorkspaceId() || '';
    },
    get activeName() {
      return workspaceStore.activeWorkspace?.name || null;
    },
    get activeSlug() {
      return workspaceStore.activeWorkspace?.slug || null;
    },
    createWorkspace: async (input: { name: string; slug: string }) => {
      const created = await workspaceStore.createWorkspace(input);
      return mapWorkspaceToKernelRecord(created);
    },
    deleteWorkspace: async (id: string) => {
      await workspaceStore.deleteWorkspace(id);
    },
    get isLoading() {
      return workspaceStore.isLoading;
    },
    get items() {
      return workspaceStore.workspaces.map((t) =>
        mapWorkspaceToKernelRecord(t),
      );
    },
    refresh: async (force?: boolean) => {
      const list = await workspaceStore.fetchWorkspaces(force);
      return list.map((t) => mapWorkspaceToKernelRecord(t));
    },
    switchWorkspace: (id: string) => {
      workspaceStore.setWorkspace(id);
    },
    updateWorkspace: async (
      id: string,
      patch: {
        name?: string;
        slug?: string;
        status?: 'active' | 'archived' | 'suspended';
      },
    ) => {
      const updated = await workspaceStore.updateWorkspace(id, patch);
      return mapWorkspaceToKernelRecord(updated);
    },
  });

  const account: KernelContext['account'] = {
    capabilities: {
      authForms: false,
      passwordChange: false,
      passwordReset: false,
      profileEdit: true,
    },
    get isAuthenticated() {
      return true;
    },
    getProfile: async () => {
      const res = await getCurrentUser();
      return {
        avatarUrl: res.avatar || '',
        bio: res.bio || '',
        email: res.email || '',
        fullName: res.realName || '',
        roles: res.roles ?? [],
        userId: res.userId || 'local-operator',
        username: res.username || 'operator',
      };
    },
    updateProfile: async (input) => {
      await updateUserProfile({
        avatar_url: input.avatarUrl,
        full_name: input.fullName,
        introduction: input.bio,
      });
      const current = userStore.userInfo;
      userStore.setUserInfo({
        avatar: input.avatarUrl ?? current?.avatar ?? '',
        bio: input.bio ?? current?.bio ?? '',
        desc: current?.desc ?? 'Local Operator',
        email: current?.email ?? '',
        homePath: current?.homePath ?? '',
        realName: input.fullName ?? current?.realName ?? '',
        roles: current?.roles ?? [],
        token: current?.token ?? '',
        userId: current?.userId ?? 'local-operator',
        username: current?.username ?? 'operator',
      });
    },
  };

  return {
    account,
    api,
    auth,
    events,
    notifications,
    workspace,
  };
}
