import { getDaemonStatus } from '@operon/kernel';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getRealAnalyticsData } from '../analytics';
import { listSystemPlugins } from '../system';
import { listWorkspaces } from '../workspace';

vi.mock('@operon/kernel', () => ({
  getDaemonStatus: vi.fn(),
}));

vi.mock('../system', () => ({
  listSystemPlugins: vi.fn(),
}));

vi.mock('../workspace', () => ({
  listWorkspaces: vi.fn(),
}));

describe('getRealAnalyticsData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports degraded system status when one endpoint rejects and offline daemon when down', async () => {
    vi.mocked(getDaemonStatus).mockReturnValue('offline');
    vi.mocked(listWorkspaces).mockResolvedValue([]);
    vi.mocked(listSystemPlugins).mockRejectedValue(new Error('network error'));

    const result = await getRealAnalyticsData(8765);
    expect(result.system.status).toBe('degraded');
    expect(result.daemon.status).toBe('offline');
  });

  it('reports offline system status when all endpoints reject and ready when daemon healthy', async () => {
    vi.mocked(getDaemonStatus).mockReturnValue('healthy');
    vi.mocked(listWorkspaces).mockRejectedValue(new Error('timeout'));
    vi.mocked(listSystemPlugins).mockRejectedValue(new Error('timeout'));

    const result = await getRealAnalyticsData(9911);
    expect(result.system.status).toBe('offline');
    expect(result.daemon).toEqual({ loopbackPort: 9911, status: 'ready' });
  });
});
