import type { KernelApiContext } from '@operon/kernel';

import type { Task, TaskDraft } from '../tasks/data/schema';

import { createDaemonEndpointFetch, createOperonClient } from '@operon/sdk';

export interface LinkedBrowserOption {
  id: string;
  isOnline: boolean;
  name: string;
  workspaceId: string;
}

export function createTasksApi(api: KernelApiContext) {
  const client = createOperonClient({
    baseUrl: `http://127.0.0.1:${api.daemonPort}`,
    fetch: createDaemonEndpointFetch(api.localDaemonFetch),
  });

  return {
    batchDelete: (ids: string[]) => client.tasks.batchDelete(ids),

    bulkUpdate: (
      ids: string[],
      patch: Partial<
        Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
      >,
    ) => client.tasks.bulkUpdate({ ids, ...patch }),

    create: (input: TaskDraft & { workspaceId?: string }): Promise<Task> =>
      client.tasks.create(input),

    list: (workspaceId?: string): Promise<Task[]> =>
      client.tasks.list(workspaceId),

    listBrowsers: (workspaceId?: string): Promise<LinkedBrowserOption[]> =>
      client.browsers.list({ scope: 'workspace', workspaceId }),

    patch: (id: string, patch: Partial<TaskDraft>): Promise<Task> =>
      client.tasks.patch(id, patch),
  };
}
