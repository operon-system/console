<script lang="ts" setup>
import { computed, ref } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@operon-core/shadcn-ui';

import { Check, Copy, Download, QrCode } from '@lucide/vue';
import { encode } from 'uqr';

import { $t } from '../locales';

defineOptions({ name: 'QuizShareDialog' });

const props = defineProps<{
  title: string;
  url: string;
}>();

const open = defineModel<boolean>('open', { default: false });

const copied = ref(false);

const qrMatrix = computed(() => {
  if (!props.url) return null;
  return encode(props.url, { border: 2, ecc: 'M' });
});

const qrCells = computed(() => {
  const matrix = qrMatrix.value;
  if (!matrix) return [];
  const cells: { x: number; y: number }[] = [];
  for (const [y, row] of matrix.data.entries()) {
    for (const [x, dark] of row.entries()) {
      if (dark) cells.push({ x, y });
    }
  }
  return cells;
});

async function copyLink() {
  try {
    await navigator.clipboard?.writeText(props.url);
    copied.value = true;
    toast.success($t('quiz.shareLinkCopied'));
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    toast.info(props.url);
  }
}

function downloadQrPng() {
  const matrix = qrMatrix.value;
  if (!matrix) return;
  const size = 512;
  const scale = Math.floor(size / matrix.size);
  const canvasSize = scale * matrix.size;
  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasSize, canvasSize);
  ctx.fillStyle = '#09090b';
  for (const [y, row] of matrix.data.entries()) {
    for (const [x, dark] of row.entries()) {
      if (dark) ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = 'operon-quiz-qr.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }, 'image/png');
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="gap-4 sm:max-w-sm">
      <DialogHeader class="pr-8 text-left">
        <DialogTitle class="flex items-center gap-2">
          <QrCode class="size-5 shrink-0 text-primary" />
          <span>{{ $t('quiz.shareQrTitle') }}</span>
        </DialogTitle>
        <DialogDescription class="break-words">
          {{ title }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col items-center gap-3">
        <!-- White frame ensures any camera scans reliably in dark mode. -->
        <div
          v-if="qrMatrix"
          class="rounded-xl border border-border bg-white p-3 shadow-xs"
          data-testid="quiz-qr-frame"
        >
          <svg
            :viewBox="`0 0 ${qrMatrix.size} ${qrMatrix.size}`"
            class="size-52"
            shape-rendering="crispEdges"
            role="img"
            :aria-label="title"
          >
            <rect
              :width="qrMatrix.size"
              :height="qrMatrix.size"
              fill="#ffffff"
            />
            <rect
              v-for="(cell, idx) in qrCells"
              :key="idx"
              :x="cell.x"
              :y="cell.y"
              width="1"
              height="1"
              fill="#09090b"
            />
          </svg>
        </div>

        <code
          class="w-full break-all rounded-md border border-border/70 bg-muted/40 px-2.5 py-2 text-center font-mono text-[11px] text-foreground"
          >{{ url }}</code
        >
      </div>

      <DialogFooter class="flex-row items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          class="min-h-10 flex-1"
          @click="downloadQrPng"
        >
          <Download data-icon="inline-start" />
          <span>{{ $t('quiz.shareDownloadQr') }}</span>
        </Button>
        <Button type="button" class="min-h-10 flex-1" @click="copyLink">
          <Check v-if="copied" data-icon="inline-start" />
          <Copy v-else data-icon="inline-start" />
          <span>
            {{ copied ? $t('quiz.importCopied') : $t('quiz.importCopyLink') }}
          </span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
