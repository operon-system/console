<script lang="ts" setup>
import type {
  ImportFormat,
  ImportPreviewResult,
  PromptDifficulty,
  PromptLanguage,
} from '../utils/import-helper';

import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Copy,
  Sparkles,
  Upload,
} from '@lucide/vue';

import { importJsonPayload, isBackupOrPackJson } from '../data/backup';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  buildAiCsvPrompt,
  detectImportFormat,
  getSampleCsvUrl,
  previewImportContent,
  SAMPLE_CSV_PATH,
  stripCodeFences,
} from '../utils/import-helper';
import ImportAiTab from './import/ImportAiTab.vue';
import ImportPasteTab from './import/ImportPasteTab.vue';

defineOptions({ name: 'QuizImportDialog' });

const emit = defineEmits<{
  imported: [title: string, count: number, id: string];
  merged: [title: string, added: number, skipped: number, id: string];
  restored: [quizzes: number, questions: number];
}>();

const open = defineModel<boolean>('open', { default: false });

const FALLBACK_SAMPLE_CSV = [
  'Question Text,Question Type,Points,Option 1,Option 2,Option 3,Option 4,Option 5,Correct Answer,Question Media,Option Media,Resource',
  'Which SQLite journal mode supports concurrent reads during writes,single answer,2,WAL (Write-Ahead Logging),DELETE,TRUNCATE,MEMORY,,1,,,SQLite WAL allows readers without blocking writers.',
  'Which Axum extractor parses the JSON body,single answer,1,Json<T>,Query<T>,Path<T>,State<T>,,1,async fn create(Json(body): Json<Payload>) {},,axum::extract::Json deserializes request JSON bodies.',
].join('\n');

const store = useQuizStore();
const activeTab = ref<'ai' | 'paste'>('paste');
const submitting = ref(false);
const errMsg = ref<null | string>(null);
const pasteTabRef = ref<InstanceType<typeof ImportPasteTab> | null>(null);
const aiTabRef = ref<InstanceType<typeof ImportAiTab> | null>(null);
const previewOpen = ref(false);
const copiedState = ref<'link' | 'prompt' | null>(null);

let copiedTimer: null | ReturnType<typeof setTimeout> = null;
let previewTimer: null | ReturnType<typeof setTimeout> = null;
let sampleAbortController: AbortController | null = null;
let lastPreviewKey = '';

const form = reactive<{
  category: string;
  content: string;
  difficulty: string;
  format: ImportFormat;
  targetQuizId: string;
  title: string;
}>({
  category: 'general',
  content: '',
  difficulty: 'medium',
  format: 'csv',
  targetQuizId: '__new__',
  title: '',
});

const aiForm = reactive<{
  count: number;
  difficulty: PromptDifficulty;
  language: PromptLanguage;
  topic: string;
}>({
  count: 20,
  difficulty: 'medium',
  language: 'vi',
  topic: '',
});

const isAppending = computed(() => form.targetQuizId !== '__new__');
const sampleCsvUrl = computed(() => getSampleCsvUrl());
const generatedPrompt = computed(() =>
  buildAiCsvPrompt({
    count: aiForm.count,
    difficulty: aiForm.difficulty,
    language: aiForm.language,
    sampleUrl: sampleCsvUrl.value,
    topic: aiForm.topic,
  }),
);

const preview = ref<ImportPreviewResult>({
  count: 0,
  error: null,
  multiCount: 0,
  sample: [],
  singleCount: 0,
  surveyCount: 0,
});

const canSubmit = computed(
  () =>
    !submitting.value &&
    Boolean(form.content.trim()) &&
    (isAppending.value || Boolean(form.title.trim())) &&
    !preview.value.error &&
    preview.value.count > 0,
);

function clearPreviewTimer() {
  if (previewTimer !== null) {
    clearTimeout(previewTimer);
    previewTimer = null;
  }
}

function cancelSampleLoad() {
  if (sampleAbortController) {
    sampleAbortController.abort();
    sampleAbortController = null;
  }
}

function refreshPreview() {
  clearPreviewTimer();
  lastPreviewKey = `${form.format}\0${form.content}`;
  preview.value = previewImportContent(form.content, form.format);
}

watch([open, () => form.content, () => form.format], ([isOpen]) => {
  clearPreviewTimer();
  if (!isOpen) {
    cancelSampleLoad();
    return;
  }
  const key = `${form.format}\0${form.content}`;
  if (key === lastPreviewKey) return;
  if (!form.content.trim()) {
    refreshPreview();
    return;
  }
  previewTimer = setTimeout(refreshPreview, 150);
});

function markCopied(target: 'link' | 'prompt') {
  copiedState.value = target;
  if (copiedTimer !== null) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedState.value = null;
  }, 2000);
}

async function copyText(text: string, target: 'link' | 'prompt') {
  try {
    await navigator.clipboard.writeText(text);
    markCopied(target);
  } catch {
    if (target === 'prompt') {
      aiTabRef.value?.selectPrompt();
    }
  }
}

function handleContentEdit(value: string) {
  cancelSampleLoad();
  form.content = value;
}

function handleFormatChange(format: ImportFormat) {
  cancelSampleLoad();
  form.format = format;
}

function applyContentImmediate(raw: string, format?: ImportFormat) {
  cancelSampleLoad();
  if (format) {
    form.format = format;
  } else {
    const detected = detectImportFormat(raw);
    if (detected) form.format = detected;
  }
  form.content = stripCodeFences(raw);
  errMsg.value = null;
  refreshPreview();
}

async function loadSample() {
  cancelSampleLoad();
  const controller = new AbortController();
  sampleAbortController = controller;
  form.format = 'csv';
  if (!form.title.trim()) {
    form.title = 'Sample Quiz';
  }
  try {
    const res = await fetch(SAMPLE_CSV_PATH, { signal: controller.signal });
    if (!res.ok) throw new Error('Sample fetch failed');
    const text = await res.text();
    if (controller.signal.aborted || !open.value) return;
    form.content = text;
    errMsg.value = null;
    refreshPreview();
  } catch (error) {
    if (
      controller.signal.aborted ||
      !open.value ||
      (error instanceof DOMException && error.name === 'AbortError')
    ) {
      return;
    }
    form.content = FALLBACK_SAMPLE_CSV;
    errMsg.value = null;
    refreshPreview();
  } finally {
    if (sampleAbortController === controller) {
      sampleAbortController = null;
    }
  }
}

function handleTextareaPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain');
  if (!text) return;
  const cleaned = stripCodeFences(text);
  const detected = detectImportFormat(text);
  if (cleaned !== text.trim() || (detected && detected !== form.format)) {
    event.preventDefault();
    applyContentImmediate(text);
  }
}

async function tryImportStructuredJson(raw: string): Promise<boolean> {
  const cleaned = stripCodeFences(raw);
  if (!cleaned.startsWith('{')) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return false;
  }
  if (!isBackupOrPackJson(parsed)) return false;
  submitting.value = true;
  errMsg.value = null;
  try {
    const summary = await importJsonPayload(parsed, store);
    if (summary.kind === 'backup') {
      emit('restored', summary.quizzes, summary.questions);
    } else {
      emit(
        'imported',
        summary.firstTitle,
        summary.questions,
        summary.firstQuizId,
      );
    }
    form.title = '';
    form.content = '';
    previewOpen.value = false;
    activeTab.value = 'paste';
    open.value = false;
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    submitting.value = false;
  }
  return true;
}

async function readFile(file: File) {
  try {
    const raw = await file.text();
    if (await tryImportStructuredJson(raw)) return;
    const detected = file.name.toLowerCase().endsWith('.json')
      ? 'json'
      : (detectImportFormat(raw) ?? 'csv');
    applyContentImmediate(raw, detected);
    if (!form.title.trim()) {
      form.title = file.name.replace(/\.(csv|json|txt)$/i, '');
    }
  } catch {
    errMsg.value = $t('quiz.fileReadFailed');
  }
}

async function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  await readFile(file);
  input.value = '';
}

async function handleDrop(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    await readFile(file);
    return;
  }
  const text = event.dataTransfer?.getData('text/plain');
  if (!text) return;
  if (await tryImportStructuredJson(text)) return;
  applyContentImmediate(text);
}

async function jumpToPasteFromAi() {
  activeTab.value = 'paste';
  if (!form.title.trim() && aiForm.topic.trim()) {
    form.title = aiForm.topic.trim();
  }
  await nextTick();
  try {
    const text = await navigator.clipboard?.readText();
    if (text && text.trim()) {
      applyContentImmediate(text);
      return;
    }
  } catch {
    // Clipboard read may be denied; fall back to focusing the textarea.
  }
  pasteTabRef.value?.focusContent();
}

async function handleSubmit() {
  if (!canSubmit.value) return;
  submitting.value = true;
  errMsg.value = null;
  try {
    const cleaned = stripCodeFences(form.content);
    if (isAppending.value) {
      const merged = await store.appendQuizQuestions(form.targetQuizId, {
        content: cleaned,
        format: form.format,
      });
      emit(
        'merged',
        merged.quiz.title,
        merged.addedCount,
        merged.skippedCount,
        merged.quiz.id,
      );
      form.content = '';
      form.targetQuizId = '__new__';
      previewOpen.value = false;
      activeTab.value = 'paste';
      open.value = false;
      return;
    }
    const created = await store.importQuiz({
      category: form.category.trim() || 'general',
      content: cleaned,
      difficulty: form.difficulty,
      format: form.format,
      title: form.title.trim(),
    });
    if (created) {
      emit('imported', created.title, created.questions.length, created.id);
      form.title = '';
      form.content = '';
      previewOpen.value = false;
      activeTab.value = 'paste';
      open.value = false;
    }
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => {
  cancelSampleLoad();
  clearPreviewTimer();
  if (copiedTimer !== null) clearTimeout(copiedTimer);
});
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
    >
      <DialogHeader
        class="shrink-0 border-b border-border/70 px-5 pt-5 pr-12 pb-4 sm:pl-6"
      >
        <DialogTitle>{{ $t('quiz.importTitle') }}</DialogTitle>
        <DialogDescription>{{ $t('quiz.importDesc') }}</DialogDescription>
      </DialogHeader>

      <Tabs
        v-model="activeTab"
        class="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div class="shrink-0 border-b border-border/60 px-5 py-2.5 sm:px-6">
          <TabsList class="grid w-full grid-cols-2">
            <TabsTrigger value="paste" class="gap-1.5">
              <ClipboardPaste class="size-3.5 shrink-0" />
              <span class="truncate">{{ $t('quiz.importTabPaste') }}</span>
            </TabsTrigger>
            <TabsTrigger value="ai" class="gap-1.5">
              <Sparkles class="size-3.5 shrink-0" />
              <span class="truncate">{{ $t('quiz.importTabAi') }}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="paste"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-6"
        >
          <ImportPasteTab
            ref="pasteTabRef"
            v-model:category="form.category"
            v-model:difficulty="form.difficulty"
            v-model:preview-open="previewOpen"
            v-model:target-quiz-id="form.targetQuizId"
            v-model:title="form.title"
            :content="form.content"
            :err-msg="errMsg"
            :format="form.format"
            :is-appending="isAppending"
            :preview="preview"
            :quizzes="store.quizzes"
            @content-edit="handleContentEdit"
            @drop="handleDrop"
            @file-select="handleFileSelect"
            @load-sample="loadSample"
            @paste="handleTextareaPaste"
            @update:format="handleFormatChange"
          />
        </TabsContent>

        <TabsContent
          value="ai"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-6"
        >
          <ImportAiTab
            ref="aiTabRef"
            v-model:count="aiForm.count"
            v-model:difficulty="aiForm.difficulty"
            v-model:language="aiForm.language"
            v-model:topic="aiForm.topic"
            :copied-link="copiedState === 'link'"
            :generated-prompt="generatedPrompt"
            :sample-csv-url="sampleCsvUrl"
            @copy-link="copyText(sampleCsvUrl, 'link')"
          />
        </TabsContent>
      </Tabs>

      <DialogFooter
        class="shrink-0 flex-row items-center justify-end gap-2 border-t border-border/70 bg-background px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6"
      >
        <template v-if="activeTab === 'ai'">
          <Button
            type="button"
            variant="outline"
            class="min-h-10 flex-1 sm:flex-initial"
            @click="copyText(generatedPrompt, 'prompt')"
          >
            <Check v-if="copiedState === 'prompt'" data-icon="inline-start" />
            <Copy v-else data-icon="inline-start" />
            <span>
              {{
                copiedState === 'prompt'
                  ? $t('quiz.importCopied')
                  : $t('quiz.importCopyPrompt')
              }}
            </span>
          </Button>
          <Button
            type="button"
            class="min-h-10 flex-1 sm:flex-initial"
            @click="jumpToPasteFromAi"
          >
            <span>{{ $t('quiz.importPasteResult') }}</span>
            <ArrowRight data-icon="inline-end" />
          </Button>
        </template>
        <template v-else>
          <Button
            type="button"
            variant="outline"
            class="min-h-10"
            @click="open = false"
          >
            {{ $t('common.cancel') }}
          </Button>
          <Button
            type="button"
            class="min-h-10"
            :disabled="!canSubmit"
            @click="handleSubmit"
          >
            <Spinner v-if="submitting" data-icon="inline-start" />
            <Upload v-else data-icon="inline-start" />
            <span>{{ $t('quiz.importSubmit') }}</span>
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
