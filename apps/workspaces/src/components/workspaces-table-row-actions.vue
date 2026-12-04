<script setup lang="ts">
import type { WorkspaceRecord } from '../stores/workspaces';
import type { WorkspaceRowCallbacks } from './workspaces-columns';

import { computed } from 'vue';

import { TableRowActions } from '@operon/common-ui';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { CheckCircle2 } from '@lucide/vue';

import { $t } from '../locales';
import { createWorkspaceRowActionGroups } from './workspaces-columns';

const props = defineProps<{
  actions: WorkspaceRowCallbacks;
  activeWorkspaceId: string;
  workspace: WorkspaceRecord;
}>();

const isActive = computed(() => props.workspace.id === props.activeWorkspaceId);

const actionGroups = computed(() =>
  createWorkspaceRowActionGroups(
    props.workspace,
    props.activeWorkspaceId,
    props.actions,
  ),
);
</script>

<template>
  <TableRowActions :groups="actionGroups" justify="end">
    <template #leading>
      <Badge
        v-if="isActive"
        variant="outline"
        class="border-success/30 bg-success/10 text-success h-7 gap-1 px-2 text-xs font-normal"
      >
        <CheckCircle2 class="size-3" />
        <span>{{ $t('common.active') }}</span>
      </Badge>
      <Button
        v-else
        size="sm"
        variant="outline"
        class="h-7 px-2.5 text-xs shadow-none"
        :disabled="workspace.status !== 'active'"
        @click="actions.onActivate(workspace)"
      >
        {{ $t('common.activate') }}
      </Button>
    </template>
  </TableRowActions>
</template>
