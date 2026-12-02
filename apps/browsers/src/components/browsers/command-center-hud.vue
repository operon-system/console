<script setup lang="ts">
import { ref, watch } from 'vue';

import { Button } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  FileSpreadsheet,
  Loader2,
  OctagonX,
  PanelRight,
  Plus,
  Radar,
  RefreshCw,
} from '@lucide/vue';

import { $t } from '../../locales';

const props = defineProps<{
  daemonHealthy: boolean;
  killingAll: boolean;
  loading: boolean;
  runningCount: number;
  showTelemetryRail: boolean;
}>();

const emit = defineEmits<{
  importCsv: [];
  killAll: [];
  newProfile: [];
  refresh: [];
  toggleTelemetryRail: [];
}>();

const confirmKillAll = ref(false);

watch(
  () => props.runningCount,
  (count) => {
    if (count === 0) {
      confirmKillAll.value = false;
    }
  },
);

function handleKillAllClick() {
  if (!confirmKillAll.value) {
    confirmKillAll.value = true;
    return;
  }
  confirmKillAll.value = false;
  emit('killAll');
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex min-w-0 items-center gap-2">
      <Radar class="text-primary size-4 shrink-0" />
      <h2 class="text-base font-semibold tracking-tight">
        {{ $t('browsers.cmd_title') }}
      </h2>
    </div>

    <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
      <Button
        v-if="runningCount > 0"
        :variant="confirmKillAll ? 'destructive' : 'outline'"
        size="sm"
        :class="
          cn(
            'h-8 gap-1.5 text-xs font-normal shadow-none',
            !confirmKillAll &&
              'border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive',
          )
        "
        :disabled="!daemonHealthy || killingAll"
        @click="handleKillAllClick"
      >
        <Loader2 v-if="killingAll" class="size-3.5 animate-spin" />
        <OctagonX v-else class="size-3.5" />
        <span>
          {{
            confirmKillAll
              ? $t('browsers.cmd_stop_all_confirm')
              : $t('browsers.cmd_stop_all')
          }}
        </span>
      </Button>

      <Button
        variant="outline"
        size="sm"
        class="text-muted-foreground hover:text-foreground h-8 gap-1.5 text-xs font-normal"
        :disabled="!daemonHealthy || loading"
        @click="emit('refresh')"
      >
        <RefreshCw
          class="size-3.5 opacity-70"
          :class="{ 'animate-spin': loading }"
        />
        <span class="hidden sm:inline">{{ $t('common.refresh') }}</span>
      </Button>

      <Button
        variant="outline"
        size="sm"
        class="text-muted-foreground hover:text-foreground h-8 gap-1.5 text-xs font-normal"
        :disabled="!daemonHealthy"
        @click="emit('importCsv')"
      >
        <FileSpreadsheet class="size-3.5 opacity-70" />
        <span class="hidden sm:inline">
          {{ $t('browsers.import_csv') }}
        </span>
      </Button>

      <Button
        size="sm"
        class="h-8 gap-1.5 text-xs font-medium shadow-2xs"
        :disabled="!daemonHealthy"
        @click="emit('newProfile')"
      >
        <Plus class="size-3.5" />
        <span>{{ $t('browsers.new_profile') }}</span>
      </Button>

      <Button
        :variant="showTelemetryRail ? 'secondary' : 'outline'"
        size="sm"
        :class="
          cn(
            'hidden h-8 gap-1.5 text-xs xl:inline-flex',
            showTelemetryRail
              ? 'font-medium'
              : 'text-muted-foreground hover:text-foreground font-normal',
          )
        "
        @click="emit('toggleTelemetryRail')"
      >
        <PanelRight class="size-3.5 opacity-70" />
        <span>{{ $t('browsers.cmd_telemetry_btn') }}</span>
      </Button>
    </div>
  </div>
</template>
