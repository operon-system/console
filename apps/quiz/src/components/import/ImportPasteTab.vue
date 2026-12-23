<script lang="ts" setup>
import type { QuizSummaryRecord } from '@operon/quiz-core';

import type { ImportPreviewResult } from '../../utils/import-helper';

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
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  CheckCircle2,
  ChevronDown,
  FileJson,
  Sparkles,
  Upload,
  X,
  XCircle,
} from '@lucide/vue';

import { $t } from '../../locales';
import QuizMetaFields from '../create/QuizMetaFields.vue';

defineOptions({ name: 'ImportPasteTab' });

const props = defineProps<{
  busy: boolean;
  category: string;
  content: string;
  difficulty: string;
  errMsg: null | string;
  isAppending: boolean;
  isDragging: boolean;
  preview: ImportPreviewResult;
  quizzes: QuizSummaryRecord[];
  selectedFileName: null | string;
  targetQuizId: string;
  title: string;
}>();

const emit = defineEmits<{
  clearContent: [];
  fileSelect: [event: Event];
  loadSample: [];
  'update:category': [value: string];
  'update:difficulty': [value: string];
  'update:targetQuizId': [value: string];
  'update:title': [value: string];
}>();

const previewOpen = defineModel<boolean>('previewOpen', { default: false });

const fileInputRef = ref<HTMLInputElement | null>(null);

function handleTargetChange(val: unknown) {
  if (typeof val === 'string') {
    emit('update:targetQuizId', val);
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-end gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="min-h-9"
        :disabled="props.busy"
        @click="emit('loadSample')"
      >
        <Sparkles data-icon="inline-start" />
        <span>{{ $t('quiz.importLoadSample') }}</span>
      </Button>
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

      <Field>
        <FieldLabel for="quiz-import-file">
          {{ $t('quiz.importContentLabel') }}
        </FieldLabel>
        <button
          type="button"
          :disabled="props.busy"
          data-testid="quiz-import-dropzone"
          :class="
            cn(
              'flex min-h-32 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
              props.isDragging
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/60 hover:bg-muted/50 hover:text-foreground',
            )
          "
          @click="fileInputRef?.click()"
        >
          <Upload class="size-6 shrink-0" />
          <span class="text-sm font-medium text-foreground">
            {{
              props.isDragging
                ? $t('quiz.importDropActive')
                : $t('quiz.importSelectFile')
            }}
          </span>
          <span class="text-xs text-muted-foreground">
            {{ $t('quiz.importDropHint') }}
          </span>
        </button>

        <input
          id="quiz-import-file"
          ref="fileInputRef"
          type="file"
          accept=".json,application/json"
          multiple
          class="hidden"
          @change="emit('fileSelect', $event)"
        />
      </Field>

      <div
        v-if="props.selectedFileName || props.content.trim()"
        class="flex flex-col gap-2"
      >
        <div
          class="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2"
        >
          <div class="flex min-w-0 items-center gap-2">
            <FileJson class="size-4 shrink-0 text-primary" />
            <span class="truncate text-xs font-medium text-foreground">
              {{ props.selectedFileName || 'quiz-sample.json' }}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="size-7 shrink-0"
            :aria-label="$t('common.cancel')"
            @click="emit('clearContent')"
          >
            <X class="size-3.5" />
          </Button>
        </div>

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

      <QuizMetaFields
        v-if="!props.isAppending && props.content.trim()"
        id-prefix="quiz-import"
        title-placeholder="SQLite WAL & Rust Async"
        :category="props.category"
        :difficulty="props.difficulty"
        :title="props.title"
        @update:category="emit('update:category', $event)"
        @update:difficulty="emit('update:difficulty', $event)"
        @update:title="emit('update:title', $event)"
      />
    </FieldGroup>

    <Alert v-if="props.errMsg" variant="destructive" aria-live="polite">
      <XCircle />
      <AlertDescription class="break-words">
        {{ props.errMsg }}
      </AlertDescription>
    </Alert>
  </div>
</template>
