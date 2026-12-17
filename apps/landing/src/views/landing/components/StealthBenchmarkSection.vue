<script setup lang="ts">
import { computed, ref } from 'vue';

import {
  Badge,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
} from '@operon-core/shadcn-ui';

import { CheckCircle2, ShieldAlert, ShieldCheck, Terminal } from '@lucide/vue';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'StealthBenchmarkSection' });

interface CheckSuite {
  categoryKey: string;
  id: string;
  name: string;
  probes: Array<{
    operonValue: string;
    signal: string;
    standardValue: string;
  }>;
  score: string;
  summaryKey: string;
}

const DEFAULT_SUITE: CheckSuite = {
  categoryKey: 'landing.stealthCatBotd',
  id: 'botd',
  name: 'FingerprintJS BotD',
  probes: [
    {
      operonValue: 'clean (0 signals)',
      signal: 'BotD Engine (23 checks)',
      standardValue: 'automation detected',
    },
    {
      operonValue: 'false (native getter)',
      signal: 'navigator.webdriver',
      standardValue: 'true (flagged)',
    },
    {
      operonValue: 'consistent native UA',
      signal: 'Headless / UA tokens',
      standardValue: 'HeadlessChrome leak',
    },
  ],
  score: 'Clean · 23/23',
  summaryKey: 'landing.stealthSuiteBotdDesc',
};

const CHECK_SUITES: CheckSuite[] = [
  DEFAULT_SUITE,
  {
    categoryKey: 'landing.stealthCatWorker',
    id: 'creepjs',
    name: 'CreepJS',
    probes: [
      {
        operonValue: 'match main thread',
        signal: 'Worker & Font Hash',
        standardValue: 'thread mismatch',
      },
      {
        operonValue: 'native GPU renderer',
        signal: 'WebGL Vendor / Renderer',
        standardValue: 'SwiftShader flagged',
      },
      {
        operonValue: 'consistent per profile',
        signal: 'ClientRects & Audio',
        standardValue: 'host shared hash',
      },
    ],
    score: 'Grade A+',
    summaryKey: 'landing.stealthSuiteCreepDesc',
  },
  {
    categoryKey: 'landing.stealthCatCdp',
    id: 'rebrowser',
    name: 'Rebrowser CDP',
    probes: [
      {
        operonValue: 'zero stack leak',
        signal: 'Runtime.enable Stack',
        standardValue: 'Error().stack leaked',
      },
      {
        operonValue: 'intact native proto',
        signal: 'Function.toString Probe',
        standardValue: 'patched prototype',
      },
      {
        operonValue: 'isolated context',
        signal: 'Execution World Leak',
        standardValue: 'global hook visible',
      },
    ],
    score: '0 CDP Leaks',
    summaryKey: 'landing.stealthSuiteRebrowserDesc',
  },
  {
    categoryKey: 'landing.stealthCatLeak',
    id: 'pixelscan',
    name: 'Pixelscan',
    probes: [
      {
        operonValue: 'aligned OS & Hints',
        signal: 'User-Agent vs Sec-CH',
        standardValue: 'platform mismatch',
      },
      {
        operonValue: 'matched proxy geo',
        signal: 'Timezone & Intl Locale',
        standardValue: 'host TZ exposed',
      },
      {
        operonValue: 'steady per folder',
        signal: 'Canvas Seed Stability',
        standardValue: 'no isolation',
      },
    ],
    score: 'Consistent',
    summaryKey: 'landing.stealthSuitePixelDesc',
  },
  {
    categoryKey: 'landing.stealthCatNetwork',
    id: 'browserleaks',
    name: 'BrowserLeaks',
    probes: [
      {
        operonValue: 'verified proxy route',
        signal: 'WebRTC & IP Check',
        standardValue: 'local IP leaked',
      },
      {
        operonValue: 'unique per workspace',
        signal: 'Canvas & Audio Fingerprint',
        standardValue: 'identical across tabs',
      },
      {
        operonValue: 'matched hardware seed',
        signal: 'Hardware Concurrency',
        standardValue: 'raw host specs',
      },
    ],
    score: 'Isolated',
    summaryKey: 'landing.stealthSuiteLeaksDesc',
  },
  {
    categoryKey: 'landing.stealthCatDriver',
    id: 'sannysoft',
    name: 'Sannysoft',
    probes: [
      {
        operonValue: 'passed (undefined)',
        signal: 'WebDriver & cdc_ Tokens',
        standardValue: 'failed (detected)',
      },
      {
        operonValue: 'native plugin array',
        signal: 'Plugins & MimeTypes',
        standardValue: 'empty headless list',
      },
      {
        operonValue: 'standard outer dims',
        signal: 'Window Outer / Inner Size',
        standardValue: '0x0 headless frame',
      },
    ],
    score: 'Passed',
    summaryKey: 'landing.stealthSuiteSannyDesc',
  },
];

const selectedSuiteId = ref(DEFAULT_SUITE.id);

const activeSuite = computed(
  () =>
    CHECK_SUITES.find((suite) => suite.id === selectedSuiteId.value) ??
    DEFAULT_SUITE,
);
</script>

<template>
  <section
    id="stealth"
    data-section="stealth"
    class="w-full scroll-mt-20 border-b border-border/50 bg-muted/20 py-14 sm:py-20"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 sm:px-8 lg:px-10"
    >
      <ScrollReveal class="flex flex-col gap-2">
        <Badge variant="outline" class="w-fit">
          {{ $t('landing.stealthBadge') }}
        </Badge>
        <h2
          class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {{ $t('landing.stealthTitle') }}
        </h2>
        <p class="max-w-2xl text-sm text-muted-foreground">
          {{ $t('landing.stealthSubtitle') }}
        </p>
      </ScrollReveal>

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- 6 Popular Check Suites Selector Grid -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
          <button
            v-for="suite in CHECK_SUITES"
            :key="suite.id"
            type="button"
            :data-active="activeSuite.id === suite.id || undefined"
            class="flex cursor-pointer flex-col justify-between gap-3 rounded-xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-foreground/30 data-active:border-primary data-active:bg-background data-active:shadow-xs"
            @click="selectedSuiteId = suite.id"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-col gap-1">
                <span class="text-sm font-semibold text-foreground">
                  {{ suite.name }}
                </span>
                <span class="font-mono text-[11px] text-muted-foreground">
                  {{ $t(suite.categoryKey) }}
                </span>
              </div>
              <Badge variant="secondary" class="shrink-0 font-mono text-[10px]">
                {{ suite.score }}
              </Badge>
            </div>
            <p class="text-xs leading-relaxed text-muted-foreground">
              {{ $t(suite.summaryKey) }}
            </p>
          </button>
        </div>

        <!-- Live Comparison Matrix for Selected Checker -->
        <SpotlightCard
          class="gap-0 overflow-hidden py-0 lg:col-span-6"
          glow-color="neutral"
          outer-glow
        >
          <CardHeader
            class="flex flex-row items-center justify-between gap-2 border-b border-border/60 bg-muted/30 px-5 py-4"
          >
            <div class="flex items-center gap-2.5">
              <div
                class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"
              >
                <ShieldCheck class="size-4" />
              </div>
              <div>
                <CardTitle class="text-sm font-semibold">
                  {{ activeSuite.name }}
                </CardTitle>
                <CardDescription class="text-xs">
                  {{ $t('landing.stealthMatrixSubtitle') }}
                </CardDescription>
              </div>
            </div>
            <Badge variant="secondary" class="font-mono text-xs">
              {{ activeSuite.score }}
            </Badge>
          </CardHeader>

          <CardContent class="flex flex-1 flex-col justify-between gap-4 p-5">
            <div class="flex flex-col gap-2.5">
              <div
                class="grid grid-cols-12 gap-2 px-2 font-mono text-[10px] text-muted-foreground uppercase"
              >
                <span class="col-span-4">
                  {{ $t('landing.stealthColSignal') }}
                </span>
                <span class="col-span-4">
                  {{ $t('landing.stealthColStandard') }}
                </span>
                <span class="col-span-4">
                  {{ $t('landing.stealthColOperon') }}
                </span>
              </div>

              <Separator />

              <div
                v-for="probe in activeSuite.probes"
                :key="probe.signal"
                class="grid grid-cols-12 items-center gap-2 rounded-lg border border-border/60 bg-muted/25 px-3 py-2.5 text-xs"
              >
                <span class="col-span-4 font-medium text-foreground">
                  {{ probe.signal }}
                </span>
                <span
                  class="col-span-4 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground"
                >
                  <ShieldAlert class="size-3 shrink-0" />
                  <span class="truncate">{{ probe.standardValue }}</span>
                </span>
                <span
                  class="col-span-4 flex items-center gap-1.5 font-mono text-[11px] font-medium text-foreground"
                >
                  <CheckCircle2 class="size-3 shrink-0 text-foreground" />
                  <span class="truncate">{{ probe.operonValue }}</span>
                </span>
              </div>
            </div>

            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/35 px-3 py-2 font-mono text-[11px] text-muted-foreground"
            >
              <span class="flex items-center gap-1.5 text-foreground">
                <Terminal class="size-3.5 text-primary" />
                <span>$ opn browser stealth work-01</span>
              </span>
              <span>{{ $t('landing.stealthOfflineBadge') }}</span>
            </div>
          </CardContent>
        </SpotlightCard>
      </div>
    </div>
  </section>
</template>
