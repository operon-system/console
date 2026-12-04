import type { WorkspacePlan, WorkspaceStatus } from '@operon/constants';

import {
  STORAGE_KEYS,
  WORKSPACE_PLAN,
  WORKSPACE_STATUS,
} from '@operon/constants';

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

/**
 * Open-Closed storage port for Workspaces.
 * Phase 1 uses LocalWorkspaceBackend (device-local storage);
 * Phase 2 can inject a remote backend via setWorkspaceBackend() without modifying stores or UI.
 */
export interface WorkspaceBackend {
  list(): Promise<Workspace[]>;
  create(data: CreateWorkspaceInput): Promise<Workspace>;
  update(
    id: string,
    data: UpdateWorkspaceInput,
    existing: Workspace,
  ): Promise<Workspace>;
  delete(id: string): Promise<void>;
}

export const LOCAL_DEFAULT_WORKSPACE_ID = 'local-default';
const ACTIVE_WORKSPACE_KEY = STORAGE_KEYS.ACTIVE_WORKSPACE_ID;
const LOCAL_WORKSPACES_KEY = 'operon:local-workspaces';

export function getActiveWorkspaceId(): string {
  return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || '';
}

export function setActiveWorkspaceId(workspaceId: string) {
  localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
}

function createDefaultLocalWorkspace(): Workspace {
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

function readLocalWorkspaces(): Workspace[] {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Workspace[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback to default local workspace
  }
  const initial = [createDefaultLocalWorkspace()];
  writeLocalWorkspaces(initial);
  return initial;
}

function writeLocalWorkspaces(list: Workspace[]): void {
  try {
    localStorage.setItem(LOCAL_WORKSPACES_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export const localWorkspaceBackend: WorkspaceBackend = {
  async list(): Promise<Workspace[]> {
    return readLocalWorkspaces();
  },

  async create(data: CreateWorkspaceInput): Promise<Workspace> {
    const now = new Date().toISOString();
    const created: Workspace = {
      avatar_url: null,
      created_at: now,
      created_by: 'local',
      id: `local-${crypto.randomUUID().slice(0, 8)}`,
      metadata: { plan: data.plan || 'local' },
      name: data.name,
      slug: data.slug,
      status: WORKSPACE_STATUS.ACTIVE,
      updated_at: now,
    };
    const next = [created, ...readLocalWorkspaces()];
    writeLocalWorkspaces(next);
    return created;
  },

  async update(
    id: string,
    data: UpdateWorkspaceInput,
    existing: Workspace,
  ): Promise<Workspace> {
    const updated: Workspace = {
      ...existing,
      metadata: {
        ...existing.metadata,
        ...(data.plan ? { plan: data.plan } : {}),
      },
      name: data.name ?? existing.name,
      slug: data.slug ?? existing.slug,
      status: data.status ?? existing.status,
      updated_at: new Date().toISOString(),
    };
    const next = readLocalWorkspaces().map((item) =>
      item.id === id ? updated : item,
    );
    writeLocalWorkspaces(next);
    return updated;
  },

  async delete(id: string): Promise<void> {
    const next = readLocalWorkspaces().filter((item) => item.id !== id);
    writeLocalWorkspaces(next);
  },
};

let activeBackend: WorkspaceBackend = localWorkspaceBackend;

export function setWorkspaceBackend(backend: WorkspaceBackend): void {
  activeBackend = backend;
}

export function getWorkspaceBackend(): WorkspaceBackend {
  return activeBackend;
}

export async function listWorkspaces(): Promise<Workspace[]> {
  return activeBackend.list();
}

export async function createWorkspace(
  data: CreateWorkspaceInput,
): Promise<Workspace> {
  return activeBackend.create(data);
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
  return activeBackend.update(id, data, base);
}

export async function deleteWorkspace(id: string): Promise<void> {
  await activeBackend.delete(id);
}
