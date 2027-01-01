<script lang="ts" setup>
import { computed, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
} from '@operon-core/shadcn-ui';

import {
  Check,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  Terminal,
} from '@lucide/vue';

export interface GatewayConnectBannerLabels {
  authDescription?: string;
  authOpenBtn?: string;
  authTitle?: string;
  copiedLabel?: string;
  copyCommandBtn?: string;
  desktopBtn?: string;
  description?: string;
  nonWindowsHint?: string;
  retryBtn?: string;
  safariHint?: string;
  startHint?: string;
  title?: string;
}

defineOptions({ name: 'GatewayConnectBanner' });

const props = withDefaults(
  defineProps<{
    authRequired?: boolean;
    desktopUrl?: string;
    installCommand: string;
    isChecking?: boolean;
    isSafari?: boolean;
    isWindows?: boolean;
    labels?: GatewayConnectBannerLabels;
    releasesUrl?: string;
    status: 'checking' | 'healthy' | 'unreachable';
  }>(),
  {
    authRequired: false,
    desktopUrl: undefined,
    isChecking: false,
    isSafari: false,
    isWindows: true,
    labels: undefined,
    releasesUrl: undefined,
  },
);

const emit = defineEmits<{
  openPair: [];
  retry: [];
}>();

const copied = ref(false);
let resetTimer: null | ReturnType<typeof setTimeout> = null;

const copy = computed(() => ({
  authDescription:
    props.labels?.authDescription ??
    'The local gateway is running, but requires a Bearer token to connect.',
  authOpenBtn: props.labels?.authOpenBtn ?? 'Connect token',
  authTitle: props.labels?.authTitle ?? 'Authentication required',
  copiedLabel: props.labels?.copiedLabel ?? 'Copied',
  copyCommandBtn: props.labels?.copyCommandBtn ?? 'Copy',
  desktopBtn: props.labels?.desktopBtn ?? 'Releases / Desktop',
  description:
    props.labels?.description ??
    'Install or start the local opn CLI gateway (127.0.0.1:8765) to manage browser profiles from this browser.',
  nonWindowsHint:
    props.labels?.nonWindowsHint ??
    'Windows x64 is available today. macOS and Linux installers are coming soon. You can still pair with a Windows PC via QR / Tailscale.',
  retryBtn: props.labels?.retryBtn ?? 'Retry',
  safariHint:
    props.labels?.safariHint ??
    'Safari blocks HTTPS connections to http://127.0.0.1. Open Operon Desktop or run `opn web` instead.',
  startHint:
    props.labels?.startHint ??
    'Already installed? Run `opn gateway start` (upgrade to the latest CLI if blocked by browser CORS).',
  title: props.labels?.title ?? 'Local opn CLI gateway not connected',
}));

const showUnreachable = computed(() => props.status === 'unreachable');
const showAuthBanner = computed(
  () => props.status === 'healthy' && props.authRequired,
);

async function handleCopy() {
  try {
    await navigator.clipboard?.writeText(props.installCommand);
    copied.value = true;
    if (resetTimer) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      copied.value = false;
      resetTimer = null;
    }, 1800);
  } catch {
    // Ignore clipboard API denial in restricted contexts.
  }
}
</script>

<template>
  <Alert
    v-if="showUnreachable"
    class="border-warning/40 bg-warning/10 text-foreground"
    data-testid="gateway-connect-banner"
  >
    <Terminal class="text-warning" />
    <AlertTitle class="flex flex-wrap items-center justify-between gap-2">
      <span>{{ copy.title }}</span>
      <div class="flex shrink-0 flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          type="button"
          variant="outline"
          class="h-7 gap-1 px-2.5 text-xs"
          :disabled="props.isChecking"
          data-testid="gateway-connect-retry-btn"
          @click="emit('retry')"
        >
          <RefreshCw
            class="size-3.5"
            :class="props.isChecking && 'animate-spin'"
          />
          <span>{{ copy.retryBtn }}</span>
        </Button>
        <Button
          v-if="props.desktopUrl || props.releasesUrl"
          as-child
          size="sm"
          variant="default"
          class="h-7 gap-1 px-2.5 text-xs"
        >
          <a
            :href="props.releasesUrl || props.desktopUrl"
            rel="noopener"
            target="_blank"
          >
            <Download class="size-3.5" />
            <span>{{ copy.desktopBtn }}</span>
          </a>
        </Button>
      </div>
    </AlertTitle>
    <AlertDescription class="mt-1 flex flex-col gap-2 text-xs">
      <p>{{ copy.description }}</p>
      <div
        v-if="props.isWindows"
        class="flex flex-wrap items-center gap-2 rounded-md border border-border/70 bg-background/80 px-2.5 py-1.5"
      >
        <code class="min-w-0 flex-1 break-all font-mono text-[11px]">{{
          props.installCommand
        }}</code>
        <Button
          size="sm"
          type="button"
          variant="ghost"
          class="h-7 shrink-0 gap-1 px-2 text-xs"
          data-testid="gateway-connect-copy-btn"
          @click="handleCopy"
        >
          <Check v-if="copied" class="size-3.5 text-success" />
          <Copy v-else class="size-3.5" />
          <span>{{ copied ? copy.copiedLabel : copy.copyCommandBtn }}</span>
        </Button>
      </div>
      <p v-else class="text-muted-foreground">
        {{ copy.nonWindowsHint }}
      </p>
      <p class="text-muted-foreground">{{ copy.startHint }}</p>
      <p
        v-if="props.isSafari"
        class="font-medium text-warning"
        data-testid="gateway-connect-safari-hint"
      >
        {{ copy.safariHint }}
      </p>
    </AlertDescription>
  </Alert>

  <Alert
    v-else-if="showAuthBanner"
    class="border-primary/40 bg-primary/5 text-foreground"
    data-testid="gateway-auth-banner"
  >
    <KeyRound class="text-primary" />
    <AlertTitle class="flex flex-wrap items-center justify-between gap-2">
      <span>{{ copy.authTitle }}</span>
      <Button
        size="sm"
        type="button"
        class="h-7 gap-1 px-2.5 text-xs"
        data-testid="gateway-auth-open-btn"
        @click="emit('openPair')"
      >
        <KeyRound class="size-3.5" />
        <span>{{ copy.authOpenBtn }}</span>
      </Button>
    </AlertTitle>
    <AlertDescription class="text-xs">
      {{ copy.authDescription }}
    </AlertDescription>
  </Alert>
</template>
