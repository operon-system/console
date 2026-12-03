import type { WorkerNodeRegion, WorkerNodeRow, WorkerNodeTier } from './types';

const NODE_PREFIXES = [
  'Stealth Edge',
  'Crawler Pool',
  'Sandbox Node',
  'Headless Worker',
  'Session Relay',
  'Proxy Bridge',
  'Cookie Vault',
  'Fingerprint Guard',
] as const;

const REGIONS: WorkerNodeRegion[] = ['ap-southeast', 'eu-west', 'us-east'];

const TIERS: WorkerNodeTier[] = ['enterprise', 'pro', 'starter'];

function formatTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function generateWorkerNodes(count: number): WorkerNodeRow[] {
  const baseMs = Date.UTC(2026, 11, 3, 8, 0, 0);
  const rows: WorkerNodeRow[] = [];

  for (let i = 0; i < count; i += 1) {
    const prefix = NODE_PREFIXES[i % NODE_PREFIXES.length] ?? 'Worker Node';
    const region = REGIONS[i % REGIONS.length] ?? 'us-east';
    const tier = TIERS[i % TIERS.length] ?? 'pro';
    const stamp = new Date(baseMs + i * 60_000);

    rows.push({
      concurrency: ((i * 3) % 32) + 2,
      enabled: i % 4 !== 2,
      id: `node-${String(i + 1).padStart(4, '0')}`,
      name: `${prefix} #${String(i + 1).padStart(4, '0')}`,
      region,
      tier,
      updatedAt: formatTimestamp(stamp),
    });
  }

  return rows;
}

export interface WorkerNodesQuery {
  keyword?: string;
  page: number;
  pageSize: number;
  regionFilters?: string[];
  tierFilters?: string[];
}

export interface WorkerNodesResult {
  facetCounts: Record<string, Map<string, number>>;
  items: WorkerNodeRow[];
  total: number;
}

function buildFacetMap<T extends string>(
  rows: WorkerNodeRow[],
  getter: (row: WorkerNodeRow) => T,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = getter(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function cloneRow(row: WorkerNodeRow): WorkerNodeRow {
  return {
    concurrency: row.concurrency,
    enabled: row.enabled,
    id: row.id,
    name: row.name,
    region: row.region,
    tier: row.tier,
    updatedAt: row.updatedAt,
  };
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createWorkerNodesMockApi(options?: {
  delayMs?: number;
  initialSize?: number;
}) {
  const latency = options?.delayMs ?? 90;
  let store: WorkerNodeRow[] = generateWorkerNodes(
    options?.initialSize ?? 5000,
  );

  return {
    async deleteBatch(ids: string[]): Promise<void> {
      await delay(latency);
      const idSet = new Set(ids);
      store = store.filter((item) => !idSet.has(item.id));
    },

    async deleteRow(id: string): Promise<void> {
      await delay(latency);
      store = store.filter((item) => item.id !== id);
    },

    async fetchNodes(query: WorkerNodesQuery): Promise<WorkerNodesResult> {
      await delay(latency);
      const keyword = (query.keyword ?? '').trim().toLowerCase();
      const tierSet = new Set(query.tierFilters);
      const regionSet = new Set(query.regionFilters);

      const filtered = store.filter((item) => {
        const matchesKeyword =
          !keyword ||
          item.name.toLowerCase().includes(keyword) ||
          item.id.toLowerCase().includes(keyword) ||
          item.region.toLowerCase().includes(keyword);
        const matchesTier = tierSet.size === 0 || tierSet.has(item.tier);
        const matchesRegion =
          regionSet.size === 0 || regionSet.has(item.region);
        return matchesKeyword && matchesTier && matchesRegion;
      });

      const start = Math.max(0, (query.page - 1) * query.pageSize);
      return {
        facetCounts: {
          region: buildFacetMap(store, (row) => row.region),
          tier: buildFacetMap(store, (row) => row.tier),
        },
        items: filtered
          .slice(start, start + query.pageSize)
          .map((item) => cloneRow(item)),
        total: filtered.length,
      };
    },

    async saveBatch(rows: WorkerNodeRow[]): Promise<WorkerNodeRow[]> {
      await delay(latency);
      const now = formatTimestamp(new Date());
      const byId = new Map(
        rows.map((row) => [row.id, { ...cloneRow(row), updatedAt: now }]),
      );

      store = store.map((item) => byId.get(item.id) ?? item);
      return [...byId.values()].map((item) => cloneRow(item));
    },

    async saveRow(row: WorkerNodeRow): Promise<WorkerNodeRow> {
      await delay(latency);
      const updated: WorkerNodeRow = {
        ...cloneRow(row),
        updatedAt: formatTimestamp(new Date()),
      };
      store = store.map((item) => (item.id === updated.id ? updated : item));
      return cloneRow(updated);
    },
  };
}
