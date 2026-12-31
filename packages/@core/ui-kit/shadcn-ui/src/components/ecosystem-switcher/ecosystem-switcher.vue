<script lang="ts" setup>
import type { Component } from 'vue';

import { AppWindow, ArrowUpRight, Grip } from '@lucide/vue';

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

export interface EcosystemSwitcherItem {
  desc: string;
  icon?: Component;
  id: string;
  name: string;
  url: string;
}

export interface EcosystemSwitcherFooterLink {
  label: string;
  url: string;
}

defineOptions({ name: 'OperonEcosystemSwitcher' });

const props = withDefaults(
  defineProps<{
    apps?: readonly EcosystemSwitcherItem[];
    ariaLabel?: string;
    currentAppId?: string;
    currentBadgeLabel?: string;
    descriptions?: Partial<Record<string, string>>;
    footerLink?: EcosystemSwitcherFooterLink;
    heading?: string;
    triggerSize?: 'icon' | 'icon-sm';
    triggerVariant?: 'ghost' | 'outline';
  }>(),
  {
    apps: () => [],
    ariaLabel: 'Switch app',
    currentAppId: undefined,
    currentBadgeLabel: 'Current',
    descriptions: undefined,
    footerLink: undefined,
    heading: 'Ecosystem',
    triggerSize: 'icon',
    triggerVariant: 'outline',
  },
);

function getDescription(id: string, fallback: string) {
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
      class="w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl p-2 shadow-2xl"
      data-testid="ecosystem-switcher-menu"
    >
      <DropdownMenuLabel
        class="px-2.5 py-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase"
      >
        {{ props.heading }}
      </DropdownMenuLabel>

      <DropdownMenuGroup class="flex flex-col gap-0.5">
        <DropdownMenuItem
          v-for="app in props.apps"
          :key="app.id"
          :class="app.id === props.currentAppId ? 'bg-accent/70' : ''"
          :data-testid="`ecosystem-switcher-item-${app.id}`"
          as-child
          class="cursor-pointer rounded-xl px-2.5 py-2"
        >
          <a
            :aria-current="app.id === props.currentAppId ? 'page' : undefined"
            :href="app.url"
            :rel="app.id === props.currentAppId ? undefined : 'noopener'"
            class="group flex w-full items-center justify-between gap-2"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <div
                :class="
                  app.id === props.currentAppId
                    ? 'border-foreground/20 bg-background text-foreground'
                    : 'border-border bg-muted/60 text-muted-foreground group-hover:text-foreground'
                "
                class="flex size-8 shrink-0 items-center justify-center rounded-lg border"
              >
                <component
                  :is="app.icon ?? AppWindow"
                  aria-hidden="true"
                  class="size-4"
                />
              </div>
              <div class="min-w-0 leading-tight">
                <div
                  class="truncate text-[13px] font-semibold tracking-tight text-foreground"
                >
                  {{ app.name }}
                </div>
                <div class="truncate text-[11px] text-muted-foreground">
                  {{ getDescription(app.id, app.desc) }}
                </div>
              </div>
            </div>

            <span
              v-if="app.id === props.currentAppId"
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

      <template v-if="props.footerLink">
        <DropdownMenuSeparator class="my-1.5" />

        <DropdownMenuItem
          as-child
          class="cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] text-muted-foreground"
          data-testid="ecosystem-switcher-portfolio"
        >
          <a
            :href="props.footerLink.url"
            class="flex w-full items-center justify-between"
            rel="noopener"
          >
            <span>{{ props.footerLink.label }}</span>
            <ArrowUpRight class="size-3 shrink-0" />
          </a>
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
