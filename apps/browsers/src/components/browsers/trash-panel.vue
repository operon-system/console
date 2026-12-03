<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { useKernel } from '@operon/kernel';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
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

const pendingPurge = ref<null | { id: string; name: string }>(null);
const purgeDialogOpen = ref(false);

function requestPurge(item: { id: string; name: string }) {
  pendingPurge.value = item;
  purgeDialogOpen.value = true;
}

async function confirmPurge() {
  const target = pendingPurge.value;
  if (!target) return;
  pendingPurge.value = null;
  purgeDialogOpen.value = false;
  try {
    await store.removeProfile(target.id, true, true);
    kernel.events.notify(
      'success',
      $t('browsers.trash_purged_msg', { name: target.name }),
    );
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

    <AlertDialog v-model:open="purgeDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t('browsers.trash_purge_confirm_title') }}
          </AlertDialogTitle>
          <AlertDialogDescription v-if="pendingPurge">
            {{
              $t('browsers.trash_purge_confirm_desc', {
                name: pendingPurge.name,
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t('common.cancel') }}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="confirmPurge">
            {{ $t('browsers.trash_purge_btn') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>
</template>
