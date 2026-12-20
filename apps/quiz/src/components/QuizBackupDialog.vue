<script lang="ts" setup>
import { ref } from 'vue';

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
  Spinner,
} from '@operon-core/shadcn-ui';

import { Download, Upload, XCircle } from '@lucide/vue';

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
const fileInputRef = ref<HTMLInputElement | null>(null);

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
  busy.value = true;
  errorMsg.value = null;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as unknown;
    const summary = await store.importAllQuizData(parsed);
    emit(
      'notify',
      'success',
      $t('quiz.backupRestoredMsg', {
        questions: summary.questions,
        quizzes: summary.quizzes,
      }),
    );
    open.value = false;
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="gap-4 sm:max-w-md">
      <DialogHeader class="pr-8 text-left">
        <DialogTitle>{{ $t('quiz.backupTitle') }}</DialogTitle>
        <DialogDescription>{{ $t('quiz.backupDesc') }}</DialogDescription>
      </DialogHeader>

      <Alert v-if="errorMsg" variant="destructive">
        <XCircle />
        <AlertDescription>{{ errorMsg }}</AlertDescription>
      </Alert>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button
          type="button"
          class="min-h-11"
          :disabled="busy"
          @click="handleExportBackup"
        >
          <Spinner v-if="busy" data-icon="inline-start" />
          <Download v-else data-icon="inline-start" />
          <span>{{ $t('quiz.backupExportBtn') }}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          class="min-h-11"
          :disabled="busy"
          @click="fileInputRef?.click()"
        >
          <Upload data-icon="inline-start" />
          <span>{{ $t('quiz.backupImportBtn') }}</span>
        </Button>
        <input
          ref="fileInputRef"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleFileChange"
        />
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
