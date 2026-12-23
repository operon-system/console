<script setup lang="ts">
import { RouterLink } from 'vue-router';

import { Button } from '@operon-core/shadcn-ui';

import { ArrowRight, ExternalLink } from '@lucide/vue';

import ScrollReveal from './ScrollReveal.vue';
import SpotlightCard from './SpotlightCard.vue';

defineOptions({ name: 'CtaBannerSection' });

const props = defineProps<{
  primaryExternal?: boolean;
  primaryLabel: string;
  primaryTo: string;
  secondaryExternal?: boolean;
  secondaryLabel?: string;
  secondaryTo?: string;
  subtitle: string;
  testId?: string;
  title: string;
}>();
</script>

<template>
  <section
    :data-testid="props.testId ?? 'cta-banner-section'"
    class="w-full bg-background py-14 sm:py-20"
  >
    <div class="mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10">
      <ScrollReveal>
        <SpotlightCard
          class="items-center gap-5 border-border/70 bg-muted/25 px-6 py-10 text-center sm:px-10 sm:py-14"
        >
          <div class="flex max-w-2xl flex-col items-center gap-2.5">
            <h2
              class="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {{ props.title }}
            </h2>
            <p
              class="max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground"
            >
              {{ props.subtitle }}
            </p>
          </div>

          <div class="flex flex-wrap items-center justify-center gap-3">
            <Button as-child size="lg">
              <a
                v-if="props.primaryExternal"
                :href="props.primaryTo"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{{ props.primaryLabel }}</span>
                <ExternalLink data-icon="inline-end" class="size-4" />
              </a>
              <RouterLink v-else :to="props.primaryTo">
                <span>{{ props.primaryLabel }}</span>
                <ArrowRight data-icon="inline-end" class="size-4" />
              </RouterLink>
            </Button>

            <Button
              v-if="props.secondaryLabel && props.secondaryTo"
              as-child
              size="lg"
              variant="outline"
            >
              <a
                v-if="props.secondaryExternal"
                :href="props.secondaryTo"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{{ props.secondaryLabel }}</span>
                <ExternalLink data-icon="inline-end" class="size-4" />
              </a>
              <RouterLink v-else :to="props.secondaryTo">
                <span>{{ props.secondaryLabel }}</span>
              </RouterLink>
            </Button>
          </div>
        </SpotlightCard>
      </ScrollReveal>
    </div>
  </section>
</template>
