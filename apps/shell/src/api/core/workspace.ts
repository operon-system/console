import type { WorkspaceStatus } from '@operon/constants';
import type {
  DeleteWorkspaceResponse,
  WorkspaceRecord as SdkWorkspaceRecord,
} from '@operon/sdk';

import { STORAGE_KEYS, WORKSPACE_STATUS } from '@operon/constants';
import { createKernelGatewayClient, KernelApiError } from '@operon/kernel';

import { localGatewayFetch } from '#/kernel/local-gateway-fetch';

export { WORKSPACE_STATUS };
export type { WorkspaceStatus };

export interface Workspace {
  avatar_url: null | string;
  created_at: string;
  created_by: null | string;
  id: string;
  is_default?: boolean;
  metadata?: {
    region?: string;
    [key: string]: any;
  };
  name: string;
  slug: string;
  status: WorkspaceStatus;
  updated_at: string;
}

export interface CreateWorkspaceInput {
  name: string;
  slug: string;
}

export interface UpdateWorkspaceInput {
  metadata?: Record<string, any>;
  name?: string;
  slug?: string;
  status?: WorkspaceStatus;
}

export interface WorkspaceSyncResult {
  activeWorkspaceId: string;
  items: Workspace[];
  unreachable: boolean;
}

export interface WorkspaceBackend {
  create(data: CreateWorkspaceInput): Promise<Workspace>;
  delete(id: string): Promise<DeleteWorkspaceResponse | undefined>;
  list(): Promise<Workspace[]>;
  switchWorkspace?(id: string): Promise<Workspace>;
  sync?(): Promise<WorkspaceSyncResult>;
  update(
    id: string,
    data: UpdateWorkspaceInput,
    existing: Workspace,
  ): Promise<Workspace>;
}

const ACTIVE_WORKSPACE_KEY = STORAGE_KEYS.ACTIVE_WORKSPACE_ID;

export function getActiveWorkspaceId(): string {
  return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || '';
}

export function setActiveWorkspaceId(workspaceId: string) {
  if (!workspaceId) {
    localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
    return;
  }
  localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
}

function fromSdkRecord(record: SdkWorkspaceRecord): Workspace {
  const status: WorkspaceStatus =
    record.status === WORKSPACE_STATUS.ARCHIVED ||
    record.status === WORKSPACE_STATUS.SUSPENDED
      ? record.status
      : WORKSPACE_STATUS.ACTIVE;
  return {
    avatar_url: record.avatarUrl ?? null,
    created_at: record.createdAt,
    created_by: record.createdBy ?? 'local',
    id: record.id,
    is_default: Boolean(record.isDefault),
    name: record.name,
    slug: record.slug,
    status,
    updated_at: record.updatedAt,
  };
}

function createSilentGatewayClient() {
  return createKernelGatewayClient({
    gatewayPort: 8765,
    localGatewayFetch: (endpoint, options) =>
      localGatewayFetch(endpoint, { ...options, silent: true }),
  });
}

function isGatewayUnavailableError(error: unknown): boolean {
  if (error instanceof KernelApiError) {
    return error.status === 0 || error.status === 401;
  }
  return error instanceof TypeError;
}

function rethrowGatewayError(error: unknown): never {
  if (error instanceof KernelApiError && error.status === 0) {
    throw new Error('Start the local Operon gateway to manage workspaces.');
  }
  throw error;
}

async function syncFromGatewayBackend(): Promise<WorkspaceSyncResult> {
  try {
    const client = createSilentGatewayClient().system.workspaces;
    const response = await client.list();

    const items = Array.isArray(response?.items)
      ? response.items.map((item) => fromSdkRecord(item))
      : [];
    const activeId =
      response?.activeWorkspaceId ||
      items.find((item) => item.is_default)?.id ||
      items[0]?.id ||
      '';

    setActiveWorkspaceId(activeId);
    return {
      activeWorkspaceId: activeId,
      items,
      unreachable: false,
    };
  } catch (error) {
    if (!isGatewayUnavailableError(error)) {
      throw error;
    }
    setActiveWorkspaceId('');
    return {
      activeWorkspaceId: '',
      items: [],
      unreachable: true,
    };
  }
}

export const gatewayWorkspaceBackend: WorkspaceBackend = {
  async list(): Promise<Workspace[]> {
    const result = await syncFromGatewayBackend();
    return result.items;
  },

  async sync(): Promise<WorkspaceSyncResult> {
    return await syncFromGatewayBackend();
  },

  async create(data: CreateWorkspaceInput): Promise<Workspace> {
    try {
      const created = await createSilentGatewayClient().system.workspaces.create(
        {
          name: data.name,
          slug: data.slug,
        },
      );
      return fromSdkRecord(created);
    } catch (error) {
      rethrowGatewayError(error);
    }
  },

  async update(id: string, data: UpdateWorkspaceInput): Promise<Workspace> {
    try {
      const updated = await createSilentGatewayClient().system.workspaces.update(
        id,
        {
          name: data.name,
          slug: data.slug,
          status: data.status,
        },
      );
      return fromSdkRecord(updated);
    } catch (error) {
      rethrowGatewayError(error);
    }
  },

  async delete(id: string): Promise<DeleteWorkspaceResponse> {
    try {
      return await createSilentGatewayClient().system.workspaces.remove(id);
    } catch (error) {
      rethrowGatewayError(error);
    }
  },

  async switchWorkspace(id: string): Promise<Workspace> {
    try {
      const res =
        await createSilentGatewayClient().system.workspaces.switchWorkspace(id);
      setActiveWorkspaceId(res.activeWorkspaceId);
      return fromSdkRecord(res.workspace);
    } catch (error) {
      rethrowGatewayError(error);
    }
  },
};

let activeBackend: WorkspaceBackend = gatewayWorkspaceBackend;

export function setWorkspaceBackend(backend: WorkspaceBackend): void {
  activeBackend = backend;
}

export function getWorkspaceBackend(): WorkspaceBackend {
  return activeBackend;
}

export async function syncWorkspacesWithGateway(): Promise<WorkspaceSyncResult> {
  if (activeBackend.sync) {
    return await activeBackend.sync();
  }
  const items = await activeBackend.list();
  return {
    activeWorkspaceId:
      getActiveWorkspaceId() ||
      items.find((item) => item.is_default)?.id ||
      items[0]?.id ||
      '',
    items,
    unreachable: false,
  };
}

export async function listWorkspaces(): Promise<Workspace[]> {
  return await activeBackend.list();
}

export async function createWorkspace(
  data: CreateWorkspaceInput,
): Promise<Workspace> {
  return await activeBackend.create(data);
}

export async function updateWorkspace(
  id: string,
  data: UpdateWorkspaceInput,
  existing?: Workspace,
): Promise<Workspace> {
  let base = existing;
  if (!base) {
    const items = await activeBackend.list();
    base = items.find((item) => item.id === id);
  }
  if (!base) {
    throw new Error(`Workspace "${id}" not found`);
  }
  return await activeBackend.update(id, data, base);
}

export async function deleteWorkspace(
  id: string,
): Promise<DeleteWorkspaceResponse | undefined> {
  return await activeBackend.delete(id);
}

export async function switchLocalWorkspace(
  id: string,
): Promise<null | Workspace> {
  if (activeBackend.switchWorkspace) {
    return await activeBackend.switchWorkspace(id);
  }
  setActiveWorkspaceId(id);
  return null;
}
