<script lang="ts" setup>
import type { ReferenceProps } from '@scalar/api-reference';

import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';

import { useGatewayHeartbeat, useKernel } from '@operon/kernel';
import { usePreferences } from '@operon/preferences';

import { Button, Skeleton } from '@operon-core/shadcn-ui';

import { RotateCw } from '@lucide/vue';

import { getGatewayToken } from '#/kernel/gateway-token';
import { $t } from '#/locales';

import '@scalar/api-reference/style.css';

defineOptions({ name: 'OpenApiReference' });

const ApiReference = defineAsyncComponent(() =>
  import('@scalar/api-reference').then((m) => m.ApiReference),
);

const GATEWAY_SPEC_PATH = '/api-docs/openapi.json';
const FALLBACK_SPEC_URL = '/openapi.json';
const LIVE_SPEC_TIMEOUT_MS = 1500;

const CUSTOM_SCALAR_CSS = `
.operon-openapi-root .scalar-api-reference.references-layout {
  --scalar-font: var(--font-family, 'Inter', ui-sans-serif, system-ui, sans-serif);
  --scalar-font-code: 'JetBrains Mono', ui-monospace, monospace;
  --scalar-sidebar-width: 240px;
  --full-height: calc(
    100dvh - var(--workbench-titlebar-height, 36px) - var(--workbench-statusbar-height, 28px)
  ) !important;
  min-height: 100%;
}
`;

const kernel = useKernel();
const gateway = useGatewayHeartbeat({ autoStart: false });
const { isDark } = usePreferences();

const gatewayPort = computed(() => kernel.api.gatewayPort || 8765);
const loading = ref(true);
const loadFailed = ref(false);
const specSource = ref<'fallback' | 'live' | null>(null);
const specDocument = shallowRef<null | Record<string, unknown>>(null);
const specVersion = ref(0);

let activeLoadId = 0;

function isLocalGatewayTarget(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      Number(parsed.port || 80) === gatewayPort.value
    );
  } catch {
    return false;
  }
}

async function fetchSpecJson(
  url: string,
  timeoutMs?: number,
): Promise<null | Record<string, unknown>> {
  try {
    const signal =
      typeof AbortSignal !== 'undefined' &&
      'timeout' in AbortSignal &&
      timeoutMs
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
    const response = await fetch(url, {
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as unknown;
    return payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function loadSpec() {
  const loadId = ++activeLoadId;
  loading.value = true;
  loadFailed.value = false;

  const liveUrl = `http://127.0.0.1:${gatewayPort.value}${GATEWAY_SPEC_PATH}`;
  const liveSpec = await fetchSpecJson(liveUrl, LIVE_SPEC_TIMEOUT_MS);
  if (loadId !== activeLoadId) return;

  if (liveSpec) {
    specDocument.value = liveSpec;
    specSource.value = 'live';
    specVersion.value += 1;
    loading.value = false;
    return;
  }

  const fallbackSpec = await fetchSpecJson(FALLBACK_SPEC_URL);
  if (loadId !== activeLoadId) return;

  if (fallbackSpec) {
    specDocument.value = fallbackSpec;
    specSource.value = 'fallback';
    specVersion.value += 1;
  } else {
    loadFailed.value = true;
  }
  loading.value = false;
}

const scalarRenderKey = computed(
  () => `${isDark.value ? 'dark' : 'light'}-${specVersion.value}`,
);

const scalarConfig = computed<ReferenceProps['configuration']>(() => ({
  agent: {
    disabled: true,
  },
  content: specDocument.value ?? FALLBACK_SPEC_URL,
  customCss: CUSTOM_SCALAR_CSS,
  darkMode: isDark.value,
  forceDarkModeState: isDark.value ? 'dark' : 'light',
  hideClientButton: false,
  hideDarkModeToggle: true,
  hideTestRequestButton: false,
  layout: 'modern',
  onRequestBuilt: async ({ request }) => {
    if (
      !isLocalGatewayTarget(request.url) ||
      request.headers.has('Authorization')
    ) {
      return;
    }
    const token = await getGatewayToken();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
  },
  persistAuth: true,
  servers: [
    {
      description: 'Local Gateway Gateway Server',
      url: `http://127.0.0.1:${gatewayPort.value}`,
    },
  ],
  showDeveloperTools: 'never',
  telemetry: false,
  theme: 'default',
  urlRouting: false,
  withDefaultFonts: false,
}));

watch(
  () => gateway.isHealthy.value,
  (healthy, wasHealthy) => {
    if (healthy && !wasHealthy && specSource.value !== 'live') {
      void loadSpec();
    }
  },
);

onMounted(() => {
  void loadSpec();
});

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.body.classList.remove('dark-mode', 'light-mode');
  }
});
</script>

<template>
  <div
    class="operon-openapi-root h-full min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-background"
    data-testid="openapi-scrollport"
  >
    <div
      v-if="loading && !specDocument"
      class="flex h-full flex-col gap-4 p-6"
      data-testid="openapi-loading"
    >
      <div
        class="flex items-center justify-between gap-4 border-b border-border/60 pb-4"
      >
        <Skeleton class="h-7 w-48" />
        <Skeleton class="h-7 w-32" />
      </div>
      <div class="grid flex-1 grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
        <div class="hidden flex-col gap-2 md:flex">
          <Skeleton class="h-8 w-full" />
          <Skeleton class="h-6 w-4/5" />
          <Skeleton class="h-6 w-3/4" />
          <Skeleton class="h-6 w-5/6" />
        </div>
        <div class="flex flex-col gap-3">
          <Skeleton class="h-24 w-full" />
          <Skeleton class="h-36 w-full" />
          <Skeleton class="h-28 w-full" />
        </div>
      </div>
    </div>

    <div
      v-else-if="loadFailed"
      class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
      data-testid="openapi-error"
    >
      <p class="text-sm text-muted-foreground">
        {{ $t('page.openapi.loadError') }}
      </p>
      <Button type="button" variant="outline" size="sm" @click="loadSpec">
        <RotateCw class="size-3.5" data-icon="inline-start" />
        <span>{{ $t('page.openapi.retry') }}</span>
      </Button>
    </div>

    <ApiReference
      v-else-if="specDocument"
      :key="scalarRenderKey"
      :configuration="scalarConfig"
    />
  </div>
</template>
