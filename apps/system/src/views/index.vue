<script lang="ts" setup>
import { MetricCard, Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { CheckCircle2 } from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'SystemControlView' });

const kernel = useKernel();
</script>

<template>
  <Page scrollable content-class="gap-4">
    <template #header-left>
      <Badge variant="success" class="gap-1">
        <CheckCircle2 />
        <span>{{ $t('system.mode_local') }}</span>
      </Badge>
    </template>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <MetricCard
        :icon="CheckCircle2"
        icon-class="text-success"
        :label="$t('system.card_iam_label')"
        :subtext="
          $t('system.workspace_prefix', {
            id: kernel.auth.workspaceId || $t('system.global_scope'),
          })
        "
        tone="success"
        :value="$t('system.mode_local')"
      />
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">
          {{ $t('system.overview_title') }}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div class="flex flex-col gap-1">
            <dt class="text-xs text-muted-foreground">
              {{ $t('system.shell_session') }}
            </dt>
            <dd class="text-sm font-medium text-foreground">
              {{ $t('system.session_local') }}
            </dd>
          </div>
          <div class="flex flex-col gap-1">
            <dt class="text-xs text-muted-foreground">
              {{ $t('system.current_workspace_id') }}
            </dt>
            <dd class="font-mono text-xs text-foreground">
              {{ kernel.auth.workspaceId || $t('system.global_scope') }}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  </Page>
</template>
