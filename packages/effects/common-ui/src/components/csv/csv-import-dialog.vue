<script lang="ts" setup>
import type { CsvImportResult } from './csv';

import { computed, ref, watch } from 'vue';

import { $t } from '@operon/locales';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Textarea,
} from '@operon-core/shadcn-ui';
import { downloadFileFromBlob } from '@operon-core/shared/utils';

import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from '@lucide/vue';

import { parseCsvPreview } from './csv';

defineOptions({ name: 'CsvImportDialog' });

const props = withDefaults(
  defineProps<{
    description?: string;
    onImport: (csvText: string) => Promise<CsvImportResult>;
    placeholder?: string;
    requiredColumns?: string[];
    sampleCsv?: string;
    sampleFilename?: string;
    submitLabel?: string;
    title: string;
  }>(),
  {
    description: undefined,
    placeholder: undefined,
    requiredColumns: () => [],
    sampleCsv: undefined,
    sampleFilename: undefined,
    submitLabel: undefined,
  },
);

const open = defineModel<boolean>('open', { default: false });

const csvText = ref('');
const dragging = ref(false);
const importing = ref(false);
const report = ref<CsvImportResult | null>(null);
const localError = ref<null | string>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

watch(open, (isOpen) => {
  if (isOpen) {
    report.value = null;
    localError.value = null;
  }
});

const preview = computed(() => parseCsvPreview(csvText.value));

const missingColumns = computed(() => {
  if (!csvText.value.trim() || props.requiredColumns.length === 0) return [];
  const headerSet = new Set(
    preview.value.headers.map((h) => h.trim().toLowerCase()),
  );
  return props.requiredColumns.filter(
    (col) => !headerSet.has(col.trim().toLowerCase()),
  );
});

const canImport = computed(
  () =>
    !importing.value &&
    csvText.value.trim().length > 0 &&
    !preview.value.error &&
    missingColumns.value.length === 0,
);

function resetFeedback() {
  report.value = null;
  localError.value = null;
}

function loadSample() {
  if (!props.sampleCsv) return;
  csvText.value = props.sampleCsv;
  resetFeedback();
}

function downloadSample() {
  if (!props.sampleCsv) return;
  downloadFileFromBlob({
    fileName: props.sampleFilename || 'sample.csv',
    source: new Blob([`\uFEFF${props.sampleCsv}`], {
      type: 'text/csv;charset=utf-8;',
    }),
  });
}

async function readCsvFile(file: File | null | undefined) {
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (
    file.type &&
    !file.type.includes('csv') &&
    !file.type.startsWith('text/') &&
    !lower.endsWith('.csv')
  ) {
    localError.value = $t('common.csv.invalidFile');
    return;
  }
  csvText.value = await file.text();
  resetFeedback();
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement | null;
  void readCsvFile(input?.files?.[0]);
  if (input) input.value = '';
}

function handleDrop(event: DragEvent) {
  dragging.value = false;
  void readCsvFile(event.dataTransfer?.files?.[0]);
}

async function handleImport() {
  if (!canImport.value) return;
  importing.value = true;
  resetFeedback();
  try {
    report.value = await props.onImport(csvText.value);
  } catch (error: any) {
    localError.value = error?.message || $t('common.failed');
  } finally {
    importing.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[560px]">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <FileSpreadsheet class="text-primary size-4" />
          <span>{{ title }}</span>
        </DialogTitle>
        <DialogDescription v-if="description">
          {{ description }}
        </DialogDescription>
        <DialogDescription v-else class="sr-only">
          {{ title }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-3 py-1">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Label class="text-muted-foreground text-xs">
            {{ $t('common.csv.dropHint') }}
          </Label>

          <div class="flex flex-wrap items-center gap-1.5">
            <input
              ref="fileInputRef"
              type="file"
              accept=".csv,text/csv"
              class="hidden"
              @change="handleFileChange"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              class="h-7 gap-1.5 px-2.5 text-xs"
              @click="fileInputRef?.click()"
            >
              <Upload class="size-3.5" />
              <span>{{ $t('common.csv.chooseFile') }}</span>
            </Button>

            <Button
              v-if="sampleCsv"
              type="button"
              size="sm"
              variant="ghost"
              class="h-7 px-2 text-xs"
              @click="loadSample"
            >
              {{ $t('common.csv.loadSample') }}
            </Button>

            <Button
              v-if="sampleCsv && sampleFilename"
              type="button"
              size="icon-sm"
              variant="ghost"
              class="size-7"
              :title="$t('common.csv.downloadSample')"
              :aria-label="$t('common.csv.downloadSample')"
              @click="downloadSample"
            >
              <Download class="size-3.5" />
            </Button>
          </div>
        </div>

        <div
          class="rounded-md transition-colors"
          :class="dragging ? 'ring-primary bg-primary/5 ring-2' : ''"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="handleDrop"
        >
          <Textarea
            :model-value="csvText"
            :rows="7"
            :placeholder="placeholder"
            class="font-mono text-xs"
            @update:model-value="
              (val) => {
                csvText = String(val ?? '');
                resetFeedback();
              }
            "
          />
        </div>

        <div
          v-if="csvText.trim()"
          class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span>
            {{
              $t('common.csv.previewSummary', {
                headers: preview.headers.length,
                rows: preview.totalRows,
              })
            }}
          </span>
          <span
            v-if="preview.headers.length > 0"
            class="truncate font-mono text-[11px]"
          >
            {{ preview.headers.join(', ') }}
          </span>
        </div>

        <div
          v-if="preview.error || missingColumns.length > 0 || localError"
          class="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"
        >
          <AlertTriangle class="mt-0.5 size-3.5 shrink-0" />
          <span>
            {{
              localError ||
              preview.error ||
              $t('common.csv.missingColumns', {
                columns: missingColumns.join(', '),
              })
            }}
          </span>
        </div>

        <div
          v-if="report"
          class="border-border bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3 text-xs"
        >
          <div class="text-foreground font-medium">
            {{
              $t('common.csv.resultSummary', {
                imported: report.imported,
                skipped: report.skipped,
              })
            }}
          </div>
          <ul
            v-if="report.errors.length > 0"
            class="text-destructive max-h-28 list-inside list-disc overflow-y-auto"
          >
            <li v-for="err in report.errors" :key="err.row">
              Row {{ err.row }}: {{ err.reason }}
            </li>
          </ul>
        </div>
      </div>

      <DialogFooter class="gap-2">
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.close') }}
        </Button>
        <Button type="button" :disabled="!canImport" @click="handleImport">
          <Loader2 v-if="importing" class="mr-1.5 size-3.5 animate-spin" />
          <span>{{ submitLabel || $t('common.csv.importAction') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
