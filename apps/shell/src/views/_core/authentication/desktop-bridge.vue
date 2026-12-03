<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { createKernelDaemonClient } from '@operon/kernel';
import { $t } from '@operon/locales';
import { useAccessStore, useUserStore } from '@operon/stores';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@operon-core/shadcn-ui';

import { CheckCircle2, Laptop } from '@lucide/vue';

import { useClipboard } from '#/composables';
import { localDaemonFetch } from '#/kernel/local-daemon-fetch';
import { useWorkspaceStore } from '#/store/workspace';
import { captureError } from '#/utils/bugsink';
import { validateDesktopBridgePort } from '#/utils/security';

import {
  buildDesktopAuthCallbackUrl,
  launchProtocolViaIframe,
} from './desktop-protocol';

defineOptions({ name: 'DesktopBridge' });

const route = useRoute();
const router = useRouter();
const accessStore = useAccessStore();
const userStore = useUserStore();
const workspaceStore = useWorkspaceStore();
const { copyToClipboard, isCopied } = useClipboard();

// Query parameters from Desk app
const machineName = computed(
  () =>
    (route.query.machine_name as string) ||
    $t('authentication.desktopLocalDesktop'),
);
const state = computed(() => (route.query.state as string) || '');
const validatedPort = computed(() =>
  validateDesktopBridgePort(route.query.port),
);
const port = computed(() => validatedPort.value ?? 8765);

// Auth status
const isLoggedIn = computed(() => Boolean(accessStore.accessToken));
const userName = computed(
  () =>
    userStore.userInfo?.realName || userStore.userInfo?.username || 'Operator',
);
const userAvatar = computed(
  () => userStore.userInfo?.avatar || 'https://operon.com/icons/cli.svg',
);

// workspace
const selectedWorkspace = ref('');
const workspaceOptions = ref<{ label: string; value: string }[]>([]);

async function loadWorkspaces() {
  if (!accessStore.accessToken) return;
  const list = await workspaceStore.fetchWorkspaces();
  if (list.length > 0) {
    workspaceOptions.value = list.map((t) => ({
      label: `${t.name} · ${t.slug}`,
      value: t.id,
    }));
    selectedWorkspace.value = workspaceOptions.value[0]?.value || '';
    return;
  }

  workspaceOptions.value = [
    {
      label: $t('authentication.desktopDefaultWorkspace'),
      value: 'local-default',
    },
  ];
  selectedWorkspace.value = 'local-default';
}

const loading = ref(false);
const isAuthorized = ref(false);
const errorMessage = ref('');

const authPayload = computed(() => ({
  machineName: machineName.value,
  refreshToken: accessStore.refreshToken || '',
  state: state.value,
  workspaceId: selectedWorkspace.value,
  token: accessStore.accessToken || '',
}));

const deepLinkUrl = computed(() =>
  buildDesktopAuthCallbackUrl(authPayload.value),
);

function goToLogin() {
  const currentPath = encodeURIComponent(route.fullPath);
  router.push(`/auth/login?redirect=${currentPath}`);
}

async function handleAuthorize() {
  if (!isLoggedIn.value) {
    goToLogin();
    return;
  }

  loading.value = true;
  errorMessage.value = '';

  try {
    try {
      if (validatedPort.value !== null) {
        await createKernelDaemonClient({
          daemonPort: Number(port.value),
          localDaemonFetch: (endpoint, options) =>
            localDaemonFetch(
              endpoint,
              { ...options, silent: true },
              Number(port.value),
            ),
        }).auth.desktopCallback(authPayload.value);
      }
    } catch {
      // Loopback may fallback to custom URI protocol
    }

    launchProtocolViaIframe(deepLinkUrl.value);

    setTimeout(() => {
      isAuthorized.value = true;
      loading.value = false;
    }, 600);
  } catch (error: any) {
    captureError(error, { phase: 'handleAuthorize', view: 'DesktopBridge' });
    loading.value = false;
    errorMessage.value =
      error?.message || $t('authentication.desktopSendAuthFailed');
  }
}

function handleReopenDesk() {
  window.location.href = deepLinkUrl.value;
}

const tokenBundleLabel = computed(() =>
  $t('authentication.desktopTokenBundleLabel'),
);

function handleCopyTokenBundle() {
  const json = JSON.stringify(authPayload.value);
  const bytes = new TextEncoder().encode(json);
  const binary = Array.from(bytes, (b) => String.fromCodePoint(b)).join('');
  copyToClipboard(btoa(binary), tokenBundleLabel.value);
}

function handleCancel() {
  window.close();
}

onMounted(() => {
  if (isLoggedIn.value) {
    loadWorkspaces();
  }
});
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-background p-4">
    <Card class="w-full max-w-lg">
      <template v-if="isAuthorized">
        <div class="text-center py-6 flex flex-col items-center gap-4">
          <div
            class="mx-auto flex size-12 items-center justify-center rounded-full bg-success/10 text-success"
          >
            <CheckCircle2 class="size-7" />
          </div>
          <h3 class="text-xl font-bold">
            {{ $t('authentication.desktopAuthorizedTitle') }}
          </h3>
          <p class="text-muted-foreground max-w-sm mx-auto">
            {{ $t('authentication.desktopAuthorizedDesc') }}
          </p>
          <div class="flex flex-col gap-3 pt-2">
            <div class="flex gap-2 justify-center">
              <Button @click="handleReopenDesk">
                {{ $t('authentication.desktopReopenBtn') }}
              </Button>
              <Button variant="outline" @click="handleCopyTokenBundle">
                {{
                  isCopied(tokenBundleLabel)
                    ? $t('common.copied')
                    : $t('authentication.desktopCopyTokenBtn')
                }}
              </Button>
            </div>
            <div>
              <Button class="w-full" @click="handleCancel">
                {{ $t('authentication.desktopCloseTab') }}
              </Button>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="!isLoggedIn">
        <div class="text-center py-6 flex flex-col items-center gap-4">
          <Avatar class="size-16 mx-auto mb-2">
            <AvatarImage src="https://operon.com/icons/cli.svg" />
            <AvatarFallback>CLI</AvatarFallback>
          </Avatar>
          <h3 class="text-xl font-bold">
            {{ $t('authentication.desktopConnectTitle') }}
          </h3>
          <p class="text-muted-foreground">
            {{ $t('authentication.desktopConnectDesc') }}
          </p>

          <div class="rounded-lg bg-muted p-4 text-left">
            <span class="text-muted-foreground block mb-1">
              {{ $t('authentication.desktopRequestingDevice') }}
            </span>
            <div class="flex items-center justify-between">
              <span class="text-foreground">{{ machineName }}</span>
              <Badge variant="secondary">
                {{ $t('authentication.desktopLocalDesktop') }}
              </Badge>
            </div>
          </div>

          <Button class="w-full" @click="goToLogin">
            {{ $t('common.login') }}
          </Button>
        </div>
      </template>

      <template v-else>
        <div class="text-center pb-4">
          <div
            class="inline-flex items-center justify-center p-3 bg-primary/10 rounded-full mb-3 text-primary"
          >
            <Laptop class="size-8" />
          </div>
          <h3 class="text-xl font-bold">
            {{ $t('authentication.desktopConsentTitle') }}
          </h3>
          <p class="text-muted-foreground mt-1">
            {{ $t('authentication.desktopConsentDesc') }}
          </p>
        </div>

        <div
          class="flex flex-col gap-4 rounded-xl border border-border/60 bg-muted/40 p-4"
        >
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground">{{
              $t('authentication.desktopAccountLabel')
            }}</span>
            <div class="flex items-center gap-2">
              <Avatar class="size-6">
                <AvatarImage :src="userAvatar" />
                <AvatarFallback>{{ userName.slice(0, 1) }}</AvatarFallback>
              </Avatar>
              <span class="text-foreground">{{ userName }}</span>
            </div>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-muted-foreground">{{ $t('term.device') }}</span>
            <Badge
              variant="outline"
              class="bg-accent text-accent-foreground border-border"
            >
              {{ machineName }}
            </Badge>
          </div>

          <div>
            <span class="text-muted-foreground block mb-2">{{
              $t('term.workspace')
            }}</span>
            <Select v-model="selectedWorkspace">
              <SelectTrigger class="w-full bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem
                    v-for="opt in workspaceOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Alert class="mt-4">
          <AlertTitle class="mb-0.5">
            {{ $t('authentication.desktopSecurityNoteTitle') }}
          </AlertTitle>
          <AlertDescription>
            {{ $t('authentication.desktopSecurityNoteDesc') }}
          </AlertDescription>
        </Alert>

        <Alert v-if="errorMessage" variant="destructive" class="mt-3">
          <AlertDescription>
            {{ errorMessage }}
          </AlertDescription>
        </Alert>

        <div class="mt-6 flex gap-3">
          <Button variant="outline" class="flex-1" @click="handleCancel">
            {{ $t('common.cancel') }}
          </Button>
          <Button class="flex-1" :disabled="loading" @click="handleAuthorize">
            {{
              loading
                ? $t('authentication.desktopProcessing')
                : $t('authentication.desktopGrantBtn')
            }}
          </Button>
        </div>
      </template>
    </Card>
  </div>
</template>
