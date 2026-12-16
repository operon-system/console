<script setup lang="ts">
import { computed } from 'vue';

import {
  Avatar,
  AvatarFallback,
  Badge,
  Card,
  CardContent,
} from '@operon-core/shadcn-ui';

import Marquee from '#/components/Marquee.vue';
import ScrollReveal from '#/components/ScrollReveal.vue';
import { $t } from '#/locales';

defineOptions({ name: 'TestimonialsSection' });

const stories = computed(() => [
  {
    body: $t('landing.story1Body'),
    handle: '@storefront-us',
    initials: 'SO',
    name: $t('landing.story1Name'),
    tag: 'Chrome',
  },
  {
    body: $t('landing.story2Body'),
    handle: '@qa-monitor',
    initials: 'QA',
    name: $t('landing.story2Name'),
    tag: 'MCP',
  },
  {
    body: $t('landing.story3Body'),
    handle: '@campaign-eu',
    initials: 'CE',
    name: $t('landing.story3Name'),
    tag: 'Grid',
  },
  {
    body: $t('landing.story4Body'),
    handle: '@local-agent',
    initials: 'LA',
    name: $t('landing.story4Name'),
    tag: 'CLI',
  },
  {
    body: $t('landing.story5Body'),
    handle: '@vault-local',
    initials: 'VL',
    name: $t('landing.story5Name'),
    tag: 'AES',
  },
  {
    body: $t('landing.story6Body'),
    handle: '@gate-guard',
    initials: 'GG',
    name: $t('landing.story6Name'),
    tag: 'Gate',
  },
]);

const marqueeColumns = computed(() => {
  const list = stories.value;
  const pick = (indices: number[]) =>
    indices
      .map((i) => list[i])
      .filter((item): item is (typeof list)[number] => item !== undefined);
  return [pick([0, 1, 2]), pick([3, 4, 5]), pick([1, 3, 5]), pick([0, 2, 4])];
});
</script>

<template>
  <section
    id="stories"
    data-section="stories"
    class="flex w-full scroll-mt-20 flex-col gap-8 bg-background py-14 sm:py-20"
  >
    <ScrollReveal
      class="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 sm:px-8 lg:px-10"
    >
      <Badge variant="outline" class="w-fit">
        {{ $t('landing.storiesBadge') }}
      </Badge>
      <h2
        class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
      >
        {{ $t('landing.storiesTitle') }}
      </h2>
      <p class="max-w-2xl text-sm text-muted-foreground">
        {{ $t('landing.storiesSubtitle') }}
      </p>
    </ScrollReveal>

    <div class="mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10">
      <!-- Mobile flat marquee -->
      <div
        class="relative overflow-hidden rounded-xl border border-border/70 bg-card/30 py-3 md:hidden"
      >
        <Marquee pause-on-hover :repeat="2" duration="28s">
          <Card
            v-for="item in stories"
            :key="`mob-${item.handle}`"
            class="w-64 shrink-0 py-4"
          >
            <CardContent class="flex flex-col gap-3 px-4 py-0">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <Avatar class="size-8">
                    <AvatarFallback class="font-mono text-xs">
                      {{ item.initials }}
                    </AvatarFallback>
                  </Avatar>
                  <div class="flex flex-col">
                    <span class="text-xs font-medium text-foreground">
                      {{ item.name }}
                    </span>
                    <span class="font-mono text-[11px] text-muted-foreground">
                      {{ item.handle }}
                    </span>
                  </div>
                </div>
                <Badge variant="secondary" class="font-mono text-[10px]">
                  {{ item.tag }}
                </Badge>
              </div>
              <p class="text-xs leading-relaxed text-muted-foreground">
                {{ item.body }}
              </p>
            </CardContent>
          </Card>
        </Marquee>
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-background to-transparent"
        ></div>
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent"
        ></div>
      </div>

      <!-- Desktop 3D tilted marquee stage -->
      <div
        class="relative hidden h-[24rem] w-full flex-row items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-card/30 [perspective:360px] md:flex"
      >
        <div class="landing-3d-stage flex flex-row items-center gap-4">
          <Marquee
            v-for="(col, colIdx) in marqueeColumns"
            :key="colIdx"
            vertical
            pause-on-hover
            :reverse="colIdx % 2 === 1"
            :repeat="3"
            :duration="colIdx % 2 === 0 ? '36s' : '42s'"
          >
            <Card
              v-for="item in col"
              :key="`${colIdx}-${item.handle}`"
              class="w-64 py-4"
            >
              <CardContent class="flex flex-col gap-3 px-4 py-0">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-2.5">
                    <Avatar class="size-8 shrink-0">
                      <AvatarFallback class="font-mono text-xs">
                        {{ item.initials }}
                      </AvatarFallback>
                    </Avatar>
                    <div class="flex min-w-0 flex-col">
                      <span
                        class="truncate text-xs font-medium text-foreground"
                      >
                        {{ item.name }}
                      </span>
                      <span
                        class="truncate font-mono text-[11px] text-muted-foreground"
                      >
                        {{ item.handle }}
                      </span>
                    </div>
                  </div>
                  <Badge variant="outline" class="font-mono text-[10px]">
                    {{ item.tag }}
                  </Badge>
                </div>
                <blockquote
                  class="text-xs leading-relaxed text-muted-foreground"
                >
                  {{ item.body }}
                </blockquote>
              </CardContent>
            </Card>
          </Marquee>
        </div>

        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-background to-transparent"
        ></div>
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-background to-transparent"
        ></div>
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 left-0 w-1/5 bg-gradient-to-r from-background to-transparent"
        ></div>
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 right-0 w-1/5 bg-gradient-to-l from-background to-transparent"
        ></div>
      </div>
    </div>
  </section>
</template>
