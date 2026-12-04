<script setup lang="ts">
import type { VxeGridProps } from '@operon/common-ui';

import type { PoolProxyRecord } from '../../api/proxies';

import { computed, onMounted, ref, watch } from 'vue';

import { confirm, OperonVxeGrid, useAsyncAction } from '@operon/common-ui';

import {
  Badge,
  Button,
  Card,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Field,
  FieldGroup,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Globe2, Loader2, Plus, Trash2, Upload, Wifi } from '@lucide/vue';

import { $t } from '../../locales';
import { useProxiesStore } from '../../stores/proxies';

defineOptions({ name: 'ProxiesPanel' });

const store = useProxiesStore();
const { execute: executeAdd, isLoading: adding } = useAsyncAction();
const { execute: executeBulkImport, isLoading: bulkImporting } =
  useAsyncAction();
const { execute } = useAsyncAction();

const uriInput = ref('');
const nameInput = ref('');
const showBulk = ref(false);
const bulkText = ref('');
const bulkProtocol = ref('socks5');

const gridOptions = computed<VxeGridProps<PoolProxyRecord>>(() => ({
  columns: [
    {
      field: 'name',
      minWidth: 180,
      slots: { default: 'profile' },
      title: $t('browsers.col_profile'),
    },
    {
      field: 'displayUri',
      minWidth: 200,
      slots: { default: 'proxy' },
      title: $t('browsers.col_proxy'),
    },
    {
      field: 'status',
      minWidth: 140,
      slots: { default: 'status' },
      title: $t('browsers.col_status'),
    },
    {
      align: 'right',
      field: 'actions',
      headerAlign: 'right',
      slots: { default: 'actions' },
      title: $t('browsers.col_actions'),
      width: 150,
    },
  ],
  data: store.items,
  height: '100%',
  loading: store.loading,
  rowConfig: { isHover: true, keyField: 'id' },
  size: 'small',
}));

onMounted(() => {
  void store.fetchProxies().catch(() => {});
});

watch(
  () => store.activeWorkspaceId,
  () => {
    void store.fetchProxies().catch(() => {});
  },
);

async function handleCreate() {
  const clean = uriInput.value.trim();
  if (!clean) return;
  const result = await executeAdd(
    () =>
      store.createProxy({
        name: nameInput.value.trim() || undefined,
        uri: clean,
      }),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: $t('browsers.proxy_added_msg'),
      tracking: { action: 'createProxy', view: 'ProxiesPanel' },
    },
  );
  if (result.ok) {
    uriInput.value = '';
    nameInput.value = '';
  }
}

async function handleBulkImport() {
  if (!bulkText.value.trim()) return;
  const result = await executeBulkImport(
    () => store.batchImport(bulkText.value, bulkProtocol.value),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (res) =>
        $t('browsers.proxy_bulk_result', { count: res.imported }),
      tracking: { action: 'batchImportProxies', view: 'ProxiesPanel' },
    },
  );
  if (result.ok) {
    bulkText.value = '';
    showBulk.value = false;
  }
}

async function handleProbe(id: string) {
  await execute(
    async () => {
      const updated = await store.probeProxy(id);
      if (updated.status !== 'alive') {
        throw new Error(
          $t('browsers.proxy_dead_msg', {
            error: updated.status || 'unreachable',
          }),
        );
      }
      return updated;
    },
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (updated) =>
        $t('browsers.proxy_alive_msg', {
          ip: updated.countryCode || updated.host,
          rtt: updated.latencyMs ?? 0,
        }),
      tracking: { action: 'probeProxy', view: 'ProxiesPanel' },
    },
  );
}

async function requestDelete(id: string) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const res = await execute(() => store.removeProxy(id), {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.proxy_deleted_msg'),
        tracking: { action: 'removeProxy', view: 'ProxiesPanel' },
      });
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('common.delete'),
    content: $t('browsers.proxy_delete_confirm_desc'),
    icon: 'warning',
    title: $t('browsers.proxy_delete_confirm_title'),
  }).catch(() => {});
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

    <FieldGroup>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <Field class="sm:col-span-3">
          <Input
            v-model="nameInput"
            class="h-9"
            :placeholder="$t('browsers.proxy_name_placeholder')"
          />
        </Field>
        <Field class="sm:col-span-7">
          <Input
            v-model="uriInput"
            class="h-9 font-mono"
            placeholder="socks5://user:pass@1.2.3.4:1080"
          />
        </Field>
        <Button
          size="sm"
          class="h-9 gap-1.5 sm:col-span-2"
          :disabled="adding || !uriInput.trim()"
          @click="handleCreate"
        >
          <Loader2
            v-if="adding"
            data-icon="inline-start"
            class="animate-spin"
          />
          <Plus v-else data-icon="inline-start" />
          <span>{{ $t('browsers.proxy_add_btn') }}</span>
        </Button>
      </div>
    </FieldGroup>

    <FieldGroup
      v-if="showBulk"
      class="border-border bg-muted/20 gap-2 rounded-md border p-3"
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
      <Field>
        <Textarea
          v-model="bulkText"
          rows="4"
          class="font-mono text-xs"
          placeholder="1.2.3.4:1080:user:pass&#10;http://user:pass@5.6.7.8:8080"
        />
      </Field>
      <div class="flex justify-end gap-2">
        <Button size="sm" variant="ghost" @click="showBulk = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          size="sm"
          :disabled="bulkImporting || !bulkText.trim()"
          @click="handleBulkImport"
        >
          <Loader2
            v-if="bulkImporting"
            data-icon="inline-start"
            class="animate-spin"
          />
          <span>{{ $t('browsers.proxy_bulk_import_confirm') }}</span>
        </Button>
      </div>
    </FieldGroup>

    <OperonVxeGrid class="min-h-0 flex-1" :options="gridOptions">
      <template #empty>
        <Empty class="py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Globe2 class="text-muted-foreground size-5" />
            </EmptyMedia>
            <EmptyTitle>{{ $t('browsers.proxy_pool_empty') }}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </template>

      <template #profile="{ row: px }">
        <div class="py-0.5 text-xs">
          <div class="font-medium">{{ px.name || px.host }}</div>
          <div class="text-muted-foreground font-mono text-xs">
            {{ px.id }}
          </div>
        </div>
      </template>

      <template #proxy="{ row: px }">
        <span class="font-mono text-xs">{{ px.displayUri }}</span>
      </template>

      <template #status="{ row: px }">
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
          <template v-if="px.latencyMs !== null && px.latencyMs !== undefined">
            · {{ px.latencyMs }}ms
          </template>
          <template v-if="px.countryCode"> · {{ px.countryCode }} </template>
        </Badge>
      </template>

      <template #actions="{ row: px }">
        <div class="inline-flex items-center justify-end gap-1">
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
            @click="requestDelete(px.id)"
          >
            <Trash2 />
          </Button>
        </div>
      </template>
    </OperonVxeGrid>
  </Card>
</template>
