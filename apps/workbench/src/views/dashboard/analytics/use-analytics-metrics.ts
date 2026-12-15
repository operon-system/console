import type { RealAnalyticsData } from '#/api';

import { computed, onMounted, ref } from 'vue';

import { isNetworkUnreachableError } from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { getRealAnalyticsData } from '#/api';
import { $t } from '#/locales';
import { captureError } from '#/utils/error-handler';

const INITIAL_ANALYTICS_DATA: RealAnalyticsData = {
  gateway: { loopbackPort: 8765, status: 'ready' },
  plugins: { coreCount: 0, items: [], moduleCount: 0, total: 0 },
  system: {
    edgeProvider: 'Local Loopback Gateway',
    latencyMs: 20,
    status: 'healthy',
  },
  workspaces: {
    activeCount: 0,
    growth: [],
    items: [],
    total: 0,
  },
};

function toPercent(part: number, total: number): number {
  return Math.round((part / (total || 1)) * 100);
}

/**
 * Encapsulates analytics telemetry fetching and derived chart/percentage transforms (SRP).
 */
export function useAnalyticsMetrics() {
  const loading = ref(true);
  const analyticsData = ref<RealAnalyticsData>(
    structuredClone(INITIAL_ANALYTICS_DATA),
  );

  const totalPlugins = computed(
    () =>
      analyticsData.value.plugins.coreCount +
        analyticsData.value.plugins.moduleCount || 1,
  );

  const corePluginPercent = computed(() =>
    toPercent(analyticsData.value.plugins.coreCount, totalPlugins.value),
  );
  const modulePluginPercent = computed(() =>
    toPercent(analyticsData.value.plugins.moduleCount, totalPlugins.value),
  );

  async function loadAnalytics() {
    loading.value = true;
    try {
      analyticsData.value = await getRealAnalyticsData();
    } catch (error: any) {
      captureError(error, { action: 'loadAnalytics', view: 'Analytics' });
      const msg = typeof error?.message === 'string' ? error.message : '';
      if (!isNetworkUnreachableError(error)) {
        toast.error(msg || $t('common.error'));
      }
    } finally {
      loading.value = false;
    }
  }

  onMounted(() => {
    void loadAnalytics();
  });

  return {
    analyticsData,
    corePluginPercent,
    loadAnalytics,
    loading,
    modulePluginPercent,
  };
}
