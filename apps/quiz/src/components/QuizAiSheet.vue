<script lang="ts" setup>
import { onMounted, reactive, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Sparkles, XCircle } from '@lucide/vue';

import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

const emit = defineEmits<{
  generated: [title: string, count: number];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useQuizStore();
const generating = ref(false);
const errMsg = ref<null | string>(null);

const form = reactive({
  baseUrl: 'http://127.0.0.1:11434/v1',
  count: '5',
  difficulty: 'medium',
  language: 'english',
  model: 'llama3.2',
  secretName: '__none__',
  topic: '',
});

onMounted(() => {
  void store.fetchSecretNames();
});

async function handleGenerate() {
  if (!form.topic.trim()) return;
  generating.value = true;
  errMsg.value = null;
  try {
    const created = await store.generateQuiz({
      baseUrl: form.baseUrl.trim(),
      count: Number.parseInt(form.count, 10) || 5,
      difficulty: form.difficulty,
      language: form.language,
      model: form.model.trim() || 'llama3.2',
      save: true,
      secretName: form.secretName === '__none__' ? undefined : form.secretName,
      topic: form.topic.trim(),
    });
    if (created) {
      emit('generated', created.title, created.questions.length);
      form.topic = '';
      open.value = false;
    }
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    generating.value = false;
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      class="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-lg"
    >
      <SheetHeader>
        <SheetTitle>{{ $t('quiz.aiTitle') }}</SheetTitle>
        <SheetDescription>{{ $t('quiz.aiDesc') }}</SheetDescription>
      </SheetHeader>

      <FieldGroup>
        <Field>
          <FieldLabel for="quiz-ai-topic">{{ $t('quiz.aiTopic') }}</FieldLabel>
          <Input
            id="quiz-ai-topic"
            v-model="form.topic"
            :placeholder="$t('quiz.aiTopicPlaceholder')"
          />
        </Field>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel>{{ $t('quiz.aiDifficulty') }}</FieldLabel>
            <Select v-model="form.difficulty">
              <SelectTrigger>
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

          <Field>
            <FieldLabel for="quiz-ai-count">
              {{ $t('quiz.aiCount') }}
            </FieldLabel>
            <Input
              id="quiz-ai-count"
              v-model="form.count"
              type="number"
              min="1"
              max="20"
            />
          </Field>
        </div>

        <Field>
          <FieldLabel for="quiz-ai-endpoint">
            {{ $t('quiz.aiEndpoint') }}
          </FieldLabel>
          <Input id="quiz-ai-endpoint" v-model="form.baseUrl" />
        </Field>

        <Field>
          <FieldLabel for="quiz-ai-model">{{ $t('quiz.aiModel') }}</FieldLabel>
          <Input id="quiz-ai-model" v-model="form.model" />
        </Field>

        <Field>
          <FieldLabel>{{ $t('quiz.aiSecret') }}</FieldLabel>
          <Select v-model="form.secretName">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="__none__">
                  {{ $t('quiz.aiNoSecret') }}
                </SelectItem>
                <SelectItem
                  v-for="name in store.secretNames"
                  :key="name"
                  :value="name"
                >
                  {{ name }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
      </FieldGroup>

      <Alert v-if="errMsg" variant="destructive">
        <XCircle />
        <AlertDescription>{{ errMsg }}</AlertDescription>
      </Alert>

      <SheetFooter>
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
          :disabled="generating || !form.topic.trim()"
          @click="handleGenerate"
        >
          <Spinner v-if="generating" data-icon="inline-start" />
          <Sparkles v-else data-icon="inline-start" />
          <span>{{
            generating ? $t('quiz.generating') : $t('quiz.aiGenerate')
          }}</span>
        </Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
