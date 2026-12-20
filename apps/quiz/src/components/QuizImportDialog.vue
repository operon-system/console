<script lang="ts" setup>
import { reactive, ref } from 'vue';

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
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { FileUp, Sparkles, Upload, XCircle } from '@lucide/vue';

import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

const emit = defineEmits<{
  imported: [title: string, count: number];
}>();

const open = defineModel<boolean>('open', { default: false });

const SAMPLE_JOVVIX_CSV = [
  'Question Text,Question Type,Points,Option 1,Option 2,Option 3,Option 4,Option 5,Correct Answer,Question Media,Option Media,Resource',
  'Which SQLite journal mode supports concurrent reads during writes,single answer,2,WAL (Write-Ahead Logging),DELETE,TRUNCATE,MEMORY,,1,,,SQLite WAL allows readers without blocking writers.',
  'Which Axum extractor parses the JSON body,single answer,1,Json<T>,Query<T>,Path<T>,State<T>,,1,async fn create(Json(body): Json<Payload>) {},,axum::extract::Json deserializes request JSON bodies.',
].join('\n');

const store = useQuizStore();
const submitting = ref(false);
const errMsg = ref<null | string>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

const form = reactive<{
  category: string;
  content: string;
  difficulty: string;
  format: 'csv' | 'json';
  title: string;
}>({
  category: 'engineering',
  content: '',
  difficulty: 'medium',
  format: 'csv',
  title: '',
});

function loadSample() {
  form.format = 'csv';
  if (!form.title.trim()) {
    form.title = 'SQLite & Rust Essentials';
  }
  form.content = SAMPLE_JOVVIX_CSV;
  errMsg.value = null;
}

function handleFormatChange(val: unknown) {
  if (val === 'csv' || val === 'json') {
    form.format = val;
  }
}

async function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    form.content = await file.text();
    if (!form.title.trim()) {
      form.title = file.name.replace(/\.(csv|json)$/i, '');
    }
    form.format = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv';
    errMsg.value = null;
  } catch {
    errMsg.value = $t('quiz.fileReadFailed');
  } finally {
    input.value = '';
  }
}

async function handleSubmit() {
  if (!form.title.trim() || !form.content.trim()) return;
  submitting.value = true;
  errMsg.value = null;
  try {
    const created = await store.importQuiz({
      category: form.category.trim() || 'general',
      content: form.content,
      difficulty: form.difficulty,
      format: form.format,
      title: form.title.trim(),
    });
    if (created) {
      emit('imported', created.title, created.questions.length);
      form.title = '';
      form.content = '';
      open.value = false;
    }
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{{ $t('quiz.importTitle') }}</DialogTitle>
        <DialogDescription>{{ $t('quiz.importDesc') }}</DialogDescription>
      </DialogHeader>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          :model-value="form.format"
          @update:model-value="handleFormatChange"
        >
          <ToggleGroupItem value="csv">CSV (jovVix)</ToggleGroupItem>
          <ToggleGroupItem value="json">JSON</ToggleGroupItem>
        </ToggleGroup>

        <div class="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" @click="loadSample">
            <Sparkles data-icon="inline-start" />
            <span>{{ $t('quiz.importLoadSample') }}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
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

      <FieldGroup class="gap-4">
        <Field>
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

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  <SelectItem value="easy">{{ $t('quiz.aiEasy') }}</SelectItem>
                  <SelectItem value="medium">
                    {{ $t('quiz.aiMedium') }}
                  </SelectItem>
                  <SelectItem value="hard">{{ $t('quiz.aiHard') }}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field>
          <FieldLabel for="quiz-import-content">
            {{ $t('quiz.importContentLabel') }}
          </FieldLabel>
          <Textarea
            id="quiz-import-content"
            v-model="form.content"
            rows="7"
            class="font-mono text-xs"
            placeholder="Question Text,Question Type,Points,Option 1,Option 2,..."
          />
        </Field>
      </FieldGroup>

      <Alert v-if="errMsg" variant="destructive" aria-live="polite">
        <XCircle />
        <AlertDescription>{{ errMsg }}</AlertDescription>
      </Alert>

      <DialogFooter class="gap-2">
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
          :disabled="submitting || !form.title.trim() || !form.content.trim()"
          @click="handleSubmit"
        >
          <Spinner v-if="submitting" data-icon="inline-start" />
          <Upload v-else data-icon="inline-start" />
          <span>{{ $t('quiz.importSubmit') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
