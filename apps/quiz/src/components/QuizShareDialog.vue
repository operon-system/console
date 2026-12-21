<script lang="ts" setup>
import { computed, onBeforeUnmount, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@operon-core/shadcn-ui';

import { Check, Copy, Download, QrCode, XCircle } from '@lucide/vue';
import { encode } from 'uqr';

import { $t } from '../locales';
import { downloadBlob } from '../utils/download';

defineOptions({ name: 'QuizShareDialog' });

const props = withDefaults(
  defineProps<{
    hint?: string;
    showQr?: boolean;
    title: string;
    url: string;
  }>(),
  {
    hint: '',
    showQr: true,
  },
);

const open = defineModel<boolean>('open', { default: false });

const copied = ref(false);
let copyTimer: null | ReturnType<typeof setTimeout> = null;

const qrState = computed(() => {
  if (!open.value || !props.url || !props.showQr) {
    return { error: false, matrix: null };
  }
  try {
    return {
      error: false,
      matrix: encode(props.url, { border: 2, ecc: 'M' }),
    };
  } catch {
    return { error: true, matrix: null };
  }
});
const qrMatrix = computed(() => qrState.value.matrix);
const qrError = computed(() => qrState.value.error);

const qrPath = computed(() => {
  const matrix = qrMatrix.value;
  if (!matrix) return '';
  const parts: string[] = [];
  for (const [y, row] of matrix.data.entries()) {
    for (const [x, dark] of row.entries()) {
      if (dark) parts.push(`M${x},${y}h1v1h-1z`);
    }
  }
  return parts.join('');
});

async function copyLink() {
  try {
    await navigator.clipboard?.writeText(props.url);
    copied.value = true;
    toast.success($t('quiz.shareLinkCopied'));
    if (copyTimer !== null) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copied.value = false;
      copyTimer = null;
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
    downloadBlob('operon-quiz-qr.png', blob);
  }, 'image/png');
}

onBeforeUnmount(() => {
  if (copyTimer !== null) {
    clearTimeout(copyTimer);
    copyTimer = null;
  }
});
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
            <path v-if="qrPath" :d="qrPath" fill="#09090b" />
          </svg>
        </div>

        <Alert
          v-else-if="qrError"
          variant="destructive"
          data-testid="quiz-qr-error"
        >
          <XCircle />
          <AlertDescription>{{ $t('quiz.previewFailed') }}</AlertDescription>
        </Alert>

        <p
          v-if="hint"
          class="text-center text-xs text-muted-foreground"
          data-testid="quiz-share-hint"
        >
          {{ hint }}
        </p>

        <code
          class="max-h-16 w-full overflow-y-auto break-all rounded-md border border-border/70 bg-muted/40 px-2.5 py-2 text-center font-mono text-[11px] text-foreground"
          >{{ url }}</code
        >
      </div>

      <DialogFooter class="flex-row items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          class="min-h-10 flex-1"
          :disabled="!qrMatrix"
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
