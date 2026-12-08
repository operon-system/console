<script lang="ts" setup>
import { Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { Badge, Card } from '@operon-core/shadcn-ui';

import { CheckCircle2 } from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'SystemControlView' });

const kernel = useKernel();
</script>

<template>
  <Page scrollable content-class="gap-6">
    <template #header-left>
      <Badge variant="outline" class="border-primary/40 text-primary">
        @operon/system
      </Badge>
    </template>

    <Card class="border-border bg-card p-4">
      <div class="flex items-center justify-between">
        <span class="text-xs font-medium text-muted-foreground">
          {{ $t('system.card_iam_label') }}
        </span>
        <CheckCircle2 class="size-4 text-success" />
      </div>
      <div class="mt-2 text-2xl font-bold text-foreground">
        {{ $t('system.mode_local') }}
      </div>
      <div class="mt-1 text-ui-caption text-muted-foreground">
        {{
          $t('system.workspace_prefix', {
            id: kernel.auth.workspaceId || $t('system.global_scope'),
          })
        }}
      </div>
    </Card>

    <Card class="border-border bg-card p-6">
      <div class="flex flex-col gap-4">
        <h3 class="text-lg text-foreground">
          {{ $t('system.overview_title') }}
        </h3>
        <div class="rounded-lg border border-border/60 bg-muted/30 p-4">
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <span class="text-xs text-muted-foreground">
                {{ $t('system.shell_session') }}
              </span>
              <div class="font-medium text-foreground">
                {{ $t('system.session_local') }}
              </div>
            </div>
            <div>
              <span class="text-xs text-muted-foreground">
                {{ $t('system.current_workspace_id') }}
              </span>
              <div class="text-xs text-foreground">
                {{ kernel.auth.workspaceId || $t('system.global_scope') }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  </Page>
</template>
