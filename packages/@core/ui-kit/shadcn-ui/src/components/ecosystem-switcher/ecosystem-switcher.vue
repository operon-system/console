<script lang="ts" setup>
import type { Component } from 'vue';

import type { OperonEcosystemAppId } from './ecosystem-apps';

import {
  ArrowUpRight,
  BookOpenCheck,
  Cloud,
  Grip,
  ShoppingBag,
  Terminal,
  UserRound,
} from '@lucide/vue';

import { Button } from '../../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu';
import { OPERON_ECOSYSTEM_APPS, OPERON_PORTFOLIO_URL } from './ecosystem-apps';

defineOptions({ name: 'OperonEcosystemSwitcher' });

const props = withDefaults(
  defineProps<{
    ariaLabel?: string;
    currentApp: OperonEcosystemAppId;
    currentBadgeLabel?: string;
    descriptions?: Partial<Record<OperonEcosystemAppId, string>>;
    heading?: string;
    portfolioLabel?: string;
    triggerSize?: 'icon' | 'icon-sm';
    triggerVariant?: 'ghost' | 'outline';
  }>(),
  {
    ariaLabel: 'Switch Operon app',
    currentBadgeLabel: 'Current',
    descriptions: undefined,
    heading: 'Operon Ecosystem',
    portfolioLabel: 'tuquet.com · Personal Portfolio',
    triggerSize: 'icon',
    triggerVariant: 'outline',
  },
);

const ICON_MAP: Record<OperonEcosystemAppId, Component> = {
  account: UserRound,
  console: Terminal,
  quiz: BookOpenCheck,
  storage: Cloud,
  store: ShoppingBag,
};

function getDescription(id: OperonEcosystemAppId, fallback: string) {
  return props.descriptions?.[id] ?? fallback;
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        :aria-label="props.ariaLabel"
        :size="props.triggerSize"
        :variant="props.triggerVariant"
        class="shrink-0"
        data-testid="ecosystem-switcher-trigger"
        type="button"
      >
        <Grip class="size-4" />
      </Button>
    </DropdownMenuTrigger>

    <DropdownMenuContent
      :collision-padding="12"
      :side-offset="8"
      align="end"
      class="w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl p-2 shadow-2xl"
      data-testid="ecosystem-switcher-menu"
    >
      <DropdownMenuLabel
        class="px-2.5 py-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase"
      >
        {{ props.heading }}
      </DropdownMenuLabel>

      <DropdownMenuGroup class="flex flex-col gap-0.5">
        <DropdownMenuItem
          v-for="app in OPERON_ECOSYSTEM_APPS"
          :key="app.id"
          :class="app.id === props.currentApp ? 'bg-accent/70' : ''"
          :data-testid="`ecosystem-switcher-item-${app.id}`"
          as-child
          class="cursor-pointer rounded-xl px-2.5 py-2"
        >
          <a
            :aria-current="app.id === props.currentApp ? 'page' : undefined"
            :href="app.url"
            :rel="app.id === props.currentApp ? undefined : 'noopener'"
            class="group flex w-full items-center justify-between gap-2"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <div
                :class="
                  app.id === props.currentApp
                    ? 'border-foreground/20 bg-background text-foreground'
                    : 'border-border bg-muted/60 text-muted-foreground group-hover:text-foreground'
                "
                class="flex size-8 shrink-0 items-center justify-center rounded-lg border"
              >
                <component
                  :is="ICON_MAP[app.id]"
                  aria-hidden="true"
                  class="size-4"
                />
              </div>
              <div class="min-w-0 leading-tight">
                <div
                  class="flex items-center gap-1.5 text-[13px] tracking-tight"
                >
                  <span class="font-semibold text-foreground">
                    {{ app.name }}
                  </span>
                  <span class="truncate text-[11px] text-muted-foreground">
                    · {{ getDescription(app.id, app.desc) }}
                  </span>
                </div>
                <div
                  class="truncate font-mono text-[10px] text-muted-foreground"
                >
                  {{ app.host }}
                </div>
              </div>
            </div>

            <span
              v-if="app.id === props.currentApp"
              class="shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              {{ props.currentBadgeLabel }}
            </span>
            <ArrowUpRight
              v-else
              class="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-foreground"
            />
          </a>
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <DropdownMenuSeparator class="my-1.5" />

      <DropdownMenuItem
        as-child
        class="cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] text-muted-foreground"
        data-testid="ecosystem-switcher-portfolio"
      >
        <a
          :href="OPERON_PORTFOLIO_URL"
          class="flex w-full items-center justify-between"
          rel="noopener"
        >
          <span>{{ props.portfolioLabel }}</span>
          <ArrowUpRight class="size-3 shrink-0" />
        </a>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
