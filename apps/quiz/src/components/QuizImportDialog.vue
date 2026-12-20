<script lang="ts" setup>
import type {
  ImportFormat,
  ImportPreviewResult,
  PromptDifficulty,
  PromptLanguage,
} from '../utils/import-helper';

import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Download,
  FileUp,
  Link2,
  Sparkles,
  Upload,
  XCircle,
} from '@lucide/vue';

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

const emit = defineEmits<{
  imported: [title: string, count: number, id: string];
  merged: [title: string, added: number, skipped: number, id: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const FALLBACK_SAMPLE_CSV = [
  'Question Text,Question Type,Points,Option 1,Option 2,Option 3,Option 4,Option 5,Correct Answer,Question Media,Option Media,Resource',
  'Which SQLite journal mode supports concurrent reads during writes,single answer,2,WAL (Write-Ahead Logging),DELETE,TRUNCATE,MEMORY,,1,,,SQLite WAL allows readers without blocking writers.',
  'Which Axum extractor parses the JSON body,single answer,1,Json<T>,Query<T>,Path<T>,State<T>,,1,async fn create(Json(body): Json<Payload>) {},,axum::extract::Json deserializes request JSON bodies.',
].join('\n');

const AI_COUNT_OPTIONS = [10, 20, 30, 50] as const;

const store = useQuizStore();
const activeTab = ref<'ai' | 'paste'>('paste');
const submitting = ref(false);
const errMsg = ref<null | string>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const promptTextareaRef = ref<HTMLTextAreaElement | null>(null);
const contentTextareaRef = ref<HTMLTextAreaElement | null>(null);
const isDragging = ref(false);
const previewOpen = ref(false);
const copiedState = ref<'link' | 'prompt' | null>(null);
let copiedTimer: null | ReturnType<typeof setTimeout> = null;
let previewTimer: null | ReturnType<typeof setTimeout> = null;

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

const isAppending = computed(() => form.targetQuizId !== '__new__');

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

function refreshPreview() {
  preview.value = previewImportContent(form.content, form.format);
}

watch(
  [() => form.content, () => form.format],
  () => {
    if (previewTimer !== null) clearTimeout(previewTimer);
    previewTimer = setTimeout(refreshPreview, 150);
  },
  { immediate: true },
);

watch(
  () => aiForm.difficulty,
  (val) => {
    if (val === 'easy' || val === 'medium' || val === 'hard') {
      form.difficulty = val;
    }
  },
);

function markCopied(target: 'link' | 'prompt') {
  copiedState.value = target;
  if (copiedTimer !== null) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedState.value = null;
  }, 2000);
}

async function copyText(
  text: string,
  target: 'link' | 'prompt',
  fallbackEl?: HTMLTextAreaElement | null,
) {
  try {
    await navigator.clipboard.writeText(text);
    markCopied(target);
  } catch {
    fallbackEl?.focus();
    fallbackEl?.select();
  }
}

async function loadSample() {
  form.format = 'csv';
  if (!form.title.trim()) {
    form.title = 'Sample Quiz';
  }
  try {
    const res = await fetch(SAMPLE_CSV_PATH);
    if (!res.ok) throw new Error('Sample fetch failed');
    form.content = await res.text();
  } catch {
    form.content = FALLBACK_SAMPLE_CSV;
  }
  errMsg.value = null;
  refreshPreview();
}

function handleFormatChange(val: unknown) {
  if (val === 'csv' || val === 'json') {
    form.format = val;
  }
}

function handleLanguageChange(val: unknown) {
  if (val === 'vi' || val === 'en') {
    aiForm.language = val;
  }
}

function applyPastedContent(raw: string) {
  const detected = detectImportFormat(raw);
  if (detected) {
    form.format = detected;
  }
  form.content = stripCodeFences(raw);
  errMsg.value = null;
  refreshPreview();
}

function handleTextareaPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain');
  if (!text) return;
  const cleaned = stripCodeFences(text);
  const detected = detectImportFormat(text);
  // Only intercept when pasting fenced/detectable content over empty or full text.
  if (cleaned !== text.trim() || (detected && detected !== form.format)) {
    event.preventDefault();
    applyPastedContent(text);
  }
}

async function readFile(file: File) {
  try {
    const raw = await file.text();
    const detected = file.name.toLowerCase().endsWith('.json')
      ? 'json'
      : (detectImportFormat(raw) ?? 'csv');
    form.format = detected;
    form.content = stripCodeFences(raw);
    if (!form.title.trim()) {
      form.title = file.name.replace(/\.(csv|json|txt)$/i, '');
    }
    errMsg.value = null;
    refreshPreview();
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
  isDragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    await readFile(file);
    return;
  }
  const text = event.dataTransfer?.getData('text/plain');
  if (text) {
    applyPastedContent(text);
  }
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
      applyPastedContent(text);
      return;
    }
  } catch {
    // Clipboard read may be denied; fall back to focusing the textarea.
  }
  contentTextareaRef.value?.focus();
}

async function handleSubmit() {
  if (!form.content.trim()) return;
  if (!isAppending.value && !form.title.trim()) return;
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
  if (copiedTimer !== null) clearTimeout(copiedTimer);
  if (previewTimer !== null) clearTimeout(previewTimer);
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
          class="mt-0 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4 sm:px-6"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              :model-value="form.format"
              @update:model-value="handleFormatChange"
            >
              <ToggleGroupItem value="csv">CSV</ToggleGroupItem>
              <ToggleGroupItem value="json">JSON</ToggleGroupItem>
            </ToggleGroup>

            <div class="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                class="min-h-9"
                @click="loadSample"
              >
                <Sparkles data-icon="inline-start" />
                <span>{{ $t('quiz.importLoadSample') }}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                class="min-h-9"
                @click="fileInputRef?.click()"
              >
                <FileUp data-icon="inline-start" />
                <span>{{ $t('quiz.importSelectFile') }}</span>
              </Button>
              <input
                ref="fileInputRef"
                type="file"
                accept=".csv,.json,.txt"
                class="hidden"
                @change="handleFileSelect"
              />
            </div>
          </div>

          <FieldGroup class="gap-3.5">
            <Field v-if="store.quizzes.length > 0">
              <FieldLabel for="quiz-import-target">
                {{ $t('quiz.importTargetLabel') }}
              </FieldLabel>
              <Select v-model="form.targetQuizId">
                <SelectTrigger id="quiz-import-target" class="min-h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="__new__">
                      {{ $t('quiz.importTargetNew') }}
                    </SelectItem>
                    <SelectItem
                      v-for="q in store.quizzes"
                      :key="q.id"
                      :value="q.id"
                    >
                      {{ q.title }} ({{ q.questionCount }})
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field v-if="!isAppending">
              <FieldLabel for="quiz-import-title">
                {{ $t('quiz.importQuizTitle') }}
              </FieldLabel>
              <Input
                id="quiz-import-title"
                v-model="form.title"
                class="min-h-10"
                placeholder="SQLite WAL & Rust Async"
              />
            </Field>

            <div
              v-if="!isAppending"
              class="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            >
              <Field>
                <FieldLabel for="quiz-import-category">
                  {{ $t('quiz.importQuizCategory') }}
                </FieldLabel>
                <Input
                  id="quiz-import-category"
                  v-model="form.category"
                  class="min-h-10"
                />
              </Field>
              <Field>
                <FieldLabel for="quiz-import-difficulty">
                  {{ $t('quiz.aiDifficulty') }}
                </FieldLabel>
                <Select v-model="form.difficulty">
                  <SelectTrigger id="quiz-import-difficulty" class="min-h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="easy">
                        {{ $t('quiz.aiEasy') }}
                      </SelectItem>
                      <SelectItem value="medium">
                        {{ $t('quiz.aiMedium') }}
                      </SelectItem>
                      <SelectItem value="hard">
                        {{ $t('quiz.aiHard') }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel for="quiz-import-content">
                {{ $t('quiz.importContentLabel') }}
              </FieldLabel>
              <div
                :class="
                  cn(
                    'rounded-md transition-colors',
                    isDragging && 'ring-2 ring-primary ring-offset-2',
                  )
                "
                @dragover.prevent="isDragging = true"
                @dragleave.prevent="isDragging = false"
                @drop.prevent="handleDrop"
              >
                <Textarea
                  id="quiz-import-content"
                  ref="contentTextareaRef"
                  v-model="form.content"
                  rows="6"
                  class="font-mono text-xs"
                  :placeholder="$t('quiz.importDropHint')"
                  @paste="handleTextareaPaste"
                />
              </div>
            </Field>
          </FieldGroup>

          <div v-if="form.content.trim()" class="flex flex-col gap-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <Badge
                v-if="!preview.error && preview.count > 0"
                variant="outline"
                class="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 class="size-3.5 shrink-0" />
                <span>
                  {{
                    $t('quiz.importPreviewValid', {
                      count: preview.count,
                      multi: preview.multiCount,
                      single: preview.singleCount,
                    })
                  }}
                </span>
              </Badge>
              <Alert
                v-else-if="preview.error"
                variant="destructive"
                class="py-2"
                aria-live="polite"
              >
                <XCircle />
                <AlertDescription class="break-words text-xs">
                  {{ preview.error }}
                </AlertDescription>
              </Alert>
            </div>

            <Collapsible
              v-if="!preview.error && preview.sample.length > 0"
              v-model:open="previewOpen"
            >
              <CollapsibleTrigger as-child>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="h-8 gap-1 px-2 text-xs text-muted-foreground"
                >
                  <ChevronDown
                    class="size-3.5 transition-transform"
                    :class="previewOpen && 'rotate-180'"
                  />
                  <span>
                    {{
                      $t('quiz.importPreviewToggle', {
                        count: preview.sample.length,
                      })
                    }}
                  </span>
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent class="flex flex-col gap-2 pt-1">
                <div
                  v-for="(q, idx) in preview.sample"
                  :key="idx"
                  class="rounded-md border border-border/70 bg-muted/30 px-3 py-2 text-xs"
                >
                  <div class="break-words font-medium">
                    {{ idx + 1 }}. {{ q.question }}
                  </div>
                  <div class="mt-0.5 text-muted-foreground">
                    {{ q.options.length }} · {{ q.questionType ?? 'single' }}
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

          <Alert v-if="errMsg" variant="destructive" aria-live="polite">
            <XCircle />
            <AlertDescription class="break-words">
              {{ errMsg }}
            </AlertDescription>
          </Alert>
        </TabsContent>

        <TabsContent
          value="ai"
          class="mt-0 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4 sm:px-6"
        >
          <div
            class="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/30 p-3"
          >
            <div class="flex items-center gap-1.5 text-xs font-medium">
              <Link2 class="size-3.5 shrink-0 text-primary" />
              <span>{{ $t('quiz.importTemplateLabel') }}</span>
            </div>
            <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code
                class="min-w-0 flex-1 break-all rounded border border-border/60 bg-background px-2.5 py-1.5 font-mono text-[11px] text-foreground"
              >
                {{ sampleCsvUrl }}
              </code>
              <div class="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  class="min-h-9"
                  @click="copyText(sampleCsvUrl, 'link')"
                >
                  <Check
                    v-if="copiedState === 'link'"
                    data-icon="inline-start"
                  />
                  <Copy v-else data-icon="inline-start" />
                  <span>
                    {{
                      copiedState === 'link'
                        ? $t('quiz.importCopied')
                        : $t('quiz.importCopyLink')
                    }}
                  </span>
                </Button>
                <Button as-child size="sm" variant="outline" class="min-h-9">
                  <a :href="SAMPLE_CSV_PATH" download="quiz-sample.csv">
                    <Download data-icon="inline-start" />
                    <span>{{ $t('quiz.importDownloadSample') }}</span>
                  </a>
                </Button>
              </div>
            </div>
          </div>

          <FieldGroup class="gap-3.5">
            <Field>
              <FieldLabel for="quiz-ai-topic">
                {{ $t('quiz.importAiTopic') }}
              </FieldLabel>
              <Input
                id="quiz-ai-topic"
                v-model="aiForm.topic"
                class="min-h-10"
                :placeholder="$t('quiz.importAiTopicPlaceholder')"
              />
            </Field>

            <div class="flex flex-col gap-3.5 sm:flex-row sm:items-end">
              <Field class="sm:flex-1">
                <FieldLabel>{{ $t('quiz.importAiCount') }}</FieldLabel>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  class="flex flex-nowrap justify-start"
                  :model-value="String(aiForm.count)"
                  @update:model-value="
                    (val) => {
                      if (val !== undefined && val !== '') {
                        aiForm.count = Number(val);
                      }
                    }
                  "
                >
                  <ToggleGroupItem
                    v-for="n in AI_COUNT_OPTIONS"
                    :key="n"
                    :value="String(n)"
                    class="min-h-10 min-w-10 px-2.5 text-xs tabular-nums"
                  >
                    {{ n }}
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>

              <Field class="sm:w-36 sm:shrink-0">
                <FieldLabel for="quiz-ai-difficulty">
                  {{ $t('quiz.aiDifficulty') }}
                </FieldLabel>
                <Select v-model="aiForm.difficulty">
                  <SelectTrigger id="quiz-ai-difficulty" class="min-h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="easy">
                        {{ $t('quiz.aiEasy') }}
                      </SelectItem>
                      <SelectItem value="medium">
                        {{ $t('quiz.aiMedium') }}
                      </SelectItem>
                      <SelectItem value="hard">
                        {{ $t('quiz.aiHard') }}
                      </SelectItem>
                      <SelectItem value="mixed">
                        {{ $t('quiz.importDifficultyMixed') }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field class="sm:w-28 sm:shrink-0">
                <FieldLabel>{{ $t('quiz.importAiLanguage') }}</FieldLabel>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  class="h-10 w-full"
                  :model-value="aiForm.language"
                  @update:model-value="handleLanguageChange"
                >
                  <ToggleGroupItem value="vi" class="h-full flex-1">
                    VI
                  </ToggleGroupItem>
                  <ToggleGroupItem value="en" class="h-full flex-1">
                    EN
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>
            </div>

            <Field>
              <FieldLabel for="quiz-ai-prompt">
                {{ $t('quiz.importPromptLabel') }}
              </FieldLabel>
              <Textarea
                id="quiz-ai-prompt"
                ref="promptTextareaRef"
                :model-value="generatedPrompt"
                readonly
                rows="8"
                class="bg-muted/30 font-mono text-[11px] leading-relaxed"
              />
            </Field>
          </FieldGroup>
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
            @click="copyText(generatedPrompt, 'prompt', promptTextareaRef)"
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
            :disabled="
              submitting ||
              !form.content.trim() ||
              (!isAppending && !form.title.trim())
            "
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
