<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { getDaemonInstallInfo, useDaemonHeartbeat } from '@operon/kernel';
import { preferences, usePreferences } from '@operon/preferences';
import { openWindow } from '@operon/utils';

import {
  Badge,
  Button,
  Card,
  CardContent,
  Progress,
  Separator,
  Skeleton,
  toast,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Terminal,
  Zap,
} from '@lucide/vue';

import { $t } from '#/locales';
import {
  clearWelcomeRedirect,
  hasPendingWelcomeRedirect,
  markDaemonSeen,
  resolveWelcomeRedirect,
} from '#/utils/welcome';

defineOptions({ name: 'Welcome' });

const AUTO_REDIRECT_DURATION_MS = 1600;

const route = useRoute();
const router = useRouter();
const { isDark } = usePreferences();
const daemon = useDaemonHeartbeat({ intervalMs: 5000 });
const installInfo = getDaemonInstallInfo();

const copiedCommand = ref(false);
const wasOffline = ref(daemon.status.value === 'offline');
const autoRedirectPending = ref(false);
const autoRedirectCancelled = ref(false);
const redirectProgress = ref(0);

let redirectTimer: null | ReturnType<typeof setInterval> = null;

const isHealthy = computed(() => daemon.status.value === 'healthy');
const isChecking = computed(() => daemon.status.value === 'checking');
const isInitialChecking = daemon.isInitialChecking;

const targetRedirectPath = computed(() =>
  resolveWelcomeRedirect(route.query.redirect, DEFAULT_HOME_PATH),
);

const shouldAutoRedirectOnConnect = computed(
  () =>
    wasOffline.value ||
    Boolean(route.query.redirect) ||
    hasPendingWelcomeRedirect(),
);

const targetLabel = computed(() =>
  targetRedirectPath.value === DEFAULT_HOME_PATH
    ? $t('page.welcome.defaultTarget')
    : targetRedirectPath.value,
);

function stopAutoRedirect() {
  if (redirectTimer) {
    clearInterval(redirectTimer);
    redirectTimer = null;
  }
  autoRedirectPending.value = false;
}

function cancelAutoRedirect() {
  autoRedirectCancelled.value = true;
  redirectProgress.value = 0;
  stopAutoRedirect();
}

function openConsole() {
  stopAutoRedirect();
  const target = targetRedirectPath.value;
  clearWelcomeRedirect();
  void router.replace(target);
}

function startGentleAutoRedirect() {
  if (autoRedirectPending.value || autoRedirectCancelled.value) {
    return;
  }
  stopAutoRedirect();
  autoRedirectPending.value = true;
  redirectProgress.value = 8;
  const startedAt = Date.now();

  redirectTimer = setInterval(() => {
    const elapsed = Date.now() - startedAt;
    const progress = Math.min(
      100,
      Math.round((elapsed / AUTO_REDIRECT_DURATION_MS) * 100),
    );
    redirectProgress.value = progress;

    if (elapsed >= AUTO_REDIRECT_DURATION_MS) {
      openConsole();
    }
  }, 50);
}

watch(
  daemon.status,
  (status) => {
    if (status === 'offline') {
      wasOffline.value = true;
      autoRedirectCancelled.value = false;
      redirectProgress.value = 0;
      stopAutoRedirect();
      return;
    }

    if (status === 'healthy') {
      markDaemonSeen();
      if (shouldAutoRedirectOnConnect.value) {
        startGentleAutoRedirect();
      }
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  stopAutoRedirect();
});

const downloadLabel = computed(() =>
  installInfo.platform === 'windows'
    ? $t('page.welcome.downloadWindows')
    : $t('page.welcome.downloadUnix'),
);

const terminalLabel = computed(() =>
  installInfo.platform === 'windows'
    ? $t('page.welcome.terminalWin')
    : $t('page.welcome.terminalUnix'),
);

const logoSrc = computed(() =>
  isDark.value ? preferences.logo.sourceDark : preferences.logo.source,
);

const steps = computed(() => [
  {
    description: $t('page.welcome.card1Desc'),
    icon: Download,
    number: '01',
    title: $t('page.welcome.card1Title'),
  },
  {
    description: $t('page.welcome.card2Desc'),
    icon: Play,
    number: '02',
    title: $t('page.welcome.card2Title'),
  },
  {
    description: $t('page.welcome.card3Desc'),
    icon: CheckCircle2,
    number: '03',
    title: $t('page.welcome.card3Title'),
  },
]);

const highlights = computed(() => [
  {
    description: $t('page.welcome.highlight1Desc'),
    icon: Lock,
    title: $t('page.welcome.highlight1Title'),
  },
  {
    description: $t('page.welcome.highlight2Desc'),
    icon: Zap,
    title: $t('page.welcome.highlight2Title'),
  },
  {
    description: $t('page.welcome.highlight3Desc'),
    icon: Laptop,
    title: $t('page.welcome.highlight3Title'),
  },
]);

async function copyInstallCommand() {
  try {
    await navigator.clipboard.writeText(installInfo.command);
    copiedCommand.value = true;
    toast.success($t('page.welcome.copiedToast'));
    setTimeout(() => {
      copiedCommand.value = false;
    }, 2000);
  } catch {
    toast.error($t('page.welcome.copyErrorToast'));
  }
}
</script>

<template>
  <div
    class="flex min-h-dvh w-full flex-col overflow-y-auto bg-background text-foreground"
  >
    <!-- Standalone Top Navigation -->
    <header
      class="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md"
    >
      <div
        class="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <div class="flex items-center gap-2.5">
          <img
            :src="logoSrc"
            alt="Operon"
            class="size-6 shrink-0 rounded-md object-contain"
          />
          <span class="text-sm tracking-tight text-foreground">
            {{ preferences.app.name || 'Operon' }}
          </span>
          <Badge
            variant="outline"
            class="hidden text-ui-caption sm:inline-flex"
          >
            {{ $t('page.welcome.runnerBadge') }}
          </Badge>
        </div>

        <div class="flex items-center gap-2.5">
          <Badge
            :variant="isHealthy ? 'secondary' : 'outline'"
            :class="
              isHealthy
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground'
            "
            class="gap-1.5 font-normal"
          >
            <Activity v-if="isHealthy" class="size-3" />
            <Loader2
              v-else-if="isChecking"
              class="size-3 animate-spin text-primary"
            />
            <span
              v-else
              class="size-1.5 rounded-full bg-amber-600 dark:bg-amber-400"
            ></span>
            <span v-if="isInitialChecking">{{
              $t('page.welcome.checkingDevice')
            }}</span>
            <span v-else-if="isHealthy">
              {{ $t('page.welcome.connected')
              }}{{
                daemon.health.value?.version
                  ? ` v${daemon.health.value.version}`
                  : ''
              }}
            </span>
            <span v-else>{{ $t('page.welcome.notDetected') }}</span>
          </Badge>

          <Button
            v-if="isHealthy"
            size="sm"
            class="h-8 gap-1.5"
            @click="openConsole"
          >
            <span>{{ $t('page.welcome.openConsole') }}</span>
            <ArrowRight class="size-3.5" />
          </Button>
          <Button
            v-else
            size="sm"
            variant="outline"
            class="h-8 gap-1.5 shadow-none"
            :disabled="isChecking"
            @click="daemon.checkNow()"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': isChecking }"
            />
            <span>{{ $t('page.welcome.checkAgain') }}</span>
          </Button>
        </div>
      </div>
    </header>

    <!-- Main Landing Content -->
    <main
      class="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-4 py-12 sm:px-6 sm:py-16"
    >
      <!-- Hero Section -->
      <section class="mx-auto flex max-w-2xl flex-col items-center text-center">
        <Badge
          variant="outline"
          class="mb-5 gap-1.5 rounded-full border-border/80 bg-card px-3 py-1 font-normal text-muted-foreground"
        >
          <Laptop class="size-3.5 text-primary" />
          <span>{{ $t('page.welcome.heroPill') }}</span>
        </Badge>

        <h1 class="text-3xl tracking-tight text-foreground sm:text-5xl">
          {{ $t('page.welcome.heroTitle') }}
        </h1>

        <p
          class="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base"
        >
          {{ $t('page.welcome.heroSubtitle') }}
        </p>

        <!-- Action / Detection Block -->
        <Transition name="landing-fade" mode="out-in">
          <!-- Initial check skeleton -->
          <div
            v-if="isInitialChecking"
            key="landing-checking"
            class="mt-8 flex w-full max-w-xl flex-col items-center gap-4"
          >
            <div class="flex flex-wrap items-center justify-center gap-3">
              <Skeleton class="h-10 w-44 rounded-lg" />
              <Skeleton class="h-10 w-32 rounded-lg" />
            </div>
            <div class="w-full rounded-xl border border-border/60 bg-card p-4">
              <div class="flex items-center justify-between gap-2">
                <Skeleton class="h-3.5 w-32" />
                <Skeleton class="h-6 w-16 rounded-md" />
              </div>
              <Skeleton class="mt-3 h-9 w-full rounded-lg" />
            </div>
          </div>

          <!-- Connected state -->
          <div
            v-else-if="isHealthy"
            key="landing-connected"
            class="mt-8 flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-6"
          >
            <div
              class="flex items-center gap-2 text-sm font-medium text-emerald-600 dark:text-emerald-400"
            >
              <CheckCircle2 class="size-4" />
              <span>{{ $t('page.welcome.runningLocally') }}</span>
            </div>
            <p class="text-xs text-muted-foreground">
              <template v-if="autoRedirectPending">
                {{ $t('page.welcome.redirectingTo', { target: targetLabel }) }}
              </template>
              <template v-else>
                {{ $t('page.welcome.connectedDesc') }}
              </template>
            </p>
            <Progress
              v-if="autoRedirectPending"
              :model-value="redirectProgress"
              class="h-1.5 w-full max-w-xs transition-all duration-150"
            />
            <div class="flex flex-wrap items-center justify-center gap-2.5">
              <Button size="lg" class="gap-2" @click="openConsole">
                <span>{{
                  autoRedirectPending
                    ? $t('page.welcome.openNow')
                    : $t('page.welcome.openConsole')
                }}</span>
                <ArrowRight class="size-4" />
              </Button>
              <Button
                v-if="autoRedirectPending"
                size="lg"
                variant="ghost"
                @click="cancelAutoRedirect"
              >
                {{ $t('page.welcome.stayHere') }}
              </Button>
            </div>
          </div>

          <!-- Download & Install state -->
          <div
            v-else
            key="landing-offline"
            class="mt-8 flex w-full max-w-xl flex-col items-center gap-5"
          >
            <div class="flex flex-wrap items-center justify-center gap-3">
              <Button
                size="lg"
                as="a"
                :href="installInfo.releasesUrl"
                target="_blank"
                rel="noreferrer"
                class="gap-2"
              >
                <Download class="size-4" />
                <span>{{ downloadLabel }}</span>
              </Button>
              <Button
                size="lg"
                variant="outline"
                class="gap-2 shadow-none"
                :disabled="isChecking"
                @click="daemon.checkNow()"
              >
                <RefreshCw
                  class="size-4"
                  :class="{ 'animate-spin': isChecking }"
                />
                <span>{{ $t('page.welcome.checkAgain') }}</span>
              </Button>
            </div>

            <!-- Quick Install Terminal Box -->
            <Card
              class="w-full border-border/70 bg-card/80 text-left shadow-none"
            >
              <CardContent class="flex flex-col gap-3 p-4">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-muted-foreground">
                    <Terminal class="size-3.5 text-primary" />
                    <span class="text-ui-label font-medium text-foreground">
                      {{ $t('page.welcome.quickInstallTitle') }}
                    </span>
                    <Badge variant="outline" class="font-mono text-ui-caption">
                      {{ terminalLabel }}
                    </Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    class="h-7 gap-1.5 px-2"
                    @click="copyInstallCommand"
                  >
                    <Check
                      v-if="copiedCommand"
                      class="size-3.5 text-emerald-600 dark:text-emerald-400"
                    />
                    <Copy v-else class="size-3.5" />
                    <span>{{
                      copiedCommand ? $t('common.copied') : $t('common.copy')
                    }}</span>
                  </Button>
                </div>

                <div
                  class="overflow-x-auto rounded-lg border border-border/60 bg-background px-3 py-2.5"
                >
                  <code
                    class="font-mono text-ui-caption whitespace-nowrap text-foreground"
                  >
                    {{ installInfo.command }}
                  </code>
                </div>

                <p class="text-xs text-muted-foreground">
                  {{ $t('page.welcome.alreadyInstalledPrefix') }}
                  <code
                    class="rounded bg-muted px-1.5 py-0.5 font-mono text-ui-caption text-foreground"
                  >
                    opn daemon start
                  </code>
                  {{ $t('page.welcome.alreadyInstalledSuffix') }}
                </p>
              </CardContent>
            </Card>
          </div>
        </Transition>
      </section>

      <Separator />

      <!-- How It Works -->
      <section class="flex flex-col gap-5">
        <div class="flex flex-col gap-1 text-center">
          <h2 class="text-lg tracking-tight text-foreground sm:text-xl">
            {{ $t('page.welcome.howItWorksTitle') }}
          </h2>
          <p class="text-xs text-muted-foreground sm:text-sm">
            {{ $t('page.welcome.howItWorksSubtitle') }}
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card
            v-for="step in steps"
            :key="step.number"
            class="border-border/60 bg-card/60 shadow-none"
          >
            <CardContent class="flex flex-col gap-3 p-5">
              <div class="flex items-center justify-between">
                <div
                  class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                >
                  <component :is="step.icon" class="size-4" />
                </div>
                <span class="text-xs text-muted-foreground">
                  {{ step.number }}
                </span>
              </div>
              <div class="flex flex-col gap-1">
                <h3 class="text-sm text-foreground">
                  {{ step.title }}
                </h3>
                <p class="text-xs leading-relaxed text-muted-foreground">
                  {{ step.description }}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <!-- Key Highlights -->
      <section class="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div
          v-for="item in highlights"
          :key="item.title"
          class="flex items-start gap-3 rounded-xl border border-border/50 bg-card/30 p-4"
        >
          <div
            class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
          >
            <component :is="item.icon" class="size-4" />
          </div>
          <div class="flex flex-col gap-1">
            <h3 class="text-sm font-medium text-foreground">
              {{ item.title }}
            </h3>
            <p class="text-xs leading-relaxed text-muted-foreground">
              {{ item.description }}
            </p>
          </div>
        </div>
      </section>
    </main>

    <!-- Minimal Landing Footer -->
    <footer class="border-t border-border/60">
      <div
        class="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-ui-caption text-muted-foreground sm:px-6"
      >
        <span>{{ $t('page.welcome.footerPort', { port: daemon.port }) }}</span>
        <div class="flex items-center gap-4">
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow('https://docs.operon.com', { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerDocs') }}</span>
            <ExternalLink class="size-3" />
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(installInfo.releasesUrl, { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerReleases') }}</span>
            <ExternalLink class="size-3" />
          </button>
          <button
            type="button"
            class="transition-colors hover:text-foreground"
            @click="router.push('/auth/login')"
          >
            <span>{{ $t('page.welcome.footerSignIn') }}</span>
          </button>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.landing-fade-enter-active,
.landing-fade-leave-active {
  transition: opacity 150ms ease;
}

.landing-fade-enter-from,
.landing-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .landing-fade-enter-active,
  .landing-fade-leave-active {
    transition-duration: 0ms;
  }
}
</style>
