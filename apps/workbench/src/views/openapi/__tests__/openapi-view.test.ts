// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import openApiRoutes from '#/router/routes/modules/openapi';

import OpenApiView from '../index.vue';

const { capturedConfigs, mockIsDark, mockIsHealthy } = vi.hoisted(() => ({
  capturedConfigs: [] as Array<Record<string, unknown>>,
  mockIsDark: { value: true },
  mockIsHealthy: { value: false },
}));

vi.mock('@scalar/api-reference', () => ({
  ApiReference: defineComponent({
    name: 'ApiReference',
    props: {
      configuration: {
        default: () => ({}),
        type: Object,
      },
    },
    setup(props) {
      capturedConfigs.push(props.configuration as Record<string, unknown>);
      return () =>
        h('div', {
          'data-dark': String(
            (props.configuration as Record<string, unknown>).darkMode,
          ),
          'data-testid': 'scalar-api-reference',
        });
    },
  }),
}));

vi.mock('@scalar/api-reference/style.css', () => ({}));

vi.mock('@operon/kernel', () => ({
  useGatewayHeartbeat: () => ({ isHealthy: mockIsHealthy }),
  useKernel: () => ({ api: { gatewayPort: 8765 } }),
}));

vi.mock('@operon/preferences', () => ({
  usePreferences: () => ({ isDark: ref(mockIsDark.value) }),
}));

vi.mock('#/kernel/gateway-token', () => ({
  getGatewayToken: vi.fn(async () => 'test-gateway-token'),
}));

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('@operon-core/shadcn-ui', () => ({
  Button: defineComponent({
    name: 'MockButton',
    setup(_, { slots }) {
      return () => h('button', slots.default?.());
    },
  }),
  Skeleton: defineComponent({
    name: 'MockSkeleton',
    setup() {
      return () => h('div', { 'data-testid': 'skeleton' });
    },
  }),
}));

async function flushRender(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

function mountView() {
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(OpenApiView);
  app.mount(container);
  return {
    container,
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}

describe('openApi route and scalar view', () => {
  beforeEach(() => {
    capturedConfigs.length = 0;
    mockIsDark.value = true;
    mockIsHealthy.value = false;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers OpenAPI sidebar route under operon plugin', () => {
    expect(openApiRoutes).toHaveLength(1);
    expect(openApiRoutes[0]?.path).toBe('/openapi');
    expect(openApiRoutes[0]?.meta?.plugin).toBe('operon');
    expect(openApiRoutes[0]?.meta?.icon).toBe('lucide:braces');
  });

  it('prefers live gateway spec and injects bearer token for loopback requests', async () => {
    const liveSpec = { info: { title: 'Live Gateway API' }, openapi: '3.1.0' };
    const fetchMock = vi.fn(async (input: string) => {
      expect(input).toBe('http://127.0.0.1:8765/api-docs/openapi.json');
      return Response.json(liveSpec, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const mounted = mountView();
    await flushRender();

    expect(
      mounted.container.querySelector('[data-testid="scalar-api-reference"]'),
    ).not.toBeNull();
    expect(
      mounted.container
        .querySelector('[data-testid="openapi-scrollport"]')
        ?.className.includes('overflow-y-auto'),
    ).toBe(true);
    expect(capturedConfigs[0]?.content).toEqual(liveSpec);
    expect(capturedConfigs[0]?.forceDarkModeState).toBe('dark');
    expect(capturedConfigs[0]?.urlRouting).toBe(false);
    expect(capturedConfigs[0]?.hideTestRequestButton).toBe(false);
    expect(capturedConfigs[0]?.agent).toEqual({ disabled: true });

    const onRequestBuilt = capturedConfigs[0]?.onRequestBuilt as (input: {
      request: Request;
    }) => Promise<void>;
    const localReq = new Request('http://127.0.0.1:8765/api/v1/health');
    await onRequestBuilt({ request: localReq });
    expect(localReq.headers.get('Authorization')).toBe(
      'Bearer test-gateway-token',
    );

    const externalReq = new Request('https://example.com/public');
    await onRequestBuilt({ request: externalReq });
    expect(externalReq.headers.get('Authorization')).toBeNull();

    mounted.unmount();
  });

  it('falls back to bundled /openapi.json when gateway is unreachable', async () => {
    const fallbackSpec = { info: { title: 'Bundled API' }, openapi: '3.1.0' };
    const fetchMock = vi.fn(async (input: string) => {
      if (input.startsWith('http://127.0.0.1:8765')) {
        throw new Error('ECONNREFUSED');
      }
      if (input === '/openapi.json') {
        return Response.json(fallbackSpec, { status: 200 });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const mounted = mountView();
    await flushRender();

    expect(
      mounted.container.querySelector('[data-testid="scalar-api-reference"]'),
    ).not.toBeNull();
    expect(capturedConfigs[0]?.content).toEqual(fallbackSpec);

    mounted.unmount();
  });
});
