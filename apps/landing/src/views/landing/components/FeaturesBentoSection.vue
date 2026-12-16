<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import {
  Badge,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { Cpu, Layers, ShieldCheck } from '@lucide/vue';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'FeaturesBentoSection' });

interface ProfileNode {
  id: string;
  label: string;
  path: string;
  y: number;
}

const PROFILE_NODES: ProfileNode[] = [
  {
    id: 'us',
    label: 'Storefront-US',
    path: 'M 142 36 C 210 36 226 82 288 82',
    y: 36,
  },
  { id: 'eu', label: 'Campaign-EU', path: 'M 142 82 L 288 82', y: 82 },
  {
    id: 'qa',
    label: 'QA-Monitor-04',
    path: 'M 142 128 C 210 128 226 82 288 82',
    y: 128,
  },
];

interface HubTool {
  id: string;
  key: string;
  path: string;
  x: number;
  y: number;
}

const HUB_TOOLS: HubTool[] = [
  {
    id: 'chromium',
    key: 'Chromium',
    path: 'M 64 38 L 116 38 L 116 70 L 136 70',
    x: 20,
    y: 24,
  },
  {
    id: 'mcp',
    key: 'DevTools MCP',
    path: 'M 236 38 L 184 38 L 184 70 L 164 70',
    x: 212,
    y: 24,
  },
  {
    id: 'proxy',
    key: 'Proxy Pool',
    path: 'M 64 102 L 116 102 L 116 70 L 136 70',
    x: 20,
    y: 88,
  },
  {
    id: 'vault',
    key: 'AES Vault',
    path: 'M 236 102 L 184 102 L 184 70 L 164 70',
    x: 212,
    y: 88,
  },
];

interface ScrubberPoint {
  badgeKey: string;
  risk: number;
  stepKey: string;
  x: number;
  y: number;
}

const SCRUB_POINTS: ScrubberPoint[] = [
  {
    badgeKey: 'landing.bentoScrubStep1',
    risk: 18,
    stepKey: '1. Launch',
    x: 32,
    y: 98,
  },
  {
    badgeKey: 'landing.bentoScrubStep2',
    risk: 36,
    stepKey: '2. Session',
    x: 108,
    y: 78,
  },
  {
    badgeKey: 'landing.bentoScrubStep3',
    risk: 62,
    stepKey: '3. Form',
    x: 184,
    y: 56,
  },
  {
    badgeKey: 'landing.bentoScrubStep4',
    risk: 94,
    stepKey: '4. Gate',
    x: 262,
    y: 26,
  },
];

const selectedProfileId = ref<string>('us');
const activeHubIndex = ref(1);
const scrubIndex = ref(3);
const hubHoverPaused = ref(false);
let hubCycleTimer: ReturnType<typeof setInterval> | undefined;

const DEFAULT_HUB_TOOL: HubTool = {
  id: 'cdp',
  key: 'CDP Driver',
  path: 'M 64 38 L 116 38 L 116 64 L 136 64',
  x: 20,
  y: 26,
};

const DEFAULT_SCRUB_POINT: ScrubberPoint = {
  badgeKey: 'landing.bentoScrubStep4',
  risk: 94,
  stepKey: '4. Gate',
  x: 262,
  y: 26,
};

const activeHubTool = computed(
  () => HUB_TOOLS[activeHubIndex.value] ?? HUB_TOOLS[0] ?? DEFAULT_HUB_TOOL,
);
const activeScrubPoint = computed(
  () =>
    SCRUB_POINTS[scrubIndex.value] ?? SCRUB_POINTS[3] ?? DEFAULT_SCRUB_POINT,
);

function startHubCycle() {
  if (typeof window === 'undefined') {
    return;
  }
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    return;
  }
  hubCycleTimer = setInterval(() => {
    if (!hubHoverPaused.value) {
      activeHubIndex.value = (activeHubIndex.value + 1) % HUB_TOOLS.length;
    }
  }, 2400);
}

onMounted(() => {
  startHubCycle();
});

onBeforeUnmount(() => {
  if (hubCycleTimer) {
    clearInterval(hubCycleTimer);
    hubCycleTimer = undefined;
  }
});

function handleScrubMove(event: PointerEvent) {
  const target = event.currentTarget;
  if (!(target instanceof SVGSVGElement)) {
    return;
  }
  const rect = target.getBoundingClientRect();
  if (rect.width <= 0) {
    return;
  }
  const ratio = Math.min(
    Math.max((event.clientX - rect.left) / rect.width, 0),
    1,
  );
  const svgX = ratio * 300;
  let closestIdx = 0;
  let minDistance = Number.POSITIVE_INFINITY;
  for (const [idx, point] of SCRUB_POINTS.entries()) {
    const dist = Math.abs(point.x - svgX);
    if (dist < minDistance) {
      minDistance = dist;
      closestIdx = idx;
    }
  }
  scrubIndex.value = closestIdx;
}
</script>

<template>
  <section
    id="features"
    data-section="features"
    class="flex scroll-mt-20 flex-col gap-6"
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
      <!-- Card 1 (Wide): Isolated Profile Fleet & Multi-Window Sync -->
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
              <div class="rounded-lg border border-border/70 bg-muted/25 p-3">
                <svg
                  viewBox="0 0 640 164"
                  class="h-auto w-full select-none"
                  role="img"
                  :aria-label="$t('landing.bento1Title')"
                >
                  <defs>
                    <radialGradient id="opn-hub-glow" cx="50%" cy="50%" r="50%">
                      <stop
                        offset="0%"
                        stop-color="currentColor"
                        stop-opacity="0.16"
                      />
                      <stop
                        offset="100%"
                        stop-color="currentColor"
                        stop-opacity="0"
                      />
                    </radialGradient>
                  </defs>

                  <circle
                    cx="330"
                    cy="82"
                    r="66"
                    fill="url(#opn-hub-glow)"
                    class="text-primary"
                  />

                  <g
                    v-for="node in PROFILE_NODES"
                    :key="node.id"
                    class="cursor-pointer"
                    @mouseenter="selectedProfileId = node.id"
                    @click="selectedProfileId = node.id"
                  >
                    <path
                      :d="node.path"
                      fill="none"
                      stroke="currentColor"
                      :stroke-width="selectedProfileId === node.id ? 1.8 : 1.1"
                      class="landing-orbit-dash transition-colors"
                      :class="[
                        selectedProfileId === node.id
                          ? 'text-primary'
                          : 'text-border',
                      ]"
                    />
                    <rect
                      x="18"
                      :y="node.y - 16"
                      width="124"
                      height="32"
                      rx="8"
                      fill="hsl(var(--card))"
                      stroke="currentColor"
                      :stroke-width="selectedProfileId === node.id ? 1.5 : 1"
                      :class="
                        selectedProfileId === node.id
                          ? 'text-primary'
                          : 'text-border'
                      "
                    />
                    <circle
                      cx="33"
                      :cy="node.y"
                      r="3.5"
                      class="fill-emerald-500"
                    />
                    <circle
                      v-if="selectedProfileId === node.id"
                      cx="33"
                      :cy="node.y"
                      r="5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.2"
                      class="landing-orbit-pulse text-emerald-500"
                    />
                    <text
                      x="45"
                      :y="node.y + 4"
                      fill="hsl(var(--foreground))"
                      class="font-mono text-[10.5px] font-medium"
                    >
                      {{ node.label }}
                    </text>
                  </g>

                  <!-- Output lane to stacked window grid report -->
                  <path
                    d="M 372 82 L 462 82"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    class="landing-orbit-dash text-primary"
                  />

                  <!-- Central Gateway Hub -->
                  <g>
                    <rect
                      x="288"
                      y="58"
                      width="84"
                      height="48"
                      rx="10"
                      fill="hsl(var(--background))"
                      stroke="hsl(var(--border))"
                      stroke-width="1.2"
                    />
                    <text
                      x="330"
                      y="79"
                      text-anchor="middle"
                      fill="hsl(var(--foreground))"
                      class="font-mono text-[11px] font-semibold tracking-wide"
                    >
                      OPN CORE
                    </text>
                    <text
                      x="330"
                      y="95"
                      text-anchor="middle"
                      fill="hsl(var(--muted-foreground))"
                      class="font-mono text-[9px]"
                    >
                      ISOLATED
                    </text>
                  </g>

                  <!-- Stacked Grid Report Sheet -->
                  <g>
                    <rect
                      x="472"
                      y="24"
                      width="148"
                      height="112"
                      rx="9"
                      fill="hsl(var(--muted))"
                      stroke="hsl(var(--border))"
                      stroke-width="1"
                      transform="rotate(2.5 546 80)"
                    />
                    <rect
                      x="462"
                      y="28"
                      width="148"
                      height="112"
                      rx="9"
                      fill="hsl(var(--card))"
                      stroke="hsl(var(--border))"
                      stroke-width="1.2"
                    />
                    <text
                      x="476"
                      y="47"
                      fill="hsl(var(--muted-foreground))"
                      class="font-mono text-[9px] font-medium"
                    >
                      GRID 3x3 · LOCAL
                    </text>
                    <rect
                      x="476"
                      y="56"
                      width="36"
                      height="24"
                      rx="4"
                      fill="hsl(var(--primary) / 14%)"
                      stroke="hsl(var(--primary) / 45%)"
                    />
                    <rect
                      x="518"
                      y="56"
                      width="36"
                      height="24"
                      rx="4"
                      fill="hsl(var(--muted))"
                      stroke="hsl(var(--border))"
                    />
                    <rect
                      x="560"
                      y="56"
                      width="36"
                      height="24"
                      rx="4"
                      fill="hsl(var(--muted))"
                      stroke="hsl(var(--border))"
                    />
                    <rect
                      x="476"
                      y="86"
                      width="120"
                      height="8"
                      rx="3"
                      fill="hsl(var(--muted))"
                    />
                    <rect
                      x="476"
                      y="102"
                      width="88"
                      height="8"
                      rx="3"
                      fill="hsl(var(--primary) / 28%)"
                    />
                    <text
                      x="476"
                      y="126"
                      fill="hsl(var(--foreground))"
                      class="font-mono text-[9.5px] font-medium"
                    >
                      {{
                        PROFILE_NODES.find((p) => p.id === selectedProfileId)
                          ?.label
                      }}
                    </text>
                  </g>
                </svg>
              </div>
            </CardContent>
          </SpotlightCard>
        </div>
      </ScrollReveal>

      <!-- Card 2: Multi-Window & Local MCP Hub -->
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
                  {{ $t('landing.bentoHubSyncPrefix') }} ·
                  {{ activeHubTool.key }}
                </Badge>
              </div>
              <CardDescription class="text-xs leading-relaxed">
                {{ $t('landing.bento2Desc') }}
              </CardDescription>
            </CardHeader>

            <CardContent class="mt-auto pt-0">
              <div
                class="rounded-lg border border-border/70 bg-muted/25 p-3"
                @mouseenter="hubHoverPaused = true"
                @mouseleave="hubHoverPaused = false"
              >
                <svg
                  viewBox="0 0 300 132"
                  class="h-auto w-full select-none"
                  role="img"
                  :aria-label="$t('landing.bento2Title')"
                >
                  <g v-for="(tool, idx) in HUB_TOOLS" :key="tool.id">
                    <path
                      :d="tool.path"
                      fill="none"
                      stroke="currentColor"
                      :stroke-width="activeHubIndex === idx ? 1.8 : 1"
                      :class="
                        activeHubIndex === idx ? 'text-primary' : 'text-border'
                      "
                    />
                    <circle
                      v-if="activeHubIndex === idx"
                      r="3"
                      class="fill-primary"
                    >
                      <animateMotion
                        dur="1.15s"
                        repeatCount="indefinite"
                        :path="tool.path"
                      />
                    </circle>
                  </g>

                  <!-- Central OPN Hub -->
                  <rect
                    x="136"
                    y="54"
                    width="28"
                    height="28"
                    rx="7"
                    fill="hsl(var(--background))"
                    stroke="hsl(var(--primary))"
                    stroke-width="1.3"
                  />
                  <text
                    x="150"
                    y="72"
                    text-anchor="middle"
                    fill="hsl(var(--foreground))"
                    class="font-mono text-[10px] font-bold"
                  >
                    OPN
                  </text>

                  <!-- Tool Nodes -->
                  <g
                    v-for="(tool, idx) in HUB_TOOLS"
                    :key="`box-${tool.id}`"
                    class="cursor-pointer"
                    @click="activeHubIndex = idx"
                    @mouseenter="activeHubIndex = idx"
                  >
                    <rect
                      :x="tool.x"
                      :y="tool.y"
                      width="68"
                      height="26"
                      rx="6"
                      fill="hsl(var(--card))"
                      stroke="currentColor"
                      :stroke-width="activeHubIndex === idx ? 1.5 : 1"
                      :class="
                        activeHubIndex === idx ? 'text-primary' : 'text-border'
                      "
                    />
                    <text
                      :x="tool.x + 34"
                      :y="tool.y + 16.5"
                      text-anchor="middle"
                      fill="hsl(var(--foreground))"
                      class="font-mono text-[9.5px] font-medium"
                    >
                      {{ tool.key }}
                    </text>
                  </g>
                </svg>
              </div>
            </CardContent>
          </SpotlightCard>
        </div>
      </ScrollReveal>

      <!-- Card 3: Approval Gates & Scrubbable Risk Checkpoints -->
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
                  {{ $t(activeScrubPoint.badgeKey) }}
                </Badge>
              </div>
              <CardDescription class="text-xs leading-relaxed">
                {{ $t('landing.bento3Desc') }}
              </CardDescription>
            </CardHeader>

            <CardContent class="mt-auto pt-0">
              <div class="rounded-lg border border-border/70 bg-muted/25 p-3">
                <svg
                  viewBox="0 0 300 132"
                  class="h-auto w-full cursor-crosshair select-none"
                  role="img"
                  :aria-label="$t('landing.bento3Title')"
                  @pointermove="handleScrubMove"
                  @pointerleave="scrubIndex = 3"
                >
                  <defs>
                    <linearGradient
                      id="opn-gate-area"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stop-color="currentColor"
                        stop-opacity="0.22"
                      />
                      <stop
                        offset="100%"
                        stop-color="currentColor"
                        stop-opacity="0"
                      />
                    </linearGradient>
                  </defs>

                  <!-- Gridlines -->
                  <line
                    v-for="y in [34, 68, 102]"
                    :key="y"
                    x1="16"
                    :y1="y"
                    x2="284"
                    :y2="y"
                    stroke="hsl(var(--border))"
                    stroke-width="1"
                  />

                  <!-- Gate Threshold Divider -->
                  <line
                    x1="224"
                    y1="14"
                    x2="224"
                    y2="110"
                    stroke="hsl(var(--muted-foreground))"
                    stroke-dasharray="3 3"
                    stroke-width="1"
                  />
                  <text
                    x="228"
                    y="22"
                    fill="hsl(var(--muted-foreground))"
                    class="font-mono text-[8.5px]"
                  >
                    GATE
                  </text>

                  <!-- Curve & Area -->
                  <path
                    d="M 32 98 C 68 92, 82 82, 108 78 C 138 72, 158 64, 184 56 C 214 46, 238 34, 262 26 L 262 110 L 32 110 Z"
                    fill="url(#opn-gate-area)"
                    class="text-primary"
                  />
                  <path
                    d="M 32 98 C 68 92, 82 82, 108 78 C 138 72, 158 64, 184 56 C 214 46, 238 34, 262 26"
                    fill="none"
                    stroke="hsl(var(--foreground))"
                    stroke-width="1.8"
                    stroke-linecap="round"
                  />

                  <!-- Interactive Vertical Crosshair & Active Node -->
                  <line
                    :x1="activeScrubPoint.x"
                    y1="14"
                    :x2="activeScrubPoint.x"
                    y2="110"
                    stroke="hsl(var(--primary))"
                    stroke-width="1.1"
                  />
                  <circle
                    :cx="activeScrubPoint.x"
                    :cy="activeScrubPoint.y"
                    r="4.5"
                    fill="hsl(var(--background))"
                    stroke="hsl(var(--foreground))"
                    stroke-width="2"
                  />

                  <!-- Inverted Pill Readout -->
                  <g
                    :transform="`translate(${Math.min(activeScrubPoint.x - 28, 206)}, ${Math.max(activeScrubPoint.y - 24, 6)})`"
                  >
                    <rect
                      width="76"
                      height="17"
                      rx="4"
                      fill="hsl(var(--foreground))"
                    />
                    <text
                      x="38"
                      y="11.5"
                      text-anchor="middle"
                      fill="hsl(var(--background))"
                      class="font-mono text-[8.5px] font-semibold"
                    >
                      {{ activeScrubPoint.stepKey }}
                    </text>
                  </g>

                  <!-- Axis Step Labels -->
                  <text
                    v-for="pt in SCRUB_POINTS"
                    :key="pt.stepKey"
                    :x="pt.x"
                    y="124"
                    text-anchor="middle"
                    :fill="
                      activeScrubPoint.stepKey === pt.stepKey
                        ? 'hsl(var(--foreground))'
                        : 'hsl(var(--muted-foreground))'
                    "
                    class="font-mono text-[8.5px]"
                  >
                    {{ pt.stepKey }}
                  </text>
                </svg>
              </div>
            </CardContent>
          </SpotlightCard>
        </div>
      </ScrollReveal>
    </div>
  </section>
</template>
