<script lang="ts" setup>
import type { RuntimeServiceStatus } from '#/composables/use-service-statuses';

import { computed, ref } from 'vue';

import { useBackgroundTasks } from '@operon/kernel';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
} from '@operon-core/shadcn-ui';
import { useOptionalWorkbenchService } from '@operon-core/vscode-layout';

import { Activity, ChevronRight, RefreshCw, Terminal } from '@lucide/vue';

import { useServiceStatuses } from '#/composables/use-service-statuses';
import { $t } from '#/locales';

defineOptions({ name: 'GatewayStatusPill' });

const props = withDefaults(
  defineProps<{
    placement?: 'header' | 'statusbar';
  }>(),
  {
    placement: 'header',
  },
);

const open = ref(false);
const workbench = useOptionalWorkbenchService();
const backgroundTasks = useBackgroundTasks({ autoStart: false });
const {
  checkAll,
  healthyCount,
  isCheckingAny,
  overallStatus,
  services,
  totalCount,
} = useServiceStatuses();

const isUnreachable = computed(() => overallStatus.value === 'unreachable');
const isStatusBar = computed(() => props.placement === 'statusbar');

const summaryLabel = computed(() =>
  $t('page.backgroundTasks.servicesSummary', {
    healthy: healthyCount.value,
    total: totalCount.value,
  }),
);

function statusDotClass(status: RuntimeServiceStatus['status']): string {
  switch (status) {
    case 'healthy': {
      return 'bg-success';
    }
    case 'checking': {
      return 'bg-muted-foreground animate-pulse';
    }
    default: {
      return 'bg-warning';
    }
  }
}

function statusText(status: RuntimeServiceStatus['status']): string {
  switch (status) {
    case 'healthy': {
      return $t('page.overview.gatewayHealthy');
    }
    case 'checking': {
      return $t('page.overview.gatewayChecking');
    }
    default: {
      return $t('page.backgroundTasks.serviceOffline');
    }
  }
}

function statusBarToneClass(): string {
  switch (overallStatus.value) {
    case 'healthy': {
      return 'text-success hover:text-success';
    }
    case 'checking': {
      return 'text-muted-foreground hover:text-foreground';
    }
    default: {
      return 'text-warning hover:text-warning';
    }
  }
}

function formatCheckedAt(ts?: null | number): string {
  if (!ts) return '';
  return $t('page.backgroundTasks.serviceLastChecked', {
    time: new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  });
}

const tooltipTitle = computed(() => {
  const details = services.value
    .map((svc) => `${svc.name}: ${statusText(svc.status)}`)
    .join(' · ');
  return `${summaryLabel.value} · ${details} — ${$t('page.backgroundTasks.servicesTooltip')}`;
});

function handleOpenTasksDrawer() {
  open.value = false;
  if (workbench?.contextKeys.value.canTogglePanel) {
    workbench.openPanel('tasks');
    return;
  }
  backgroundTasks.openDrawer();
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        v-if="isStatusBar"
        type="button"
        variant="ghost"
        size="xs"
        data-testid="statusbar-services-trigger"
        :title="tooltipTitle"
        :aria-label="tooltipTitle"
        class="min-w-0 shrink px-2 font-normal"
        :class="[statusBarToneClass()]"
      >
        <Spinner v-if="isCheckingAny" class="size-3" data-icon="inline-start" />
        <Activity v-else data-icon="inline-start" />
        <span class="min-w-0 truncate">{{ summaryLabel }}</span>
      </Button>

      <Button
        v-else
        type="button"
        size="sm"
        data-testid="header-gateway-status"
        :variant="isUnreachable ? 'outline' : 'ghost'"
        :title="tooltipTitle"
        :aria-label="tooltipTitle"
        :class="
          isUnreachable
            ? 'h-7 gap-1.5 border-warning/40 bg-warning/10 px-2.5 text-xs font-medium text-warning hover:bg-warning/20 hover:text-warning'
            : 'h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground'
        "
      >
        <template v-if="isUnreachable">
          <span
            class="size-2 shrink-0 rounded-full"
            :class="statusDotClass(overallStatus)"
            aria-hidden="true"
          ></span>
          <span class="hidden sm:inline">{{ summaryLabel }}</span>
        </template>

        <template v-else>
          <span class="relative inline-flex size-4 items-center justify-center">
            <Activity
              class="size-4"
              :class="[
                backgroundTasks.runningCount.value > 0 && 'text-primary',
              ]"
            />
            <span
              class="ring-header absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-2"
              :class="statusDotClass(overallStatus)"
              aria-hidden="true"
            ></span>
          </span>
          <Badge
            v-if="backgroundTasks.totalActiveCount.value > 0"
            variant="secondary"
            class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
          >
            {{ backgroundTasks.totalActiveCount.value }}
          </Badge>
        </template>
      </Button>
    </PopoverTrigger>

    <PopoverContent
      :align="isStatusBar ? 'start' : 'end'"
      :side="isStatusBar ? 'top' : 'bottom'"
      :side-offset="8"
      class="w-[340px] p-0"
      data-testid="services-status-popover"
    >
      <div class="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div class="flex items-center gap-2">
          <span class="text-xs font-semibold">
            {{ $t('page.backgroundTasks.servicesTitle') }}
          </span>
          <Badge
            variant="secondary"
            class="h-4 px-1.5 text-[10px] tabular-nums"
          >
            {{ healthyCount }}/{{ totalCount }}
          </Badge>
        </div>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          :aria-label="$t('page.overview.recheckGateway')"
          :title="$t('page.overview.recheckGateway')"
          :disabled="isCheckingAny"
          data-testid="services-recheck-all"
          @click="checkAll"
        >
          <RefreshCw
            class="size-3.5"
            :class="isCheckingAny && 'animate-spin'"
          />
        </Button>
      </div>

      <div class="divide-y divide-border/60">
        <div
          v-for="svc in services"
          :key="svc.id"
          class="flex flex-col gap-1.5 px-3 py-2.5"
          :data-testid="`service-row-${svc.id}`"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <span
                class="size-2 shrink-0 rounded-full"
                :class="statusDotClass(svc.status)"
                aria-hidden="true"
              ></span>
              <span class="truncate text-xs font-medium">{{ svc.name }}</span>
              <span
                v-if="svc.endpoint"
                class="text-muted-foreground shrink-0 font-mono text-[11px]"
              >
                {{ svc.endpoint }}
              </span>
              <Badge
                v-if="svc.version"
                variant="outline"
                class="h-4 px-1 font-mono text-[10px]"
              >
                v{{ svc.version }}
              </Badge>
            </div>

            <div class="flex shrink-0 items-center gap-1">
              <span
                class="text-[11px] font-medium"
                :class="
                  svc.status === 'healthy'
                    ? 'text-success'
                    : svc.status === 'unreachable'
                      ? 'text-warning'
                      : 'text-muted-foreground'
                "
              >
                {{ statusText(svc.status) }}
              </span>
              <Button
                v-if="svc.onCheck"
                type="button"
                size="icon-xs"
                variant="ghost"
                :aria-label="$t('page.overview.recheckGateway')"
                :disabled="svc.isChecking"
                @click="svc.onCheck()"
              >
                <RefreshCw
                  class="size-3"
                  :class="svc.isChecking && 'animate-spin'"
                />
              </Button>
            </div>
          </div>

          <p
            v-if="svc.detail"
            class="text-muted-foreground pl-4 text-[11px] tabular-nums"
          >
            {{ svc.detail }}
          </p>

          <div
            v-else-if="svc.status === 'unreachable'"
            class="flex flex-col gap-1 pl-4 text-[11px]"
          >
            <p v-if="svc.error" class="text-muted-foreground break-words">
              {{ svc.error }}
            </p>
            <div
              v-if="svc.checkedAt || (svc.retryCount ?? 0) > 0"
              class="text-muted-foreground flex flex-wrap items-center gap-2 tabular-nums"
            >
              <span v-if="svc.checkedAt">{{
                formatCheckedAt(svc.checkedAt)
              }}</span>
              <span v-if="(svc.retryCount ?? 0) > 0">
                {{
                  $t('page.backgroundTasks.serviceRetryHint', {
                    count: svc.retryCount,
                  })
                }}
              </span>
            </div>
            <div
              v-if="svc.commandHint"
              class="bg-muted/60 text-foreground inline-flex w-fit items-center gap-1.5 rounded px-1.5 py-0.5 font-mono text-[11px]"
            >
              <Terminal class="text-muted-foreground size-3 shrink-0" />
              <code>{{ svc.commandHint }}</code>
            </div>
          </div>
        </div>
      </div>

      <div class="border-t bg-muted/20 px-2 py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          class="h-7 w-full justify-between px-2 text-xs font-normal"
          data-testid="services-open-tasks-drawer"
          @click="handleOpenTasksDrawer"
        >
          <span class="flex items-center gap-1.5">
            <span>{{ $t('page.backgroundTasks.openProcessesDrawer') }}</span>
            <Badge
              v-if="backgroundTasks.totalActiveCount.value > 0"
              variant="secondary"
              class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
            >
              {{ backgroundTasks.totalActiveCount.value }}
            </Badge>
          </span>
          <ChevronRight class="text-muted-foreground size-3.5" />
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
