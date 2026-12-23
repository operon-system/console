<script setup lang="ts">
import { Badge } from '@operon-core/shadcn-ui';

import { BookOpenCheck, Bot, Cpu, Plus, ShieldCheck } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'EcosystemOrbitFrame' });
</script>

<template>
  <div
    data-testid="home-ecosystem-frame"
    class="relative flex w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-lg backdrop-blur-md"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-3 py-2"
    >
      <div class="flex items-center gap-1" aria-hidden="true">
        <span class="size-2 rounded-full bg-red-500/70"></span>
        <span class="size-2 rounded-full bg-amber-500/70"></span>
        <span class="size-2 rounded-full bg-emerald-500/70"></span>
      </div>
      <span class="font-mono text-[10px] text-muted-foreground">
        operon.tuquet.com
      </span>
      <Badge variant="outline" class="px-1.5 py-0 font-mono text-[9.5px]">
        local-first
      </Badge>
    </div>

    <div class="flex flex-col gap-4 p-5">
      <div
        class="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/35 p-3.5"
      >
        <div
          class="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background text-foreground"
        >
          <Cpu class="size-4" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="text-sm font-semibold text-foreground">
            {{ $t('landing.homeOrbitCoreTitle') }}
          </div>
          <p class="truncate text-xs text-muted-foreground">
            {{ $t('landing.homeOrbitCoreDesc') }}
          </p>
        </div>
        <ShieldCheck class="size-4 shrink-0 text-primary" />
      </div>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div
          class="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-background/80 p-3.5"
        >
          <div class="flex items-center justify-between">
            <Bot class="size-4 text-foreground" />
            <span class="size-2 rounded-full bg-emerald-500"></span>
          </div>
          <div class="text-xs font-semibold text-foreground">
            {{ $t('landing.productBrowserName') }}
          </div>
          <span class="font-mono text-[10px] text-muted-foreground">
            Desktop · CLI
          </span>
        </div>

        <div
          class="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-background/80 p-3.5"
        >
          <div class="flex items-center justify-between">
            <BookOpenCheck class="size-4 text-foreground" />
            <span class="size-2 rounded-full bg-emerald-500"></span>
          </div>
          <div class="text-xs font-semibold text-foreground">
            {{ $t('landing.productQuizName') }}
          </div>
          <span class="font-mono text-[10px] text-muted-foreground">
            Web · PWA
          </span>
        </div>
      </div>

      <div
        class="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 bg-muted/15 px-3 py-2.5 text-xs text-muted-foreground"
      >
        <Plus class="size-3.5" />
        <span>{{ $t('landing.homeOrbitNextSlot') }}</span>
      </div>
    </div>
  </div>
</template>
