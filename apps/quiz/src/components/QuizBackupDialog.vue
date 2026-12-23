<script lang="ts" setup>
import { ref, watch } from 'vue';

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
  Input,
  Spinner,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Download, Link2, Upload, XCircle } from '@lucide/vue';

import {
  fetchBackupJsonFromUrl,
  importJsonPayload,
  MAX_BACKUP_BYTES,
} from '../data/backup';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import { downloadTextFile } from '../utils/export';

defineOptions({ name: 'QuizBackupDialog' });

const emit = defineEmits<{
  notify: [severity: 'error' | 'info' | 'success', title: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useQuizStore();
const busy = ref(false);
const errorMsg = ref<null | string>(null);
const urlInput = ref('');
const fileInputRef = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
let dragDepth = 0;

function resetDragState() {
  dragDepth = 0;
  isDragging.value = false;
}

watch(open, (isOpen) => {
  if (!isOpen) resetDragState();
});

function isJsonBackupFile(file: File): boolean {
  if (file.name.toLowerCase().endsWith('.json')) return true;
  if (!file.type) return true;
  return file.type.toLowerCase().includes('json');
}

async function restoreParsedBackup(parsed: unknown) {
  const summary = await importJsonPayload(parsed, store);
  emit(
    'notify',
    'success',
    $t('quiz.backupRestoredMsg', {
      questions: summary.questions,
      quizzes: summary.quizzes,
    }),
  );
  open.value = false;
}

async function restoreFile(file: File) {
  if (busy.value) return;
  if (!isJsonBackupFile(file)) {
    errorMsg.value = $t('quiz.backupDropInvalidType');
    return;
  }
  if (file.size > MAX_BACKUP_BYTES) {
    errorMsg.value = $t('quiz.backupFileTooLarge');
    return;
  }
  busy.value = true;
  errorMsg.value = null;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as unknown;
    await restoreParsedBackup(parsed);
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    busy.value = false;
  }
}

async function handleExportBackup() {
  busy.value = true;
  errorMsg.value = null;
  try {
    const payload = await store.exportAllQuizData();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `operon-quiz-backup-${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    emit(
      'notify',
      'success',
      $t('quiz.backupExportedMsg', { count: payload.quizzes.length }),
    );
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    busy.value = false;
  }
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  await restoreFile(file);
}

function handleDragEnter(event: DragEvent) {
  if (busy.value) return;
  if (event.dataTransfer && !event.dataTransfer.types.includes('Files')) return;
  dragDepth += 1;
  isDragging.value = true;
}

function handleDragOver(event: DragEvent) {
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = busy.value ? 'none' : 'copy';
  }
}

function handleDragLeave() {
  if (dragDepth > 0) dragDepth -= 1;
  if (dragDepth === 0) isDragging.value = false;
}

async function handleDrop(event: DragEvent) {
  resetDragState();
  if (busy.value) return;
  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  await restoreFile(file);
}

async function handleUrlRestore() {
  const rawUrl = urlInput.value.trim();
  if (!rawUrl || busy.value) return;
  busy.value = true;
  errorMsg.value = null;
  try {
    const parsed = await fetchBackupJsonFromUrl(rawUrl);
    await restoreParsedBackup(parsed);
    urlInput.value = '';
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="gap-4 sm:max-w-md"
      @dragenter.prevent="handleDragEnter"
      @dragleave.prevent="handleDragLeave"
      @dragover.prevent="handleDragOver"
      @drop.prevent="handleDrop"
    >
      <DialogHeader class="pr-8 text-left">
        <DialogTitle>{{ $t('quiz.backupTitle') }}</DialogTitle>
        <DialogDescription>{{ $t('quiz.backupDesc') }}</DialogDescription>
      </DialogHeader>

      <Alert v-if="errorMsg" variant="destructive">
        <XCircle />
        <AlertDescription>{{ errorMsg }}</AlertDescription>
      </Alert>

      <div class="flex flex-col gap-2.5">
        <Button
          type="button"
          class="min-h-11 w-full"
          :disabled="busy"
          @click="handleExportBackup"
        >
          <Spinner v-if="busy" data-icon="inline-start" />
          <Download v-else data-icon="inline-start" />
          <span>{{ $t('quiz.backupExportBtn') }}</span>
        </Button>

        <button
          type="button"
          :disabled="busy"
          :class="
            cn(
              'flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
              isDragging
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/60 hover:bg-muted/50 hover:text-foreground',
            )
          "
          @click="fileInputRef?.click()"
        >
          <Upload class="size-5 shrink-0" />
          <span class="text-sm font-medium text-foreground">
            {{
              isDragging
                ? $t('quiz.backupDropActive')
                : $t('quiz.backupImportBtn')
            }}
          </span>
          <span class="text-xs text-muted-foreground">
            {{ $t('quiz.backupDropHint') }}
          </span>
        </button>

        <input
          ref="fileInputRef"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleFileChange"
        />
      </div>

      <form
        class="flex flex-col gap-2 border-t border-border/70 pt-3"
        @submit.prevent="handleUrlRestore"
      >
        <label
          for="quiz-backup-url"
          class="text-xs font-medium text-muted-foreground"
        >
          {{ $t('quiz.backupUrlLabel') }}
        </label>
        <div class="flex items-center gap-2">
          <Input
            id="quiz-backup-url"
            v-model="urlInput"
            type="url"
            class="min-h-10 min-w-0 flex-1"
            :disabled="busy"
            :placeholder="$t('quiz.backupUrlPlaceholder')"
          />
          <Button
            type="submit"
            variant="outline"
            class="min-h-10 shrink-0"
            :disabled="busy || !urlInput.trim()"
          >
            <Spinner v-if="busy" data-icon="inline-start" />
            <Link2 v-else data-icon="inline-start" />
            <span>{{ $t('quiz.backupUrlBtn') }}</span>
          </Button>
        </div>
      </form>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
