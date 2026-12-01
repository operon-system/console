<script setup lang="ts">
import { onMounted } from 'vue';

import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@operon-core/shadcn-ui';

import { Loader2, RotateCcw, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'TrashPanel' });

const kernel = useKernel();
const store = useBrowsersStore();

onMounted(() => {
  void store.fetchTrash().catch(() => {});
});

async function handleRestore(id: string, name: string) {
  try {
    await store.restoreProfile(id);
    kernel.events.notify(
      'success',
      $t('browsers.trash_restored_msg', { name }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  }
}

async function handlePurge(id: string, name: string) {
  try {
    await store.removeProfile(id, true, true);
    kernel.events.notify('success', $t('browsers.trash_purged_msg', { name }));
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  }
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

      <table v-else class="w-full text-left text-xs">
        <thead class="bg-muted/40 border-b">
          <tr>
            <th class="px-3 py-2 font-medium">
              {{ $t('browsers.col_profile') }}
            </th>
            <th class="px-3 py-2 font-medium">
              {{ $t('browsers.col_proxy') }}
            </th>
            <th class="px-3 py-2 font-medium">
              {{ $t('browsers.trash_deleted_at') }}
            </th>
            <th class="px-3 py-2 text-right font-medium">
              {{ $t('browsers.col_actions') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y">
          <tr
            v-for="item in store.trashedItems"
            :key="item.id"
            class="hover:bg-muted/20"
          >
            <td class="px-3 py-2">
              <div class="font-medium">{{ item.name }}</div>
              <div class="text-muted-foreground font-mono text-[11px]">
                {{ item.id }}
              </div>
            </td>
            <td class="px-3 py-2 font-mono">
              <Badge v-if="!item.proxy" variant="outline">
                {{ $t('browsers.direct_badge') }}
              </Badge>
              <span v-else>{{ item.proxy }}</span>
            </td>
            <td class="text-muted-foreground px-3 py-2 font-mono">
              {{ item.deletedAt || '-' }}
            </td>
            <td class="px-3 py-2 text-right">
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
                    class="size-3 animate-spin"
                  />
                  <RotateCcw v-else class="size-3" />
                  <span>{{ $t('browsers.trash_restore_btn') }}</span>
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  class="h-7 gap-1 px-2"
                  :disabled="store.isMutating(item.id)"
                  @click="handlePurge(item.id, item.name)"
                >
                  <Trash2 class="size-3" />
                  <span>{{ $t('browsers.trash_purge_btn') }}</span>
                </Button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </Card>
</template>
