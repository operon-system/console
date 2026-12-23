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
  Input,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Download, Link2, Upload, XCircle } from '@lucide/vue';

import { fetchBackupJsonFromUrl } from '../data/backup';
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

async function restoreParsedBackup(parsed: unknown) {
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
