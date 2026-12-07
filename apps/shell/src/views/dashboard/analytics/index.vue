<script lang="ts" setup>
import type { Component } from 'vue';

import { computed } from 'vue';

import {
  AreaChart,
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DonutChart,
  Progress,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  ArrowUpRight,
  Building2,
  Cpu,
  Layers,
  PieChart,
  Puzzle,
  RefreshCw,
  Terminal,
} from '@lucide/vue';

import { $t } from '#/locales';

import AnalyticsLoadingState from './components/analytics-loading-state.vue';
import { useAnalyticsMetrics } from './use-analytics-metrics';

defineOptions({ name: 'Analytics' });

interface KpiCardItem {
  badgeClass: string;
  badgeTestId?: string;
  badgeText: string;
  badgeVariant: 'outline' | 'secondary';
  cardTestId: string;
  icon: Component;
  iconWrapperClass: string;
  label: string;
  showLoadingDash?: boolean;
  value: number | string;
  valueClass?: string;
  valueTestId?: string;
}

const STATUS_BADGE_CLASS_MAP: Record<string, string> = {
  degraded: 'shrink-0 text-warning',
  healthy: 'shrink-0 text-success',
  ready: 'shrink-0 text-success',
  standby: 'shrink-0 text-warning',
};

const STATUS_ICON_WRAPPER_CLASS_MAP: Record<string, string> = {
  degraded: 'bg-warning/10 text-warning',
  healthy: 'bg-success/10 text-success',
};

const {
  analyticsData,
  corePluginPercent,
  entPlanPercent,
  freePlanPercent,
  loadAnalytics,
  loading,
  modulePluginPercent,
  plansChartData,
  proPlanPercent,
} = useAnalyticsMetrics();

const kpiCards = computed<KpiCardItem[]>(() => {
  const { daemon, plugins, system, workspaces } = analyticsData.value;
  return [
    {
      badgeClass: 'shrink-0 bg-primary/10 text-primary hover:bg-primary/15',
      badgeTestId: 'kpi-workspaces-status',
      badgeText:
        workspaces.activeCount === workspaces.total
          ? $t('page.analytics.active_workspaces')
          : `${workspaces.activeCount} ${$t('page.analytics.active')}`,
      badgeVariant: 'secondary',
      cardTestId: 'kpi-card-workspaces',
      icon: Building2,
      iconWrapperClass: 'bg-primary/10 text-primary',
      label: $t('page.analytics.metric_workspaces'),
      showLoadingDash: true,
      value: workspaces.total,
      valueTestId: 'kpi-workspaces-total',
    },
    {
      badgeClass: 'shrink-0 text-muted-foreground',
      badgeText: `${plugins.coreCount} ${$t('page.analytics.core_suffix')}`,
      badgeVariant: 'outline',
      cardTestId: 'kpi-card-plugins',
      icon: Layers,
      iconWrapperClass: 'bg-muted text-muted-foreground',
      label: $t('page.analytics.metric_plugins'),
      showLoadingDash: true,
      value: plugins.total,
    },
    {
      badgeClass:
        STATUS_BADGE_CLASS_MAP[daemon.status] ?? 'shrink-0 text-destructive',
      badgeText: daemon.status,
      badgeVariant: 'secondary',
      cardTestId: 'kpi-card-daemon',
      icon: Terminal,
      iconWrapperClass: 'bg-muted text-muted-foreground',
      label: $t('page.analytics.metric_daemon'),
      value: daemon.loopbackPort,
      valueClass:
        'truncate text-base font-bold tracking-tight text-foreground sm:text-lg',
      valueTestId: 'kpi-daemon-port',
    },
    {
      badgeClass:
        STATUS_BADGE_CLASS_MAP[system.status] ?? 'shrink-0 text-destructive',
      badgeText: system.status,
      badgeVariant: 'secondary',
      cardTestId: 'kpi-card-latency',
      icon: Activity,
      iconWrapperClass:
        STATUS_ICON_WRAPPER_CLASS_MAP[system.status] ??
        'bg-destructive/10 text-destructive',
      label: $t('page.analytics.metric_latency'),
      value: `${system.latencyMs}ms`,
    },
  ];
});

const planRows = computed(() => [
  {
    count: analyticsData.value.workspaces.planBreakdown.pro,
    key: 'pro',
    label: $t('page.analytics.plan_pro'),
    percent: proPlanPercent.value,
  },
  {
    count: analyticsData.value.workspaces.planBreakdown.free,
    key: 'free',
    label: $t('page.analytics.plan_free'),
    percent: freePlanPercent.value,
  },
  {
    count: analyticsData.value.workspaces.planBreakdown.enterprise,
    key: 'enterprise',
    label: $t('page.analytics.plan_enterprise'),
    percent: entPlanPercent.value,
  },
]);
</script>

<template>
  <div class="flex flex-col gap-3 p-3 sm:gap-5 sm:p-5">
    <!-- Top Header: Streamlined, Flat & Compact -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <h1 class="truncate text-lg tracking-tight text-foreground sm:text-xl">
          {{ $t('page.analytics.title') }}
        </h1>
        <p class="truncate text-muted-foreground sm:text-sm">
          {{ $t('page.analytics.description') }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <Badge
          variant="outline"
          class="hidden border-border/80 bg-background/50 px-2 py-0.5 text-muted-foreground sm:inline-flex"
        >
          <span class="relative mr-1.5 flex size-2">
            <span
              class="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75"
            ></span>
            <span
              class="relative inline-flex size-2 rounded-full bg-success"
            ></span>
          </span>
          {{ $t('page.analytics.badge') }}
        </Badge>

        <Button
          variant="outline"
          size="sm"
          class="h-8 px-2.5 shadow-none"
          :disabled="loading"
          @click="loadAnalytics"
        >
          <RefreshCw
            data-icon="inline-start"
            :class="{ 'animate-spin': loading }"
          />
          <span>{{ $t('common.refresh') }}</span>
        </Button>
      </div>
    </div>

    <!-- 4 Platform Metric Cards: Clean 2-Row Executive KPI Strip -->
    <div class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <Card
        v-for="kpi in kpiCards"
        :key="kpi.cardTestId"
        :data-testid="kpi.cardTestId"
        class="border-border/60 bg-card p-3.5 sm:p-4 shadow-xs transition-all hover:border-border"
      >
        <div
          class="flex items-center justify-between gap-1 text-muted-foreground"
        >
          <span
            class="truncate text-ui-caption font-medium tracking-wider uppercase"
          >
            {{ kpi.label }}
          </span>
          <div
            class="flex size-7 shrink-0 items-center justify-center rounded-lg"
            :class="kpi.iconWrapperClass"
          >
            <component :is="kpi.icon" class="size-3.5" />
          </div>
        </div>

        <div class="mt-2.5 flex items-baseline justify-between gap-2">
          <div
            :data-testid="kpi.valueTestId"
            :class="
              kpi.valueClass ??
              'font-mono text-xl font-bold tracking-tight text-foreground tabular-nums sm:text-2xl'
            "
          >
            <span v-if="kpi.showLoadingDash && loading">--</span>
            <span v-else>{{ kpi.value }}</span>
          </div>
          <Badge
            :data-testid="kpi.badgeTestId"
            :variant="kpi.badgeVariant"
            :class="kpi.badgeClass"
          >
            {{ kpi.badgeText }}
          </Badge>
        </div>
      </Card>
    </div>

    <!-- Analytics Insights Row 1: Workspace Growth & Plan Structure -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <!-- Growth Summary Card (2 cols on lg) -->
      <Card class="lg:col-span-2">
        <CardHeader>
          <CardTitle class="text-base">
            {{ $t('page.analytics.growth_timeline') }}
          </CardTitle>
          <CardDescription>
            {{ $t('page.analytics.weekly_updates') }}
          </CardDescription>
          <CardAction>
            <Badge variant="outline">
              <ArrowUpRight class="mr-1 size-3 text-success" />
              {{
                $t('page.analytics.records_count', {
                  count: analyticsData.workspaces.growth.length,
                })
              }}
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent>
          <AnalyticsLoadingState v-if="loading" />

          <div v-else class="flex flex-col gap-4">
            <!-- AreaChart for growth trend if enough data points exist -->
            <div
              v-if="analyticsData.workspaces.growth.length > 1"
              class="h-44 w-full"
            >
              <AreaChart
                :data="analyticsData.workspaces.growth"
                index="date"
                :categories="['count']"
                :show-legend="false"
                :show-grid-line="true"
                class="h-44"
              />
            </div>

            <!-- Fallback compact stat cards -->
            <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div
                v-for="point in analyticsData.workspaces.growth.slice(-4)"
                :key="point.date"
                class="rounded-lg border border-border/50 bg-muted/20 p-3"
              >
                <div class="text-ui-caption text-muted-foreground">
                  {{ point.date }}
                </div>
                <div
                  class="mt-1 font-mono text-lg font-bold text-foreground tabular-nums"
                >
                  {{ point.count }}
                </div>
                <div class="mt-1 text-ui-caption text-success">
                  {{ $t('page.analytics.active_node') }}
                </div>
              </div>
            </div>

            <div class="rounded-lg border border-border/40 bg-muted/10 p-3.5">
              <div
                class="flex items-center justify-between text-ui-caption text-muted-foreground"
              >
                <span>{{ $t('page.analytics.workspace_capacity') }}</span>
                <span class="font-mono text-foreground tabular-nums">
                  {{
                    $t('page.analytics.capacity_active', {
                      active: analyticsData.workspaces.activeCount,
                      total: analyticsData.workspaces.total,
                    })
                  }}
                </span>
              </div>
              <Progress
                :model-value="
                  analyticsData.workspaces.total > 0
                    ? (analyticsData.workspaces.activeCount /
                        analyticsData.workspaces.total) *
                      100
                    : 0
                "
                class="mt-2 h-2"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Plan Distribution Breakdown -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">
            {{ $t('page.analytics.plans_structure') }}
          </CardTitle>
          <CardDescription>
            {{ $t('page.analytics.actual') }}
          </CardDescription>
          <CardAction>
            <PieChart class="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>

        <CardContent>
          <AnalyticsLoadingState v-if="loading" />

          <div v-else class="flex flex-col gap-4">
            <!-- Visual Donut Chart if non-zero subscriptions -->
            <div
              v-if="analyticsData.workspaces.total > 0"
              class="flex justify-center py-1"
            >
              <DonutChart
                :data="plansChartData"
                index="plan"
                category="count"
                :show-legend="false"
                class="size-32"
              />
            </div>

            <div
              v-for="plan in planRows"
              :key="plan.key"
              class="flex flex-col gap-1.5"
            >
              <div class="flex items-center justify-between text-ui-label">
                <span class="font-medium text-foreground">
                  {{ plan.label }}
                </span>
                <span
                  class="font-mono text-ui-caption text-muted-foreground tabular-nums"
                >
                  {{ plan.count }} ({{ plan.percent }}%)
                </span>
              </div>
              <Progress :model-value="plan.percent" class="h-2 bg-muted" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Analytics Insights Row 2: Plugins Core vs Module & Infrastructure Status -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <!-- Plugins Breakdown Card (2 cols on lg) -->
      <Card class="lg:col-span-2">
        <CardHeader>
          <CardTitle class="text-base">
            {{ $t('page.analytics.plugins_distribution') }}
          </CardTitle>
          <CardDescription>
            {{ $t('page.analytics.actual') }}
          </CardDescription>
          <CardAction>
            <Badge variant="outline">
              {{
                $t('page.analytics.total_badge', {
                  count: analyticsData.plugins.total,
                })
              }}
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent>
          <AnalyticsLoadingState v-if="loading" height-class="h-44" />

          <div v-else class="flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="rounded-lg border border-border/50 bg-muted/20 p-3.5">
                <div class="flex items-center gap-2 text-ui-label">
                  <Cpu class="size-4 text-primary" />
                  <span class="font-medium text-foreground">
                    {{ $t('page.analytics.core_kernel') }}
                  </span>
                </div>
                <div
                  class="mt-2 font-mono text-xl font-bold text-foreground tabular-nums"
                >
                  {{ analyticsData.plugins.coreCount }}
                </div>
                <Progress :model-value="corePluginPercent" class="mt-2 h-1.5" />
              </div>

              <div class="rounded-lg border border-border/50 bg-muted/20 p-3.5">
                <div class="flex items-center gap-2 text-ui-label">
                  <Puzzle class="size-4 text-accent-foreground" />
                  <span class="font-medium text-foreground">
                    {{ $t('page.analytics.service_modules') }}
                  </span>
                </div>
                <div
                  class="mt-2 font-mono text-xl font-bold text-foreground tabular-nums"
                >
                  {{ analyticsData.plugins.moduleCount }}
                </div>
                <Progress
                  :model-value="modulePluginPercent"
                  class="mt-2 h-1.5"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Infrastructure Status List -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base">
            {{ $t('page.analytics.services_title') }}
          </CardTitle>
          <CardDescription>
            {{ $t('page.analytics.core_invariants') }}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div class="divide-y divide-border/40">
            <div class="flex items-center justify-between py-2.5">
              <div>
                <div class="text-sm font-medium text-foreground">
                  {{ $t('page.analytics.service_database') }}
                </div>
                <div class="text-xs text-muted-foreground">
                  {{ $t('page.analytics.service_database_desc') }}
                </div>
              </div>
              <Badge variant="secondary">
                <span
                  class="mr-1.5 size-1.5 rounded-full"
                  :class="
                    analyticsData.system.status === 'healthy'
                      ? 'bg-success'
                      : analyticsData.system.status === 'degraded'
                        ? 'bg-warning'
                        : 'bg-destructive'
                  "
                ></span>
                {{
                  analyticsData.system.status === 'healthy'
                    ? $t('page.analytics.operational')
                    : analyticsData.system.status
                }}
              </Badge>
            </div>

            <div class="flex items-center justify-between py-2.5">
              <div>
                <div class="text-sm font-medium text-foreground">
                  {{ $t('page.analytics.edge_delivery') }}
                </div>
                <div class="text-xs text-muted-foreground">
                  {{ analyticsData.system.edgeProvider }}
                </div>
              </div>
              <Badge variant="secondary">
                <span
                  class="mr-1.5 size-1.5 rounded-full"
                  :class="
                    analyticsData.system.status === 'offline'
                      ? 'bg-destructive'
                      : 'bg-success'
                  "
                ></span>
                {{
                  analyticsData.system.status === 'offline'
                    ? analyticsData.system.status
                    : $t('page.analytics.online')
                }}
              </Badge>
            </div>

            <div class="flex items-center justify-between py-2.5">
              <div>
                <div class="text-sm font-medium text-foreground">
                  {{ $t('page.analytics.service_gateway') }}
                </div>
                <div class="text-xs text-muted-foreground">
                  {{ $t('page.analytics.service_gateway_desc') }}
                </div>
              </div>
              <Badge variant="secondary">
                <span
                  class="mr-1.5 size-1.5 rounded-full"
                  :class="
                    analyticsData.system.status === 'healthy'
                      ? 'bg-success'
                      : analyticsData.system.status === 'degraded'
                        ? 'bg-warning'
                        : 'bg-destructive'
                  "
                ></span>
                {{
                  analyticsData.system.status === 'healthy'
                    ? $t('page.analytics.operational')
                    : analyticsData.system.status
                }}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
