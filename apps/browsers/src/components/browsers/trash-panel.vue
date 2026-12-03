<script setup lang="ts">
import { onMounted } from 'vue';

import { confirm, useAsyncAction } from '@operon/common-ui';

import {
  Badge,
  Button,
  Card,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@operon-core/shadcn-ui';

import { Loader2, RotateCcw, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'TrashPanel' });

const store = useBrowsersStore();
const { execute } = useAsyncAction();

onMounted(() => {
  void store.fetchTrash().catch(() => {});
});

async function handleRestore(id: string, name: string) {
  await execute(() => store.restoreProfile(id), {
    errorFallback: $t('browsers.browser_action_failed'),
    success: $t('browsers.trash_restored_msg', { name }),
    tracking: { action: 'restoreProfile', view: 'TrashPanel' },
  });
}

async function requestPurge(item: { id: string; name: string }) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const res = await execute(
        () => store.removeProfile(item.id, true, true),
        {
          errorFallback: $t('browsers.browser_action_failed'),
          success: $t('browsers.trash_purged_msg', { name: item.name }),
          tracking: { action: 'purgeProfile', view: 'TrashPanel' },
        },
      );
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('browsers.trash_purge_btn'),
    content: $t('browsers.trash_purge_confirm_desc', { name: item.name }),
    icon: 'warning',
    title: $t('browsers.trash_purge_confirm_title'),
  }).catch(() => {});
}
</script>

<template>
  <Card class="border-border flex min-h-0 flex-1 flex-col gap-3 p-4">
    <div>
      <h3 class="text-sm font-semibold">{{ $t('browsers.trash_title') }}</h3>
      <p class="text-muted-foreground text-xs">
        {{ $t('browsers.trash_desc') }}
      </p>
    </div>

    <div class="min-h-0 flex-1 overflow-auto rounded-md border">
      <Empty
        v-if="!store.trashLoading && store.trashedItems.length === 0"
        class="py-12"
      >
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Trash2 class="text-muted-foreground size-5" />
          </EmptyMedia>
          <EmptyTitle>{{ $t('browsers.trash_empty') }}</EmptyTitle>
        </EmptyHeader>
      </Empty>

      <Table v-else class="text-xs">
        <TableHeader class="bg-muted/40">
          <TableRow>
            <TableHead>
              {{ $t('browsers.col_profile') }}
            </TableHead>
            <TableHead>
              {{ $t('browsers.col_proxy') }}
            </TableHead>
            <TableHead>
              {{ $t('browsers.trash_deleted_at') }}
            </TableHead>
            <TableHead class="text-right">
              {{ $t('browsers.col_actions') }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="item in store.trashedItems" :key="item.id">
            <TableCell>
              <div class="font-medium">{{ item.name }}</div>
              <div class="text-muted-foreground font-mono text-xs">
                {{ item.id }}
              </div>
            </TableCell>
            <TableCell class="font-mono">
              <Badge v-if="!item.proxy" variant="outline">
                {{ $t('browsers.direct_badge') }}
              </Badge>
              <span v-else>{{ item.proxy }}</span>
            </TableCell>
            <TableCell class="text-muted-foreground font-mono">
              {{ item.deletedAt || '-' }}
            </TableCell>
            <TableCell class="text-right">
              <div class="inline-flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  class="h-7 gap-1 px-2"
                  :disabled="store.isMutating(item.id)"
                  @click="handleRestore(item.id, item.name)"
                >
                  <Loader2
                    v-if="store.isMutating(item.id)"
                    data-icon="inline-start"
                    class="animate-spin"
                  />
                  <RotateCcw v-else data-icon="inline-start" />
                  <span>{{ $t('browsers.trash_restore_btn') }}</span>
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  class="h-7 gap-1 px-2"
                  :disabled="store.isMutating(item.id)"
                  @click="requestPurge({ id: item.id, name: item.name })"
                >
                  <Trash2 data-icon="inline-start" />
                  <span>{{ $t('browsers.trash_purge_btn') }}</span>
                </Button>
              </div>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  </Card>
</template>
