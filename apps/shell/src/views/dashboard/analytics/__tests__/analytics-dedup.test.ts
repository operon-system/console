// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import AnalyticsView from '../index.vue';

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/analytics', query: {} }),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('@operon/locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('#/composables', () => ({
  useClipboard: () => ({
    copyToClipboard: vi.fn(),
    isCopied: () => false,
  }),
  useDateFormat: () => ({
    formatDate: (v: string) => v,
    formatDateOnly: (v: string) => v,
  }),
}));

vi.mock('#/api', () => ({
  getRealAnalyticsData: vi.fn().mockResolvedValue({
    gateway: { loopbackPort: 8765, status: 'ready' },
    plugins: { coreCount: 8, items: [], moduleCount: 4, total: 12 },
    system: {
      edgeProvider: 'Local Pages',
      latencyMs: 20,
      status: 'healthy',
    },
    workspaces: {
      activeCount: 3,
      growth: [],
      items: [],
      total: 3,
    },
  }),
}));

vi.mock('../growth-chart.vue', () => ({
  default: defineComponent({
    name: 'GrowthChartStub',
    setup() {
      return () => h('div', { 'data-testid': 'growth-chart-stub' });
    },
  }),
}));

vi.mock('../plugins-chart.vue', () => ({
  default: defineComponent({
    name: 'PluginsChartStub',
    setup() {
      return () => h('div', { 'data-testid': 'plugins-chart-stub' });
    },
  }),
}));

vi.mock('@operon-core/shadcn-ui', () => {
  const Stub = (name: string) =>
    defineComponent({
      name,
      setup(_props, { attrs, slots }) {
        return () => h('div', attrs, slots.default?.());
      },
    });
  return {
    Alert: Stub('Alert'),
    AlertDescription: Stub('AlertDescription'),
    AlertTitle: Stub('AlertTitle'),
    AreaChart: Stub('AreaChart'),
    Avatar: Stub('Avatar'),
    AvatarFallback: Stub('AvatarFallback'),
    Badge: Stub('Badge'),
    Button: Stub('Button'),
    Card: Stub('Card'),
    CardAction: Stub('CardAction'),
    CardContent: Stub('CardContent'),
    CardDescription: Stub('CardDescription'),
    CardFooter: Stub('CardFooter'),
    CardHeader: Stub('CardHeader'),
    CardTitle: Stub('CardTitle'),
    Progress: Stub('Progress'),
    Spinner: Stub('Spinner'),
    toast: {
      error: vi.fn(),
      success: vi.fn(),
    },
  };
});

describe('enterprise UI information deduplication (SPEC-ui-information-deduplication)', () => {
  it('renders 2-row Executive KPI cards in Analytics without duplicate adjacent numbers or chart echoes', async () => {
    const container = document.createElement('div');
    document.body.append(container);

    const app = createApp(AnalyticsView);
    app.mount(container);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const workspacesCard = container.querySelector(
      '[data-testid="kpi-card-workspaces"]',
    );
    expect(workspacesCard).not.toBeNull();

    // Primary total is 3, and status pill shows active label without repeating '3' when activeCount === total
    const totalEl = container.querySelector(
      '[data-testid="kpi-workspaces-total"]',
    );
    const statusEl = container.querySelector(
      '[data-testid="kpi-workspaces-status"]',
    );
    expect(totalEl?.textContent?.trim()).toBe('3');
    expect(statusEl?.textContent?.trim()).toBe(
      'page.analytics.active_workspaces',
    );

    // Does not echo paid plan labels inside Analytics
    expect(container.textContent).not.toContain('page.analytics.plan_pro');
    expect(container.textContent).not.toContain('page.analytics.plan_free');

    // Gateway card shows port :8765 as primary metric without repeating local gateway in Infrastructure Services
    const gatewayPortEl = container.querySelector(
      '[data-testid="kpi-gateway-port"]',
    );
    expect(gatewayPortEl?.textContent?.trim()).toContain('8765');
    expect(container.textContent).not.toContain(
      'page.analytics.desktop_gateway',
    );

    app.unmount();
    container.remove();
  });
});
