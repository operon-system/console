import type { KernelApiContext } from '@operon/kernel';
import type {
  CiLogsApiResponse,
  CiRunPayload,
  CiSuiteTarget,
} from '@operon/sdk';

import { createDaemonEndpointFetch, createOperonClient } from '@operon/sdk';

export type {
  CiCacheEntry,
  CiDeleteResponse,
  CiLogFileEntry,
  CiLogsApiResponse,
  CiRunHistoryItem,
  CiRunPayload,
  CiRunTriggerResponse,
  CiSuiteTarget,
  WorkflowCategory,
  WorkflowJobSchema,
  WorkflowSchema,
  WorkflowStepKind,
  WorkflowStepSchema,
} from '@operon/sdk';

export function createCiLogsApi(api: KernelApiContext) {
  const client = createOperonClient({
    baseUrl: `http://127.0.0.1:${api.daemonPort}`,
    fetch: createDaemonEndpointFetch(api.localDaemonFetch),
  });

  return {
    clearCiLogs: () => client.system.ciLogs.clear(),
    deleteCiLog: (runId: string) => client.system.ciLogs.delete(runId),
    fetchCiLogs: (includeContent = true): Promise<CiLogsApiResponse> =>
      client.system.ciLogs.list({ includeContent }),
    fetchCiRunById: (runId: string) => client.system.ciLogs.get(runId),
    triggerCiRun: (payload: CiRunPayload | CiSuiteTarget) => {
      const body = typeof payload === 'string' ? { suite: payload } : payload;
      return client.system.ciLogs.triggerRun(body);
    },
  };
}
