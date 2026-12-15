import { getGatewayStatus } from '@operon/kernel';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getRealAnalyticsData } from '../analytics';
import { listSystemPlugins } from '../system';
import { listWorkspaces } from '../workspace';

vi.mock('@operon/kernel', () => ({
  getGatewayStatus: vi.fn(),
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

  it('reports degraded system status when one endpoint rejects and unreachable gateway when down', async () => {
    vi.mocked(getGatewayStatus).mockReturnValue('unreachable');
    vi.mocked(listWorkspaces).mockResolvedValue([]);
    vi.mocked(listSystemPlugins).mockRejectedValue(new Error('network error'));

    const result = await getRealAnalyticsData(8765);
    expect(result.system.status).toBe('degraded');
    expect(result.gateway.status).toBe('unreachable');
  });

  it('reports stopped system status when all endpoints reject and ready when gateway healthy', async () => {
    vi.mocked(getGatewayStatus).mockReturnValue('healthy');
    vi.mocked(listWorkspaces).mockRejectedValue(new Error('timeout'));
    vi.mocked(listSystemPlugins).mockRejectedValue(new Error('timeout'));

    const result = await getRealAnalyticsData(9911);
    expect(result.system.status).toBe('stopped');
    expect(result.gateway).toEqual({ loopbackPort: 9911, status: 'ready' });
  });
});
