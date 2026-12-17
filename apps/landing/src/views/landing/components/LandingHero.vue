<script setup lang="ts">
import type { CopyStatus } from './QuickstartTerminal.vue';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { AlertCircle, Check, Copy, Download, Zap } from '@lucide/vue';

import SpotlightBeam from '#/components/SpotlightBeam.vue';
import { $t } from '#/locales';

defineOptions({ name: 'LandingHero' });

const props = defineProps<{
  copyStatus: CopyStatus;
  desktopCtaLabel: string;
  heroCopyLabel: string;
}>();

const emit = defineEmits<{
  copyInstall: [];
  openReleases: [];
}>();
</script>

<template>
  <section
    id="hero"
    data-section="hero"
    data-testid="hero-section"
    class="relative flex w-full flex-col items-center overflow-x-clip border-b border-border/50 bg-[radial-gradient(ellipse_75%_55%_at_50%_-5%,hsl(var(--primary)/0.12),transparent_70%)] px-4 py-12 text-center sm:px-8 sm:py-16 lg:px-10 lg:py-20"
  >
    <div
      aria-hidden="true"
      class="landing-hero-grid pointer-events-none absolute inset-0 opacity-75"
    ></div>

    <SpotlightBeam class="-top-28 left-1/2 md:-top-20" />

    <div
      class="relative z-10 mx-auto flex w-full max-w-7xl flex-col items-center gap-10"
    >
      <div class="mx-auto flex max-w-4xl flex-col items-center gap-5">
        <Badge
          variant="outline"
          data-testid="hero-badge"
          class="gap-1.5 bg-background/80 backdrop-blur-sm"
        >
          <Zap class="size-3.5 text-primary" />
          <span>{{ $t('landing.heroBadge') }}</span>
        </Badge>

        <h1
          data-testid="hero-title"
          class="bg-gradient-to-b from-foreground to-foreground/70 bg-clip-text text-3xl font-semibold tracking-tight text-transparent sm:text-5xl sm:leading-[1.1]"
        >
          {{ $t('landing.heroTitle') }}
        </h1>

        <p
          data-testid="hero-subtitle"
          class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base"
        >
          {{ $t('landing.heroSubtitle') }}
        </p>

        <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Button
            size="lg"
            data-testid="hero-copy-install-btn"
            @click="emit('copyInstall')"
          >
            <Check
              v-if="props.copyStatus === 'copied'"
              data-icon="inline-start"
            />
            <AlertCircle
              v-else-if="props.copyStatus === 'failed'"
              data-icon="inline-start"
            />
            <Copy v-else data-icon="inline-start" />
            <span>{{ props.heroCopyLabel }}</span>
          </Button>

          <Button
            size="lg"
            variant="outline"
            data-testid="hero-download-btn"
            @click="emit('openReleases')"
          >
            <Download data-icon="inline-start" />
            <span>{{ props.desktopCtaLabel }}</span>
          </Button>
        </div>

        <div
          data-testid="hero-pillars"
          class="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-muted-foreground"
        >
          <Badge variant="secondary" class="font-normal">
            {{ $t('landing.heroPillar1') }}
          </Badge>
          <Badge variant="secondary" class="font-normal">
            {{ $t('landing.heroPillar2') }}
          </Badge>
          <Badge variant="secondary" class="font-normal">
            {{ $t('landing.heroPillar3') }}
          </Badge>
        </div>
      </div>
    </div>
  </section>
</template>
