<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeGridProps } from '@operon/common-ui';

import type { BulkProxyCheckItem, ProxyProtocol } from './proxy-bulk-check';

import { computed, ref, watch } from 'vue';

import { OperonVxeGrid } from '@operon/common-ui';
import {
  createKernelGatewayClient,
  useGatewayHeartbeat,
  useKernel,
} from '@operon/kernel';

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Textarea,
  toast,
} from '@operon-core/shadcn-ui';

import { Check, Copy, Globe, Play, Square, Trash2 } from '@lucide/vue';

import { useClipboard } from '#/composables';
import { $t } from '#/locales';

import { parseProxyLines, runBulkProxyCheck } from './proxy-bulk-check';

defineOptions({ name: 'ProxyBulkCheckDialog' });

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const gateway = useGatewayHeartbeat({ intervalMs: 5000 });

const rawInput = ref('');
const defaultProtocol = ref<ProxyProtocol>('http');
const timeoutSecs = ref('5');
const checking = ref(false);
const results = ref<BulkProxyCheckItem[]>([]);
const filter = ref<'alive' | 'all' | 'dead'>('all');
const abortController = ref<AbortController | null>(null);

const stats = computed(() => {
  const total = results.value.length;
  const alive = results.value.filter((r) => r.status === 'alive').length;
  const dead = results.value.filter((r) => r.status === 'dead').length;
  const done = alive + dead;
  return { alive, dead, done, total };
});

const filteredResults = computed(() => {
  if (filter.value === 'all') return results.value;
  return results.value.filter((r) => r.status === filter.value);
});

const aliveLines = computed(() =>
  results.value.filter((r) => r.status === 'alive').map((r) => r.raw),
);

const gridRef = ref<null | OperonVxeGridExpose<BulkProxyCheckItem>>(null);
const selectedRows = ref<BulkProxyCheckItem[]>([]);

function syncSelectedRows() {
  const grid = gridRef.value?.getGrid();
  selectedRows.value = grid
    ? (grid.getCheckboxRecords() as BulkProxyCheckItem[])
    : [];
}

const gridOptions = computed<VxeGridProps<BulkProxyCheckItem>>(() => ({
  checkboxConfig: {
    highlight: true,
    isShiftKey: true,
    range: true,
  },
  columns: [
    {
      align: 'center',
      fixed: 'left',
      headerAlign: 'center',
      type: 'checkbox',
      width: 42,
    },
    {
      field: 'id',
      slots: { default: 'index' },
      title: '#',
      width: 48,
    },
    {
      field: 'display',
      minWidth: 160,
      slots: { default: 'proxy' },
      title: $t('page.tools.proxyCheck.colProxy'),
    },
    {
      field: 'status',
      slots: { default: 'status' },
      title: $t('page.tools.proxyCheck.colStatus'),
      width: 112,
    },
    {
      field: 'egressIp',
      minWidth: 150,
      slots: { default: 'details' },
      title: $t('page.tools.proxyCheck.colDetails'),
    },
    {
      align: 'right',
      field: 'actions',
      slots: { default: 'actions' },
      title: '',
      width: 48,
    },
  ],
  data: filteredResults.value,
  maxHeight: 340,
  rowConfig: { isHover: true, keyField: 'id' },
  size: 'mini',
  virtualYConfig: { enabled: true, gt: 40 },
}));

watch(open, (isOpen) => {
  if (!isOpen && checking.value) {
    abortController.value?.abort();
  }
});

async function handleCheck() {
  if (!gateway.isHealthy.value) {
    toast.error($t('page.tools.proxyCheck.gatewayUnreachable'));
    return;
  }
  const entries = parseProxyLines(rawInput.value, defaultProtocol.value);
  if (entries.length === 0) {
    toast.error($t('page.tools.proxyCheck.emptyInput'));
    return;
  }

  abortController.value?.abort();
  const controller = new AbortController();
  abortController.value = controller;
  checking.value = true;
  filter.value = 'all';

  const client = createKernelGatewayClient(kernel.api);

  try {
    await runBulkProxyCheck(
      entries,
      (proxyUri, timeout, signal) =>
        client.browsers.probeProxy(
          { proxy: proxyUri, timeoutSecs: timeout },
          signal,
        ),
      {
        concurrency: 8,
        onUpdate: (items) => {
          results.value = items;
        },
        signal: controller.signal,
        timeoutSecs: Number(timeoutSecs.value) || 5,
      },
    );
  } finally {
    checking.value = false;
    abortController.value = null;
  }
}

function handleStop() {
  abortController.value?.abort();
}

function handleClear() {
  if (checking.value) return;
  rawInput.value = '';
  results.value = [];
  selectedRows.value = [];
  filter.value = 'all';
}

const { copyToClipboard } = useClipboard();

async function copyText(text: string) {
  if (!text) return;
  await copyToClipboard(text, $t('page.tools.proxyCheck.title'));
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex max-h-[85vh] flex-col gap-4 overflow-hidden sm:max-w-3xl"
    >
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Globe class="size-4 text-primary" />
          <span>{{ $t('page.tools.proxyCheck.title') }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('page.tools.proxyCheck.description') }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-2">
        <Field class="gap-2">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <FieldLabel for="bulk-proxy-input" class="text-xs font-medium">
              {{ $t('page.tools.proxyCheck.inputLabel') }}
            </FieldLabel>
            <div class="flex items-center gap-2">
              <Select v-model="defaultProtocol" :disabled="checking">
                <SelectTrigger class="h-8 w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="http">HTTP</SelectItem>
                    <SelectItem value="https">HTTPS</SelectItem>
                    <SelectItem value="socks5">SOCKS5</SelectItem>
                    <SelectItem value="socks5h">SOCKS5H</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Select v-model="timeoutSecs" :disabled="checking">
                <SelectTrigger class="h-8 w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="3">3s</SelectItem>
                    <SelectItem value="5">5s</SelectItem>
                    <SelectItem value="10">10s</SelectItem>
                    <SelectItem value="15">15s</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Textarea
            id="bulk-proxy-input"
            v-model="rawInput"
            :disabled="checking"
            :placeholder="$t('page.tools.proxyCheck.placeholder')"
            class="min-h-28 resize-y"
          />
        </Field>
      </FieldGroup>

      <div
        v-if="results.length > 0"
        class="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <Button
              size="sm"
              class="h-7 px-2.5"
              :variant="filter === 'all' ? 'default' : 'outline'"
              @click="filter = 'all'"
            >
              {{ $t('page.tools.proxyCheck.filterAll') }} ({{ stats.total }})
            </Button>
            <Button
              size="sm"
              class="h-7 px-2.5"
              :variant="filter === 'alive' ? 'default' : 'outline'"
              @click="filter = 'alive'"
            >
              {{ $t('page.tools.proxyCheck.filterAlive') }} ({{ stats.alive }})
            </Button>
            <Button
              size="sm"
              class="h-7 px-2.5"
              :variant="filter === 'dead' ? 'default' : 'outline'"
              @click="filter = 'dead'"
            >
              {{ $t('page.tools.proxyCheck.filterDead') }} ({{ stats.dead }})
            </Button>
            <span v-if="checking" class="ml-1 text-muted-foreground">
              {{ stats.done }} / {{ stats.total }}
            </span>
          </div>

          <div class="flex items-center gap-1.5">
            <Button
              v-if="selectedRows.length > 0"
              size="sm"
              variant="outline"
              class="h-7 px-2.5"
              @click="copyText(selectedRows.map((r) => r.raw).join('\n'))"
            >
              <Copy data-icon="inline-start" />
              {{ $t('common.copy') }} ({{ selectedRows.length }})
            </Button>
            <Button
              size="sm"
              variant="outline"
              class="h-7 px-2.5"
              :disabled="aliveLines.length === 0"
              @click="copyText(aliveLines.join('\n'))"
            >
              <Copy data-icon="inline-start" />
              {{ $t('page.tools.proxyCheck.copyAlive') }} ({{
                aliveLines.length
              }})
            </Button>
          </div>
        </div>

        <OperonVxeGrid
          ref="gridRef"
          class="min-h-0 flex-1"
          :options="gridOptions"
          @checkbox-change="syncSelectedRows"
        >
          <template #index="{ row: item }">
            <span class="text-muted-foreground tabular-nums">
              {{ item.id + 1 }}
            </span>
          </template>

          <template #proxy="{ row: item }">
            <span class="block truncate font-mono text-xs">
              {{ item.display }}
            </span>
          </template>

          <template #status="{ row: item }">
            <Badge
              v-if="item.status === 'alive'"
              variant="outline"
              class="border-success/40 bg-success/10 text-success"
            >
              <Check class="mr-1 size-3" />
              {{ item.rttMs ?? 0 }}ms
            </Badge>
            <Badge v-else-if="item.status === 'dead'" variant="destructive">
              {{ $t('page.tools.proxyCheck.statusDead') }}
            </Badge>
            <span
              v-else-if="item.status === 'checking'"
              class="inline-flex items-center gap-1 text-muted-foreground"
            >
              <Spinner class="size-3" />
              ...
            </span>
            <span v-else class="text-muted-foreground">—</span>
          </template>

          <template #details="{ row: item }">
            <div class="truncate text-muted-foreground">
              <template v-if="item.status === 'alive'">
                <span class="text-foreground">
                  {{ item.egressIp || '-' }}
                </span>
                <span v-if="item.country || item.colo" class="ml-1.5">
                  ({{ [item.country, item.colo].filter(Boolean).join(' · ') }})
                </span>
              </template>
              <span v-else-if="item.error">{{ item.error }}</span>
            </div>
          </template>

          <template #actions="{ row: item }">
            <Button size="icon-xs" variant="ghost" @click="copyText(item.raw)">
              <Copy />
            </Button>
          </template>
        </OperonVxeGrid>
      </div>

      <DialogFooter
        class="flex items-center justify-between gap-2 sm:justify-between"
      >
        <Button
          size="sm"
          variant="ghost"
          :disabled="checking || (!rawInput && results.length === 0)"
          @click="handleClear"
        >
          <Trash2 data-icon="inline-start" />
          {{ $t('page.tools.proxyCheck.clear') }}
        </Button>

        <div class="flex items-center gap-2">
          <Button
            v-if="checking"
            size="sm"
            variant="destructive"
            @click="handleStop"
          >
            <Square data-icon="inline-start" />
            {{ $t('page.tools.proxyCheck.stop') }}
          </Button>
          <Button
            v-else
            size="sm"
            :disabled="!gateway.isHealthy.value || !rawInput.trim()"
            @click="handleCheck"
          >
            <Play data-icon="inline-start" />
            {{ $t('page.tools.proxyCheck.check') }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
