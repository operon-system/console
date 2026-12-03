<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Globe2, Loader2, Plus, Trash2, Upload, Wifi } from '@lucide/vue';

import { $t } from '../../locales';
import { useProxiesStore } from '../../stores/proxies';

defineOptions({ name: 'ProxiesPanel' });

const kernel = useKernel();
const store = useProxiesStore();

const uriInput = ref('');
const nameInput = ref('');
const adding = ref(false);
const showBulk = ref(false);
const bulkText = ref('');
const bulkProtocol = ref('socks5');
const bulkImporting = ref(false);

onMounted(() => {
  void store.fetchProxies().catch(() => {});
});

async function handleCreate() {
  const clean = uriInput.value.trim();
  if (!clean) return;
  adding.value = true;
  try {
    await store.createProxy({
      name: nameInput.value.trim() || undefined,
      uri: clean,
    });
    uriInput.value = '';
    nameInput.value = '';
    kernel.events.notify('success', $t('browsers.proxy_added_msg'));
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  } finally {
    adding.value = false;
  }
}

async function handleBulkImport() {
  if (!bulkText.value.trim()) return;
  bulkImporting.value = true;
  try {
    const res = await store.batchImport(bulkText.value, bulkProtocol.value);
    bulkText.value = '';
    showBulk.value = false;
    kernel.events.notify(
      'success',
      $t('browsers.proxy_bulk_result', { count: res.imported }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  } finally {
    bulkImporting.value = false;
  }
}

async function handleProbe(id: string) {
  try {
    const updated = await store.probeProxy(id);
    kernel.events.notify(
      updated.status === 'alive' ? 'success' : 'error',
      updated.status === 'alive'
        ? $t('browsers.proxy_alive_msg', {
            ip: updated.countryCode || updated.host,
            rtt: updated.latencyMs ?? 0,
          })
        : $t('browsers.proxy_dead_msg', { error: 'unreachable' }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  }
}

async function handleDelete(id: string) {
  try {
    await store.removeProxy(id);
    kernel.events.notify('success', $t('browsers.proxy_deleted_msg'));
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
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold">
          {{ $t('browsers.proxy_pool_title') }}
        </h3>
        <p class="text-muted-foreground text-xs">
          {{ $t('browsers.proxy_pool_desc') }}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        class="h-8 gap-1.5"
        @click="showBulk = !showBulk"
      >
        <Upload class="size-3.5" />
        <span>{{ $t('browsers.proxy_bulk_btn') }}</span>
      </Button>
    </div>

    <div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
      <Input
        v-model="nameInput"
        class="h-9 sm:col-span-3"
        :placeholder="$t('browsers.proxy_name_placeholder')"
      />
      <Input
        v-model="uriInput"
        class="h-9 font-mono sm:col-span-7"
        placeholder="socks5://user:pass@1.2.3.4:1080"
      />
      <Button
        size="sm"
        class="h-9 gap-1.5 sm:col-span-2"
        :disabled="adding || !uriInput.trim()"
        @click="handleCreate"
      >
        <Loader2 v-if="adding" class="size-3.5 animate-spin" />
        <Plus v-else class="size-3.5" />
        <span>{{ $t('browsers.proxy_add_btn') }}</span>
      </Button>
    </div>

    <div
      v-if="showBulk"
      class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-medium">
          {{ $t('browsers.proxy_bulk_hint') }}
        </span>
        <Select v-model="bulkProtocol">
          <SelectTrigger class="h-8 w-32 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="socks5">SOCKS5</SelectItem>
              <SelectItem value="http">HTTP</SelectItem>
              <SelectItem value="https">HTTPS</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <Textarea
        v-model="bulkText"
        rows="4"
        class="font-mono text-xs"
        placeholder="1.2.3.4:1080:user:pass&#10;http://user:pass@5.6.7.8:8080"
      />
      <div class="flex justify-end gap-2">
        <Button size="sm" variant="ghost" @click="showBulk = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          size="sm"
          :disabled="bulkImporting || !bulkText.trim()"
          @click="handleBulkImport"
        >
          <Loader2 v-if="bulkImporting" class="mr-1.5 size-3.5 animate-spin" />
          <span>{{ $t('browsers.proxy_bulk_import_confirm') }}</span>
        </Button>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-auto rounded-md border">
      <Empty v-if="!store.loading && store.items.length === 0" class="py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Globe2 class="text-muted-foreground size-5" />
          </EmptyMedia>
          <EmptyTitle>{{ $t('browsers.proxy_pool_empty') }}</EmptyTitle>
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
              {{ $t('browsers.col_status') }}
            </TableHead>
            <TableHead class="text-right">
              {{ $t('browsers.col_actions') }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="px in store.items" :key="px.id">
            <TableCell>
              <div class="font-medium">{{ px.name || px.host }}</div>
              <div class="text-muted-foreground font-mono text-xs">
                {{ px.id }}
              </div>
            </TableCell>
            <TableCell class="font-mono">{{ px.displayUri }}</TableCell>
            <TableCell>
              <Badge
                variant="outline"
                :class="
                  px.status === 'alive'
                    ? 'border-success/30 bg-success/10 text-success'
                    : px.status === 'dead'
                      ? 'border-destructive/30 bg-destructive/10 text-destructive'
                      : ''
                "
              >
                {{ px.status }}
                <template
                  v-if="px.latencyMs !== null && px.latencyMs !== undefined"
                >
                  · {{ px.latencyMs }}ms
                </template>
                <template v-if="px.countryCode">
                  · {{ px.countryCode }}
                </template>
              </Badge>
            </TableCell>
            <TableCell class="text-right">
              <div class="inline-flex items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  class="h-7 gap-1 px-2"
                  :disabled="store.isMutating(px.id)"
                  @click="handleProbe(px.id)"
                >
                  <Loader2
                    v-if="store.isMutating(px.id)"
                    data-icon="inline-start"
                    class="animate-spin"
                  />
                  <Wifi v-else data-icon="inline-start" />
                  <span>{{ $t('browsers.test_proxy_btn') }}</span>
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  class="text-destructive size-7"
                  :disabled="store.isMutating(px.id)"
                  @click="handleDelete(px.id)"
                >
                  <Trash2 />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  </Card>
</template>
