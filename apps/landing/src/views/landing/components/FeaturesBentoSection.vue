<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import {
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemIndicator,
} from '@operon-core/shadcn-ui';

import {
  Check,
  Cpu,
  FolderLock,
  Layers,
  MousePointerClick,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from '@lucide/vue';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'FeaturesBentoSection' });

interface ProfileSandbox {
  cdp: string;
  folder: string;
  id: string;
  name: string;
  osTag: string;
  proxyHealthy: boolean;
  seed: string;
}

const DEFAULT_SANDBOX: ProfileSandbox = {
  cdp: '127.0.0.1:51093',
  folder: '~/.operon/data/browsers/macos_arm64',
  id: 'macos',
  name: 'macOS Sandbox',
  osTag: 'Apple M3 · 1512x982',
  proxyHealthy: true,
  seed: '--fingerprint=7137395 · WebGL Apple GPU',
};

const PROFILE_SANDBOXES: ProfileSandbox[] = [
  DEFAULT_SANDBOX,
  {
    cdp: '127.0.0.1:51408',
    folder: '~/.operon/data/browsers/win11_x64',
    id: 'win11',
    name: 'Windows Sandbox',
    osTag: 'Win32 · 1920x1080',
    proxyHealthy: true,
    seed: '--fingerprint=4920184 · Direct3D RTX',
  },
  {
    cdp: 'stopped',
    folder: '~/.operon/data/browsers/guard_drop',
    id: 'guard',
    name: 'Fail-Closed Guard',
    osTag: 'Proxy Timeout · Blocked',
    proxyHealthy: false,
    seed: '--fingerprint=9031522 · Launch halted',
  },
];

interface TiledWindow {
  id: string;
  isLeader?: boolean;
  label: string;
  profile: string;
}

const TILED_WINDOWS: TiledWindow[] = [
  { id: 'w1', isLeader: true, label: 'Win 1', profile: 'US-01' },
  { id: 'w2', label: 'Win 2', profile: 'EU-02' },
  { id: 'w3', label: 'Win 3', profile: 'JP-03' },
  { id: 'w4', label: 'Win 4', profile: 'UK-04' },
];

type GateState = 'approved' | 'denied' | 'paused';

const selectedProfileId = ref('macos');
const syncPulseCount = ref(1);
const syncAnimating = ref(false);
const gateState = ref<GateState>('paused');

const GATE_APPROVAL_MAP: Record<GateState, boolean | undefined> = {
  approved: true,
  denied: false,
  paused: undefined,
};

const gateApproval = computed(() => ({
  approved: GATE_APPROVAL_MAP[gateState.value],
  id: 'landing-gate-submit',
}));

const gateAiState = computed(() => {
  if (gateState.value === 'approved') return 'approval-responded' as const;
  if (gateState.value === 'denied') return 'output-denied' as const;
  return 'approval-requested' as const;
});

let syncTimer: ReturnType<typeof setInterval> | undefined;
let pulseResetTimer: ReturnType<typeof setTimeout> | undefined;

const activeProfile = computed(
  () =>
    PROFILE_SANDBOXES.find((item) => item.id === selectedProfileId.value) ??
    DEFAULT_SANDBOX,
);

function triggerWindowSync() {
  syncPulseCount.value += 1;
  syncAnimating.value = true;
  if (pulseResetTimer) {
    clearTimeout(pulseResetTimer);
  }
  pulseResetTimer = setTimeout(() => {
    syncAnimating.value = false;
  }, 550);
}

onMounted(() => {
  if (typeof window === 'undefined') {
    return;
  }
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion) {
    syncTimer = setInterval(() => {
      syncPulseCount.value = (syncPulseCount.value % 9) + 1;
      syncAnimating.value = true;
      if (pulseResetTimer) {
        clearTimeout(pulseResetTimer);
      }
      pulseResetTimer = setTimeout(() => {
        syncAnimating.value = false;
      }, 500);
    }, 2800);
  }
});

onBeforeUnmount(() => {
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = undefined;
  }
  if (pulseResetTimer) {
    clearTimeout(pulseResetTimer);
    pulseResetTimer = undefined;
  }
});
</script>

<template>
  <section
    id="features"
    data-section="features"
    class="w-full scroll-mt-20 border-y border-border/50 bg-muted/25 py-14 sm:py-20"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-8 lg:px-10"
    >
      <div class="flex flex-col gap-2">
        <Badge variant="outline" class="w-fit">
          {{ $t('landing.bentoBadge') }}
        </Badge>
        <h2
          class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {{ $t('landing.bentoTitle') }}
        </h2>
      </div>

      <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
        <!-- Card 1 (Wide): Custom Chromium Core Process Isolation -->
        <ScrollReveal class="md:col-span-2">
          <div class="landing-bento-frame">
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tr"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-bl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-br"
            ></span>

            <SpotlightCard class="gap-4 py-5" glow-color="primary">
              <CardHeader class="gap-2 pb-0">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <div
                      class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                    >
                      <Cpu class="size-4" />
                    </div>
                    <CardTitle class="text-sm font-semibold sm:text-base">
                      {{ $t('landing.bento1Title') }}
                    </CardTitle>
                  </div>
                  <Badge variant="outline" class="font-mono text-[11px]">
                    {{ $t('landing.bentoOrbitTag') }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ $t('landing.bento1Desc') }}
                </CardDescription>
              </CardHeader>

              <CardContent class="pt-0">
                <div
                  class="grid grid-cols-1 items-stretch gap-4 rounded-lg border border-border/70 bg-muted/25 p-3.5 lg:grid-cols-12"
                >
                  <!-- Profile Selector Stack -->
                  <div class="flex flex-col justify-center gap-2 lg:col-span-4">
                    <button
                      v-for="profile in PROFILE_SANDBOXES"
                      :key="profile.id"
                      type="button"
                      :data-active="
                        activeProfile.id === profile.id || undefined
                      "
                      class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-3 py-2.5 text-left transition-colors hover:border-foreground/30 data-active:border-primary data-active:bg-background"
                      @click="selectedProfileId = profile.id"
                      @mouseenter="selectedProfileId = profile.id"
                    >
                      <div class="flex min-w-0 items-center gap-2.5">
                        <span
                          class="size-2 shrink-0 rounded-full"
                          :class="
                            profile.proxyHealthy
                              ? 'bg-emerald-500'
                              : 'bg-destructive'
                          "
                        ></span>
                        <div class="flex min-w-0 flex-col">
                          <span
                            class="truncate font-mono text-xs font-medium text-foreground"
                          >
                            {{ profile.name }}
                          </span>
                          <span
                            class="truncate font-mono text-[10px] text-muted-foreground"
                          >
                            {{ profile.osTag }}
                          </span>
                        </div>
                      </div>
                      <Badge
                        :variant="
                          profile.proxyHealthy ? 'secondary' : 'destructive'
                        "
                        class="shrink-0 font-mono text-[10px]"
                      >
                        {{ profile.proxyHealthy ? 'OK' : 'DROP' }}
                      </Badge>
                    </button>
                  </div>

                  <!-- Animated Connector SVG -->
                  <div
                    aria-hidden="true"
                    class="hidden items-center justify-center lg:col-span-2 lg:flex"
                  >
                    <svg viewBox="0 0 120 120" class="h-28 w-full">
                      <path
                        d="M 4 22 C 52 22 60 60 116 60"
                        fill="none"
                        stroke="currentColor"
                        :stroke-width="activeProfile.id === 'macos' ? 1.8 : 1"
                        :class="[
                          activeProfile.id === 'macos'
                            ? 'landing-orbit-dash text-primary'
                            : 'text-border',
                        ]"
                      />
                      <path
                        d="M 4 60 L 116 60"
                        fill="none"
                        stroke="currentColor"
                        :stroke-width="activeProfile.id === 'win11' ? 1.8 : 1"
                        :class="[
                          activeProfile.id === 'win11'
                            ? 'landing-orbit-dash text-primary'
                            : 'text-border',
                        ]"
                      />
                      <path
                        d="M 4 98 C 52 98 60 60 116 60"
                        fill="none"
                        stroke="currentColor"
                        :stroke-width="activeProfile.id === 'guard' ? 1.8 : 1"
                        :class="[
                          activeProfile.id === 'guard'
                            ? 'landing-orbit-dash text-destructive'
                            : 'text-border',
                        ]"
                      />
                    </svg>
                  </div>

                  <!-- Chromium Runtime Inspector Panel -->
                  <div
                    class="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-3.5 lg:col-span-6"
                  >
                    <div
                      class="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5"
                    >
                      <div class="flex items-center gap-2">
                        <FolderLock class="size-3.5 text-primary" />
                        <span
                          class="font-mono text-xs font-semibold text-foreground"
                        >
                          {{ activeProfile.name }}
                        </span>
                      </div>
                      <Badge
                        :variant="
                          activeProfile.proxyHealthy
                            ? 'secondary'
                            : 'destructive'
                        "
                        class="font-mono text-[10px]"
                      >
                        {{
                          activeProfile.proxyHealthy
                            ? $t('landing.bentoCorePass')
                            : $t('landing.bentoCoreFail')
                        }}
                      </Badge>
                    </div>

                    <div class="flex flex-col gap-2 font-mono text-[11px]">
                      <div class="flex items-center justify-between gap-3">
                        <span class="shrink-0 text-muted-foreground">
                          {{ $t('landing.bentoCoreFolderLabel') }}
                        </span>
                        <span class="truncate text-foreground">
                          {{ activeProfile.folder }}
                        </span>
                      </div>

                      <div class="flex items-center justify-between gap-3">
                        <span class="shrink-0 text-muted-foreground">
                          {{ $t('landing.bentoCoreSeedLabel') }}
                        </span>
                        <span class="truncate text-foreground">
                          {{ activeProfile.seed }}
                        </span>
                      </div>

                      <div class="flex items-center justify-between gap-3">
                        <span class="shrink-0 text-muted-foreground">
                          {{ $t('landing.bentoCoreCdpLabel') }}
                        </span>
                        <span
                          class="truncate"
                          :class="
                            activeProfile.proxyHealthy
                              ? 'text-foreground'
                              : 'text-destructive'
                          "
                        >
                          {{ activeProfile.cdp }}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </SpotlightCard>
          </div>
        </ScrollReveal>

        <!-- Card 2: Multi-Window Sync 2x2 Interactive Grid -->
        <ScrollReveal :delay-ms="80">
          <div class="landing-bento-frame h-full">
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tr"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-bl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-br"
            ></span>

            <SpotlightCard class="h-full gap-4 py-5" glow-color="emerald">
              <CardHeader class="gap-2 pb-0">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <div
                      class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                    >
                      <Layers class="size-4" />
                    </div>
                    <CardTitle class="text-sm font-semibold">
                      {{ $t('landing.bento2Title') }}
                    </CardTitle>
                  </div>
                  <Badge variant="secondary" class="font-mono text-[10px]">
                    {{ $t('landing.bentoSyncBadge') }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ $t('landing.bento2Desc') }}
                </CardDescription>
              </CardHeader>

              <CardContent class="mt-auto pt-0">
                <div
                  class="flex flex-col gap-2.5 rounded-lg border border-border/70 bg-muted/25 p-3"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-[10px] text-muted-foreground">
                      {{ $t('landing.bentoSyncActiveStatus') }} · #{{
                        syncPulseCount
                      }}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      class="h-6 px-2 font-mono text-[10px]"
                      @click="triggerWindowSync"
                    >
                      <MousePointerClick class="size-3" />
                      <span>{{ $t('landing.bentoSyncActionLabel') }}</span>
                    </Button>
                  </div>

                  <!-- 2x2 Tiled Browser Grid (0 gap desktop style) -->
                  <div
                    class="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border"
                  >
                    <div
                      v-for="win in TILED_WINDOWS"
                      :key="win.id"
                      class="flex flex-col gap-2 bg-card p-2.5 transition-colors"
                      :class="syncAnimating && 'bg-primary/5'"
                    >
                      <div
                        class="flex items-center justify-between gap-1 font-mono text-[10px]"
                      >
                        <span class="font-medium text-foreground">
                          {{ win.profile }}
                        </span>
                        <Badge
                          :variant="win.isLeader ? 'default' : 'outline'"
                          class="h-4 px-1.5 text-[9px]"
                        >
                          {{
                            win.isLeader
                              ? $t('landing.bentoSyncLeaderTag')
                              : win.label
                          }}
                        </Badge>
                      </div>

                      <div
                        class="flex items-center justify-between rounded border border-border/70 bg-muted/40 px-2 py-1 font-mono text-[10px]"
                      >
                        <span class="truncate text-muted-foreground">
                          click #{{ syncPulseCount }}
                        </span>
                        <span
                          class="size-2 shrink-0 rounded-full transition-transform duration-300"
                          :class="
                            syncAnimating
                              ? 'scale-125 bg-emerald-500'
                              : 'bg-primary/60'
                          "
                        ></span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </SpotlightCard>
          </div>
        </ScrollReveal>

        <!-- Card 3: Approval Gates Interactive Checkpoint -->
        <ScrollReveal :delay-ms="140">
          <div class="landing-bento-frame h-full">
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tr"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-bl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-br"
            ></span>

            <SpotlightCard class="h-full gap-4 py-5" glow-color="amber">
              <CardHeader class="gap-2 pb-0">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <div
                      class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                    >
                      <ShieldCheck class="size-4" />
                    </div>
                    <CardTitle class="text-sm font-semibold">
                      {{ $t('landing.bento3Title') }}
                    </CardTitle>
                  </div>
                  <Badge variant="outline" class="font-mono text-[10px]">
                    {{ $t('landing.bentoGateBadge') }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ $t('landing.bento3Desc') }}
                </CardDescription>
              </CardHeader>

              <CardContent class="mt-auto pt-0">
                <div
                  class="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/25 p-3 font-mono text-[11px]"
                >
                  <Queue class="border-border/60 bg-card/90 p-1.5 shadow-none">
                    <ul class="flex flex-col gap-0.5">
                      <QueueItem class="px-2 py-1 text-xs">
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex min-w-0 items-center gap-2">
                            <QueueItemIndicator completed />
                            <QueueItemContent
                              completed
                              class="truncate text-xs"
                            >
                              1. {{ $t('landing.bentoGateStep1') }}
                            </QueueItemContent>
                          </div>
                          <Badge
                            variant="secondary"
                            class="shrink-0 text-[9px]"
                          >
                            {{ $t('landing.bentoGateAuto') }}
                          </Badge>
                        </div>
                      </QueueItem>
                      <QueueItem class="px-2 py-1 text-xs">
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex min-w-0 items-center gap-2">
                            <QueueItemIndicator completed />
                            <QueueItemContent
                              completed
                              class="truncate text-xs"
                            >
                              2. {{ $t('landing.bentoGateStep2') }}
                            </QueueItemContent>
                          </div>
                          <Badge
                            variant="secondary"
                            class="shrink-0 text-[9px]"
                          >
                            {{ $t('landing.bentoGateAuto') }}
                          </Badge>
                        </div>
                      </QueueItem>
                    </ul>
                  </Queue>

                  <!-- AI Elements Confirmation Gate -->
                  <Confirmation
                    :approval="gateApproval"
                    :state="gateAiState"
                    class="gap-2 bg-card p-2.5"
                    :class="[
                      gateState === 'paused' && 'border-amber-500/50',
                      gateState === 'approved' && 'border-emerald-500/50',
                      gateState === 'denied' && 'border-destructive/50',
                    ]"
                  >
                    <ConfirmationTitle
                      class="flex items-center justify-between gap-2 font-sans text-xs font-medium text-foreground"
                    >
                      <span class="flex min-w-0 items-center gap-1.5">
                        <ShieldAlert
                          v-if="gateState === 'paused'"
                          class="size-3.5 shrink-0 text-amber-500"
                        />
                        <Check
                          v-else-if="gateState === 'approved'"
                          class="size-3.5 shrink-0 text-emerald-500"
                        />
                        <X v-else class="size-3.5 shrink-0 text-destructive" />
                        <span
                          class="truncate"
                          :class="{ shimmer: gateState === 'paused' }"
                        >
                          3. {{ $t('landing.bentoGateStep3') }}
                        </span>
                      </span>
                      <Badge
                        :variant="
                          gateState === 'paused'
                            ? 'outline'
                            : gateState === 'approved'
                              ? 'secondary'
                              : 'destructive'
                        "
                        class="shrink-0 font-mono text-[9px]"
                      >
                        {{
                          gateState === 'paused'
                            ? $t('landing.bentoGatePaused')
                            : gateState === 'approved'
                              ? $t('landing.bentoGateApproved')
                              : $t('landing.bentoGateDenied')
                        }}
                      </Badge>
                    </ConfirmationTitle>

                    <ConfirmationRequest>
                      <div
                        class="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span
                          class="font-sans text-[11px] text-muted-foreground"
                        >
                          {{ $t('landing.bentoGatePrompt') }}
                        </span>
                        <ConfirmationActions>
                          <ConfirmationAction
                            size="sm"
                            class="h-6 px-2 text-[10px]"
                            @click="gateState = 'approved'"
                          >
                            {{ $t('landing.bentoGateApproveBtn') }}
                          </ConfirmationAction>
                          <ConfirmationAction
                            size="sm"
                            variant="outline"
                            class="h-6 px-2 text-[10px]"
                            @click="gateState = 'denied'"
                          >
                            {{ $t('landing.bentoGateDenyBtn') }}
                          </ConfirmationAction>
                        </ConfirmationActions>
                      </div>
                    </ConfirmationRequest>

                    <ConfirmationAccepted>
                      <div
                        class="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span
                          class="font-sans text-[11px] text-muted-foreground"
                        >
                          {{ $t('landing.bentoGatePrompt') }}
                        </span>
                        <ConfirmationAction
                          size="sm"
                          variant="ghost"
                          class="h-6 px-2 text-[10px]"
                          @click="gateState = 'paused'"
                        >
                          <RotateCcw data-icon="inline-start" />
                          <span>{{ $t('landing.bentoGateResetBtn') }}</span>
                        </ConfirmationAction>
                      </div>
                    </ConfirmationAccepted>

                    <ConfirmationRejected>
                      <div
                        class="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span
                          class="font-sans text-[11px] text-muted-foreground"
                        >
                          {{ $t('landing.bentoGatePrompt') }}
                        </span>
                        <ConfirmationAction
                          size="sm"
                          variant="ghost"
                          class="h-6 px-2 text-[10px]"
                          @click="gateState = 'paused'"
                        >
                          <RotateCcw data-icon="inline-start" />
                          <span>{{ $t('landing.bentoGateResetBtn') }}</span>
                        </ConfirmationAction>
                      </div>
                    </ConfirmationRejected>
                  </Confirmation>
                </div>
              </CardContent>
            </SpotlightCard>
          </div>
        </ScrollReveal>
      </div>
    </div>
  </section>
</template>
