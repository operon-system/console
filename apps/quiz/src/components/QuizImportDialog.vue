<script lang="ts" setup>
import type {
  ImportPreviewResult,
  PromptDifficulty,
  PromptLanguage,
} from '../utils/import-helper';

import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';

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
  toast,
} from '@operon-core/shadcn-ui';

import {
  ArrowRight,
  Check,
  Copy,
  FileUp,
  Sparkles,
  Upload,
} from '@lucide/vue';

import {
  importJsonPayload,
  isBackupOrPackJson,
  MAX_BACKUP_BYTES,
} from '../data/backup';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  buildAiJsonPrompt,
  getSampleJsonUrl,
  previewImportContent,
  SAMPLE_JSON_PATH,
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

const FALLBACK_SAMPLE_JSON = JSON.stringify(
  {
    category: 'general',
    description: 'Minimal sample quiz pack in JSON format.',
    difficulty: 'medium',
    id: 'quiz-sample-json',
    language: 'en',
    questions: [
      {
        correctIndices: [0],
        durationSeconds: 45,
        explanation:
          'WAL appends writes separately so readers keep seeing the last snapshot.',
        options: ['WAL (Write-Ahead Logging)', 'DELETE', 'TRUNCATE', 'MEMORY'],
        points: 1,
        question:
          'Which SQLite journal mode supports concurrent reads during writes?',
        questionType: 'single',
      },
    ],
    slug: 'quiz-sample-json',
    title: 'Sample Quiz (JSON)',
  },
  null,
  2,
);

const store = useQuizStore();
const activeTab = ref<'ai' | 'paste'>('paste');
const submitting = ref(false);
const errMsg = ref<null | string>(null);
const previewOpen = ref(false);
const copiedState = ref<'link' | 'prompt' | null>(null);
const selectedFileName = ref<null | string>(null);
const isDragging = ref(false);

let copiedTimer: null | ReturnType<typeof setTimeout> = null;
let sampleAbortController: AbortController | null = null;
let dragDepth = 0;

const form = reactive<{
  category: string;
  content: string;
  difficulty: string;
  targetQuizId: string;
  title: string;
}>({
  category: 'general',
  content: '',
  difficulty: 'medium',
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
const sampleJsonUrl = computed(() => getSampleJsonUrl());
const generatedPrompt = computed(() =>
  buildAiJsonPrompt({
    count: aiForm.count,
    difficulty: aiForm.difficulty,
    language: aiForm.language,
    sampleUrl: sampleJsonUrl.value,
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

const isStructuredJson = computed(
  () => preview.value.kind === 'backup' || preview.value.kind === 'pack',
);

const canSubmit = computed(
  () =>
    !submitting.value &&
    Boolean(form.content.trim()) &&
    !preview.value.error &&
    preview.value.count > 0 &&
    (isStructuredJson.value || isAppending.value || Boolean(form.title.trim())),
);

function resetDragState() {
  dragDepth = 0;
  isDragging.value = false;
}

function cancelSampleLoad() {
  if (sampleAbortController) {
    sampleAbortController.abort();
    sampleAbortController = null;
  }
}

function refreshPreview() {
  preview.value = previewImportContent(form.content);
}

watch(open, (isOpen) => {
  if (!isOpen) {
    cancelSampleLoad();
    resetDragState();
  }
});

function isJsonFile(file: File): boolean {
  if (file.name.toLowerCase().endsWith('.json')) return true;
  if (!file.type) return true;
  return file.type.toLowerCase().includes('json');
}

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
    errMsg.value = null;
    markCopied(target);
  } catch {
    toast.error($t('quiz.fileReadFailed'));
  }
}

function applyContentImmediate(raw: string, fileName?: string) {
  cancelSampleLoad();
  form.content = stripCodeFences(raw);
  if (fileName !== undefined) {
    selectedFileName.value = fileName;
  }
  errMsg.value = null;
  refreshPreview();
}

function clearContent() {
  cancelSampleLoad();
  form.content = '';
  selectedFileName.value = null;
  previewOpen.value = false;
  errMsg.value = null;
  refreshPreview();
}

async function loadSample() {
  cancelSampleLoad();
  const controller = new AbortController();
  sampleAbortController = controller;
  if (!form.title.trim()) {
    form.title = 'Sample Quiz';
  }
  try {
    const res = await fetch(SAMPLE_JSON_PATH, { signal: controller.signal });
    if (!res.ok) throw new Error('Sample fetch failed');
    const text = await res.text();
    if (controller.signal.aborted || !open.value) return;
    applyContentImmediate(text, 'quiz-sample.json');
  } catch (error) {
    if (
      controller.signal.aborted ||
      !open.value ||
      (error instanceof DOMException && error.name === 'AbortError')
    ) {
      return;
    }
    applyContentImmediate(FALLBACK_SAMPLE_JSON, 'quiz-sample.json');
  } finally {
    if (sampleAbortController === controller) {
      sampleAbortController = null;
    }
  }
}

function resetAfterSuccess() {
  form.title = '';
  form.content = '';
  form.targetQuizId = '__new__';
  selectedFileName.value = null;
  previewOpen.value = false;
  activeTab.value = 'paste';
  resetDragState();
  open.value = false;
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
    resetAfterSuccess();
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    submitting.value = false;
  }
  return true;
}

async function readSingleFile(file: File) {
  if (!isJsonFile(file)) {
    errMsg.value = $t('quiz.importDropInvalidType');
    return;
  }
  if (file.size > MAX_BACKUP_BYTES) {
    errMsg.value = $t('quiz.backupFileTooLarge');
    return;
  }
  try {
    const raw = await file.text();
    if (!isAppending.value && (await tryImportStructuredJson(raw))) return;
    applyContentImmediate(raw, file.name);
    if (!form.title.trim()) {
      form.title = file.name.replace(/\.json$/i, '');
    }
  } catch {
    errMsg.value = $t('quiz.fileReadFailed');
  }
}

async function handleFiles(files: File[]) {
  if (files.length === 0 || submitting.value) return;
  activeTab.value = 'paste';
  if (files.length === 1 && files[0]) {
    await readSingleFile(files[0]);
    return;
  }
  // Multi-file drop: validate all structured quiz packs/backups before importing any.
  submitting.value = true;
  errMsg.value = null;
  try {
    const payloads: unknown[] = [];
    for (const file of files) {
      if (!isJsonFile(file)) {
        throw new Error($t('quiz.importDropInvalidType'));
      }
      if (file.size > MAX_BACKUP_BYTES) {
        throw new Error($t('quiz.backupFileTooLarge'));
      }
      const cleaned = stripCodeFences(await file.text());
      const parsed = JSON.parse(cleaned) as unknown;
      if (!isBackupOrPackJson(parsed)) {
        throw new Error($t('quiz.importDropInvalidType'));
      }
      payloads.push(parsed);
    }
    let totalQuizzes = 0;
    let totalQuestions = 0;
    let firstTitle = '';
    let firstQuizId = '';
    for (const parsed of payloads) {
      const summary = await importJsonPayload(parsed, store);
      totalQuizzes += summary.quizzes;
      totalQuestions += summary.questions;
      if (!firstQuizId) {
        firstTitle = summary.firstTitle;
        firstQuizId = summary.firstQuizId;
      }
    }
    if (totalQuizzes === 1 && firstQuizId) {
      emit('imported', firstTitle, totalQuestions, firstQuizId);
    } else if (totalQuizzes > 0) {
      emit('restored', totalQuizzes, totalQuestions);
    }
    resetAfterSuccess();
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    submitting.value = false;
  }
}

async function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files ? [...input.files] : [];
  input.value = '';
  await handleFiles(files);
}

function handleDragEnter(event: DragEvent) {
  if (submitting.value) return;
  if (event.dataTransfer && !event.dataTransfer.types.includes('Files')) return;
  dragDepth += 1;
  isDragging.value = true;
}

function handleDragOver(event: DragEvent) {
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = submitting.value ? 'none' : 'copy';
  }
}

function handleDragLeave() {
  if (dragDepth > 0) dragDepth -= 1;
  if (dragDepth === 0) isDragging.value = false;
}

async function handleDrop(event: DragEvent) {
  resetDragState();
  if (submitting.value) return;
  const files = event.dataTransfer?.files ? [...event.dataTransfer.files] : [];
  await handleFiles(files);
}

function jumpToImportFromAi() {
  activeTab.value = 'paste';
  if (!form.title.trim() && aiForm.topic.trim()) {
    form.title = aiForm.topic.trim();
  }
}

async function handleSubmit() {
  if (!canSubmit.value) return;
  const cleaned = stripCodeFences(form.content);
  if (
    !isAppending.value &&
    isStructuredJson.value &&
    (await tryImportStructuredJson(cleaned))
  ) {
    return;
  }
  submitting.value = true;
  errMsg.value = null;
  try {
    if (isAppending.value) {
      const merged = await store.appendQuizQuestions(form.targetQuizId, {
        content: cleaned,
        format: 'json',
      });
      emit(
        'merged',
        merged.quiz.title,
        merged.addedCount,
        merged.skippedCount,
        merged.quiz.id,
      );
      resetAfterSuccess();
      return;
    }
    const created = await store.importQuiz({
      category: form.category.trim() || 'general',
      content: cleaned,
      difficulty: form.difficulty,
      format: 'json',
      title: form.title.trim(),
    });
    if (created) {
      emit('imported', created.title, created.questions.length, created.id);
      resetAfterSuccess();
    }
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => {
  cancelSampleLoad();
  if (copiedTimer !== null) clearTimeout(copiedTimer);
});
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
      @dragenter.prevent="handleDragEnter"
      @dragleave.prevent="handleDragLeave"
      @dragover.prevent="handleDragOver"
      @drop.prevent="handleDrop"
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
              <FileUp class="size-3.5 shrink-0" />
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
            v-model:category="form.category"
            v-model:difficulty="form.difficulty"
            v-model:preview-open="previewOpen"
            v-model:target-quiz-id="form.targetQuizId"
            v-model:title="form.title"
            :busy="submitting"
            :content="form.content"
            :err-msg="errMsg"
            :is-appending="isAppending"
            :is-dragging="isDragging"
            :preview="preview"
            :quizzes="store.quizzes"
            :selected-file-name="selectedFileName"
            @clear-content="clearContent"
            @file-select="handleFileSelect"
            @load-sample="loadSample"
          />
        </TabsContent>

        <TabsContent
          value="ai"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-6"
        >
          <ImportAiTab
            v-model:count="aiForm.count"
            v-model:difficulty="aiForm.difficulty"
            v-model:language="aiForm.language"
            v-model:topic="aiForm.topic"
            :copied-link="copiedState === 'link'"
            :sample-json-url="sampleJsonUrl"
            @copy-link="copyText(sampleJsonUrl, 'link')"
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
            @click="jumpToImportFromAi"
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
