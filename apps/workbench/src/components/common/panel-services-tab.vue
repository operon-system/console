<script lang="ts" setup>
import type { RuntimeServiceStatus } from '#/composables/use-service-statuses';

import { Badge, Button, OperonScrollbar } from '@operon-core/shadcn-ui';

import { RefreshCw, Terminal } from '@lucide/vue';

import { useServiceStatuses } from '#/composables/use-service-statuses';
import { $t } from '#/locales';

defineOptions({ name: 'PanelServicesTab' });

const { checkAll, healthyCount, isCheckingAny, services, totalCount } =
  useServiceStatuses();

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
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
    data-testid="panel-services-tab"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-border/60 bg-sidebar/50 px-3 py-1.5"
    >
      <div class="flex items-center gap-2 text-xs">
        <span class="font-medium">
          {{ $t('page.backgroundTasks.servicesTitle') }}
        </span>
        <Badge variant="secondary" class="tabular-nums">
          {{ healthyCount }}/{{ totalCount }}
        </Badge>
      </div>
      <Button
        size="xs"
        variant="ghost"
        :disabled="isCheckingAny"
        @click="checkAll"
      >
        <RefreshCw
          data-icon="inline-start"
          :class="isCheckingAny && 'animate-spin'"
        />
        <span>{{ $t('page.overview.recheckGateway') }}</span>
      </Button>
    </div>

    <OperonScrollbar class="min-h-0 flex-1 p-3" shadow shadow-border>
      <div class="divide-y divide-border/60 rounded-md border border-border/60">
        <div
          v-for="svc in services"
          :key="svc.id"
          class="flex flex-col gap-1.5 px-3 py-2.5"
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
                class="font-mono text-xs text-muted-foreground"
              >
                {{ svc.endpoint }}
              </span>
              <Badge
                v-if="svc.version"
                variant="outline"
                class="font-mono text-[10px]"
              >
                v{{ svc.version }}
              </Badge>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <span
                class="text-xs font-medium"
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
                size="icon-xs"
                variant="ghost"
                :aria-label="$t('page.overview.recheckGateway')"
                :disabled="svc.isChecking"
                @click="svc.onCheck()"
              >
                <RefreshCw :class="svc.isChecking && 'animate-spin'" />
              </Button>
            </div>
          </div>

          <p
            v-if="svc.detail"
            class="pl-4 text-xs text-muted-foreground tabular-nums"
          >
            {{ svc.detail }}
          </p>

          <div
            v-else-if="svc.status === 'unreachable'"
            class="flex flex-col gap-1 pl-4 text-xs"
          >
            <p v-if="svc.error" class="break-words text-muted-foreground">
              {{ svc.error }}
            </p>
            <div
              v-if="svc.checkedAt || (svc.retryCount ?? 0) > 0"
              class="flex flex-wrap items-center gap-2 text-muted-foreground tabular-nums"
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
              class="inline-flex w-fit items-center gap-1.5 rounded bg-muted/60 px-2 py-0.5 font-mono text-xs text-foreground"
            >
              <Terminal class="size-3.5 shrink-0 text-muted-foreground" />
              <code>{{ svc.commandHint }}</code>
            </div>
          </div>
        </div>
      </div>
    </OperonScrollbar>
  </div>
</template>
