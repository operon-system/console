export type WorkerNodeRegion = 'ap-southeast' | 'eu-west' | 'us-east';

export type WorkerNodeTier = 'enterprise' | 'pro' | 'starter';

export interface WorkerNodeRow {
  concurrency: number;
  enabled: boolean;
  id: string;
  name: string;
  region: WorkerNodeRegion;
  tier: WorkerNodeTier;
  updatedAt: string;
}
