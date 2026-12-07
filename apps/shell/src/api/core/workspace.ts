import type { WorkspacePlan, WorkspaceStatus } from '@operon/constants';
import type {
  DeleteWorkspaceResponse,
  WorkspaceRecord as SdkWorkspaceRecord,
} from '@operon/sdk';

import {
  STORAGE_KEYS,
  WORKSPACE_PLAN,
  WORKSPACE_STATUS,
} from '@operon/constants';
import { createKernelDaemonClient, KernelApiError } from '@operon/kernel';

import { localDaemonFetch } from '#/kernel/local-daemon-fetch';

export { WORKSPACE_PLAN, WORKSPACE_STATUS };
export type { WorkspacePlan, WorkspaceStatus };

export interface Workspace {
  avatar_url: null | string;
  created_at: string;
  created_by: null | string;
  id: string;
  metadata?: {
    plan?: string | WorkspacePlan;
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
  plan?: string;
  slug: string;
}

export interface UpdateWorkspaceInput {
  metadata?: Record<string, any>;
  name?: string;
  plan?: string;
  slug?: string;
  status?: WorkspaceStatus;
}

export interface WorkspaceSyncResult {
  activeWorkspaceId: string;
  items: Workspace[];
  offline: boolean;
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

export const LOCAL_DEFAULT_WORKSPACE_ID = 'local-default';
const ACTIVE_WORKSPACE_KEY = STORAGE_KEYS.ACTIVE_WORKSPACE_ID;
const LEGACY_LOCAL_WORKSPACES_KEY = 'operon:local-workspaces';

export function getActiveWorkspaceId(): string {
  return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || '';
}

export function setActiveWorkspaceId(workspaceId: string) {
  localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
}

export function createDefaultLocalWorkspace(): Workspace {
  const now = new Date().toISOString();
  return {
    avatar_url: null,
    created_at: now,
    created_by: 'local',
    id: LOCAL_DEFAULT_WORKSPACE_ID,
    metadata: { plan: 'local' },
    name: 'Local Workspace',
    slug: 'local',
    status: WORKSPACE_STATUS.ACTIVE,
    updated_at: now,
  };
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
    metadata: { plan: record.plan || 'local' },
    name: record.name,
    slug: record.slug,
    status,
    updated_at: record.updatedAt,
  };
}

function toSdkRecord(ws: Workspace): SdkWorkspaceRecord {
  const now = new Date().toISOString();
  return {
    avatarUrl: ws.avatar_url ?? null,
    createdAt: ws.created_at || now,
    createdBy: ws.created_by ?? 'local',
    id: ws.id,
    name: ws.name,
    plan: String(ws.metadata?.plan || 'local'),
    slug: ws.slug,
    status: ws.status || WORKSPACE_STATUS.ACTIVE,
    updatedAt: ws.updated_at || now,
  };
}

function createSilentDaemonClient() {
  return createKernelDaemonClient({
    daemonPort: 8765,
    localDaemonFetch: (endpoint, options) =>
      localDaemonFetch(endpoint, { ...options, silent: true }),
  });
}

function readLegacyLocalWorkspaces(): Workspace[] {
  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_WORKSPACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Workspace[];
    return Array.isArray(parsed)
      ? parsed.filter((w) => w && typeof w.id === 'string' && w.name)
      : [];
  } catch {
    return [];
  }
}

function clearLegacyLocalWorkspaces() {
  try {
    localStorage.removeItem(LEGACY_LOCAL_WORKSPACES_KEY);
  } catch {
    // ignore storage errors
  }
}

function isDaemonUnavailableError(error: unknown): boolean {
  if (error instanceof KernelApiError) {
    return error.status === 0 || error.status === 401;
  }
  return error instanceof TypeError;
}

function rethrowDaemonError(error: unknown): never {
  if (error instanceof KernelApiError && error.status === 0) {
    throw new Error('Start the local Operon daemon to manage workspaces.');
  }
  throw error;
}

async function syncFromDaemonBackend(): Promise<WorkspaceSyncResult> {
  try {
    const client = createSilentDaemonClient().system.workspaces;
    const legacy = readLegacyLocalWorkspaces();
    const response =
      legacy.length > 0
        ? await client.migrate({
            activeWorkspaceId: getActiveWorkspaceId() || undefined,
            workspaces: legacy.map((ws) => toSdkRecord(ws)),
          })
        : await client.list();

    if (legacy.length > 0) {
      clearLegacyLocalWorkspaces();
    }

    const items = Array.isArray(response?.items)
      ? response.items.map((item) => fromSdkRecord(item))
      : [];
    const activeId =
      response?.activeWorkspaceId || items[0]?.id || LOCAL_DEFAULT_WORKSPACE_ID;

    setActiveWorkspaceId(activeId);
    return {
      activeWorkspaceId: activeId,
      items: items.length > 0 ? items : [createDefaultLocalWorkspace()],
      offline: false,
    };
  } catch (error) {
    if (!isDaemonUnavailableError(error)) {
      throw error;
    }
    setActiveWorkspaceId(LOCAL_DEFAULT_WORKSPACE_ID);
    return {
      activeWorkspaceId: LOCAL_DEFAULT_WORKSPACE_ID,
      items: [createDefaultLocalWorkspace()],
      offline: true,
    };
  }
}

export const daemonWorkspaceBackend: WorkspaceBackend = {
  async list(): Promise<Workspace[]> {
    const result = await syncFromDaemonBackend();
    return result.items;
  },

  async sync(): Promise<WorkspaceSyncResult> {
    return await syncFromDaemonBackend();
  },

  async create(data: CreateWorkspaceInput): Promise<Workspace> {
    try {
      const created = await createSilentDaemonClient().system.workspaces.create(
        {
          name: data.name,
          plan: data.plan || 'local',
          slug: data.slug,
        },
      );
      return fromSdkRecord(created);
    } catch (error) {
      rethrowDaemonError(error);
    }
  },

  async update(id: string, data: UpdateWorkspaceInput): Promise<Workspace> {
    try {
      const updated = await createSilentDaemonClient().system.workspaces.update(
        id,
        {
          name: data.name,
          plan: data.plan,
          slug: data.slug,
          status: data.status,
        },
      );
      return fromSdkRecord(updated);
    } catch (error) {
      rethrowDaemonError(error);
    }
  },

  async delete(id: string): Promise<DeleteWorkspaceResponse> {
    try {
      return await createSilentDaemonClient().system.workspaces.remove(id);
    } catch (error) {
      rethrowDaemonError(error);
    }
  },

  async switchWorkspace(id: string): Promise<Workspace> {
    try {
      const res =
        await createSilentDaemonClient().system.workspaces.switchWorkspace(id);
      setActiveWorkspaceId(res.activeWorkspaceId);
      return fromSdkRecord(res.workspace);
    } catch (error) {
      rethrowDaemonError(error);
    }
  },
};

let activeBackend: WorkspaceBackend = daemonWorkspaceBackend;

export function setWorkspaceBackend(backend: WorkspaceBackend): void {
  activeBackend = backend;
}

export function getWorkspaceBackend(): WorkspaceBackend {
  return activeBackend;
}

export async function syncWorkspacesWithDaemon(): Promise<WorkspaceSyncResult> {
  if (activeBackend.sync) {
    return await activeBackend.sync();
  }
  const items = await activeBackend.list();
  return {
    activeWorkspaceId:
      getActiveWorkspaceId() || items[0]?.id || LOCAL_DEFAULT_WORKSPACE_ID,
    items,
    offline: false,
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

export async function switchWorkspaceRemote(
  id: string,
): Promise<null | Workspace> {
  if (activeBackend.switchWorkspace) {
    return await activeBackend.switchWorkspace(id);
  }
  setActiveWorkspaceId(id);
  return null;
}
