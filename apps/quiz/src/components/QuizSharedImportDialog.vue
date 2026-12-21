<script lang="ts" setup>
import type { CreateQuizRequest } from '@operon/quiz-core';

import { computed, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@operon-core/shadcn-ui';

import { Download, Link2, XCircle } from '@lucide/vue';

import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  categoryLabel,
  difficultyLabel,
  difficultyVariant,
} from './table/quiz-filter-helpers';

defineOptions({ name: 'QuizSharedImportDialog' });

const props = defineProps<{
  errorMessage: null | string;
  payload: CreateQuizRequest | null;
}>();

const emit = defineEmits<{
  imported: [title: string, count: number, id: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useQuizStore();
const saving = ref(false);
const saveError = ref<null | string>(null);

const sampleQuestions = computed(() =>
  (props.payload?.questions ?? []).slice(0, 3),
);

async function saveSharedQuiz() {
  if (!props.payload || saving.value) return;
  saving.value = true;
  saveError.value = null;
  try {
    const created = await store.createQuiz(props.payload);
    open.value = false;
    emit('imported', created.title, created.questions.length, created.id);
  } catch (error) {
    saveError.value = error instanceof Error ? error.message : String(error);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="gap-4 sm:max-w-lg">
      <DialogHeader class="pr-8 text-left">
        <DialogTitle class="flex items-center gap-2">
          <Link2 class="size-5 shrink-0 text-primary" />
          <span>{{ $t('quiz.sharedImportTitle') }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('quiz.sharedImportDesc') }}
        </DialogDescription>
      </DialogHeader>

      <Alert v-if="errorMessage || saveError" variant="destructive">
        <XCircle />
        <AlertDescription>{{ saveError || errorMessage }}</AlertDescription>
      </Alert>

      <div v-else-if="payload" class="flex flex-col gap-3">
        <div
          class="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted/30 p-3"
        >
          <div class="text-sm font-semibold text-foreground">
            {{ payload.title }}
          </div>
          <p v-if="payload.description" class="text-xs text-muted-foreground">
            {{ payload.description }}
          </p>
          <div class="flex flex-wrap items-center gap-1.5 pt-1">
            <Badge variant="outline" class="font-normal">
              {{ categoryLabel(payload.category || 'general') }}
            </Badge>
            <Badge
              :variant="difficultyVariant(payload.difficulty || 'medium')"
              class="font-normal"
            >
              {{ difficultyLabel(payload.difficulty || 'medium') }}
            </Badge>
            <Badge variant="secondary" class="font-normal tabular-nums">
              {{
                $t('quiz.learnLessonQuestions', {
                  n: payload.questions.length,
                })
              }}
            </Badge>
          </div>
        </div>

        <ol
          v-if="sampleQuestions.length > 0"
          class="flex max-h-48 flex-col gap-1.5 overflow-y-auto text-xs text-muted-foreground"
        >
          <li
            v-for="(q, idx) in sampleQuestions"
            :key="idx"
            class="rounded-md border border-border/50 px-2.5 py-1.5 text-foreground"
          >
            {{ idx + 1 }}. {{ q.question }}
          </li>
        </ol>
      </div>

      <DialogFooter class="flex-row items-center justify-end gap-2">
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          v-if="payload && !errorMessage"
          type="button"
          :disabled="saving"
          data-testid="quiz-shared-import-confirm"
          @click="saveSharedQuiz"
        >
          <Download data-icon="inline-start" />
          <span>{{ $t('quiz.sharedImportSaveBtn') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
