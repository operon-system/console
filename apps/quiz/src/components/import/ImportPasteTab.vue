<script lang="ts" setup>
import type { QuizSummaryRecord } from '@operon/quiz-core';

import type {
  ImportFormat,
  ImportPreviewResult,
} from '../../utils/import-helper';

import { ref } from 'vue';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Field,
  FieldGroup,
  FieldLabel,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  CheckCircle2,
  ChevronDown,
  FileUp,
  Sparkles,
  XCircle,
} from '@lucide/vue';

import { $t } from '../../locales';
import QuizMetaFields from '../create/QuizMetaFields.vue';

defineOptions({ name: 'ImportPasteTab' });

const props = defineProps<{
  category: string;
  content: string;
  difficulty: string;
  errMsg: null | string;
  format: ImportFormat;
  isAppending: boolean;
  preview: ImportPreviewResult;
  quizzes: QuizSummaryRecord[];
  targetQuizId: string;
  title: string;
}>();

const emit = defineEmits<{
  contentEdit: [value: string];
  drop: [event: DragEvent];
  fileSelect: [event: Event];
  loadSample: [];
  paste: [event: ClipboardEvent];
  'update:category': [value: string];
  'update:difficulty': [value: string];
  'update:format': [value: ImportFormat];
  'update:targetQuizId': [value: string];
  'update:title': [value: string];
}>();

const previewOpen = defineModel<boolean>('previewOpen', { default: false });

const fileInputRef = ref<HTMLInputElement | null>(null);
const contentTextareaRef = ref<HTMLTextAreaElement | null>(null);
const isDragging = ref(false);

function handleFormatChange(val: unknown) {
  if (val === 'csv' || val === 'json') {
    emit('update:format', val);
  }
}

function handleTargetChange(val: unknown) {
  if (typeof val === 'string') {
    emit('update:targetQuizId', val);
  }
}

function handleDrop(event: DragEvent) {
  isDragging.value = false;
  emit('drop', event);
}

function focusContent() {
  contentTextareaRef.value?.focus();
}

defineExpose({ focusContent });
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        :aria-label="$t('quiz.importFormat')"
        :model-value="props.format"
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
          @click="emit('loadSample')"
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
          @change="emit('fileSelect', $event)"
        />
      </div>
    </div>

    <FieldGroup class="gap-3.5">
      <Field v-if="props.quizzes.length > 0">
        <FieldLabel for="quiz-import-target">
          {{ $t('quiz.importTargetLabel') }}
        </FieldLabel>
        <Select
          :model-value="props.targetQuizId"
          @update:model-value="handleTargetChange"
        >
          <SelectTrigger id="quiz-import-target" class="min-h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="__new__">
                {{ $t('quiz.importTargetNew') }}
              </SelectItem>
              <SelectItem v-for="q in props.quizzes" :key="q.id" :value="q.id">
                {{ q.title }} ({{ q.questionCount }})
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>

      <QuizMetaFields
        v-if="!props.isAppending"
        id-prefix="quiz-import"
        title-placeholder="SQLite WAL & Rust Async"
        :category="props.category"
        :difficulty="props.difficulty"
        :title="props.title"
        @update:category="emit('update:category', $event)"
        @update:difficulty="emit('update:difficulty', $event)"
        @update:title="emit('update:title', $event)"
      />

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
            :model-value="props.content"
            rows="6"
            class="font-mono text-xs"
            :placeholder="$t('quiz.importDropHint')"
            @update:model-value="(val) => emit('contentEdit', String(val))"
            @paste="emit('paste', $event)"
          />
        </div>
      </Field>
    </FieldGroup>

    <div v-if="props.content.trim()" class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <Badge
          v-if="!props.preview.error && props.preview.count > 0"
          variant="outline"
          class="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 class="size-3.5 shrink-0" />
          <span>
            {{
              $t('quiz.importPreviewValid', {
                count: props.preview.count,
                multi: props.preview.multiCount,
                single: props.preview.singleCount,
              })
            }}
          </span>
        </Badge>
        <Alert
          v-else-if="props.preview.error"
          variant="destructive"
          class="py-2"
          aria-live="polite"
        >
          <XCircle />
          <AlertDescription class="break-words text-xs">
            {{ props.preview.error }}
          </AlertDescription>
        </Alert>
      </div>

      <Collapsible
        v-if="!props.preview.error && props.preview.sample.length > 0"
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
                  count: props.preview.sample.length,
                })
              }}
            </span>
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent class="flex flex-col gap-2 pt-1">
          <div
            v-for="(q, idx) in props.preview.sample"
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

    <Alert v-if="props.errMsg" variant="destructive" aria-live="polite">
      <XCircle />
      <AlertDescription class="break-words">
        {{ props.errMsg }}
      </AlertDescription>
    </Alert>
  </div>
</template>
