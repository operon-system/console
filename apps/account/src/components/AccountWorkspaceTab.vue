<script setup lang="ts">
import { $t } from '@operon/locales';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { Building2 } from '@lucide/vue';

defineOptions({ name: 'AccountWorkspaceTab' });

defineProps<{
  activeWorkspaceId: string;
  activeWorkspaceName: null | string;
  canNavigateWorkspaces: boolean;
}>();

const emit = defineEmits<{
  openWorkspaces: [];
}>();
</script>

<template>
  <div class="max-w-2xl flex flex-col gap-5 pt-1">
    <div>
      <h3 class="text-base font-medium text-foreground">
        {{ $t('account.activeWorkspaceTitle') }}
      </h3>
      <p class="text-sm text-muted-foreground">
        {{ $t('account.activeWorkspaceDesc') }}
      </p>
    </div>

    <div
      class="rounded-xl border border-border/60 bg-muted/20 p-5 flex flex-col gap-3"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <Building2 class="size-4.5 text-foreground" />
          <span class="text-sm font-medium text-foreground">
            {{ activeWorkspaceName || $t('account.currentWorkspace') }}
          </span>
        </div>
        <Badge variant="outline">{{ $t('account.active') }}</Badge>
      </div>
      <div class="text-xs font-mono text-muted-foreground">
        ID: {{ activeWorkspaceId || $t('account.noWorkspaceSelected') }}
      </div>
      <div v-if="canNavigateWorkspaces" class="pt-1">
        <Button size="sm" variant="outline" @click="emit('openWorkspaces')">
          {{ $t('account.viewAllWorkspaces') }}
        </Button>
      </div>
    </div>
  </div>
</template>
