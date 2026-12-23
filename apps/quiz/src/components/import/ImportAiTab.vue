<script lang="ts" setup>
import type {
  PromptDifficulty,
  PromptLanguage,
} from '../../utils/import-helper';

import {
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
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { $t } from '../../locales';

defineOptions({ name: 'ImportAiTab' });

const props = defineProps<{
  count: number;
  difficulty: PromptDifficulty;
  language: PromptLanguage;
  topic: string;
}>();

const emit = defineEmits<{
  'update:count': [value: number];
  'update:difficulty': [value: PromptDifficulty];
  'update:language': [value: PromptLanguage];
  'update:topic': [value: string];
}>();

const AI_COUNT_OPTIONS = [10, 20, 30, 50] as const;

function handleCountChange(val: unknown) {
  if (val !== undefined && val !== '') {
    emit('update:count', Number(val));
  }
}

function handleDifficultyChange(val: unknown) {
  if (val === 'easy' || val === 'medium' || val === 'hard' || val === 'mixed') {
    emit('update:difficulty', val);
  }
}

function handleLanguageChange(val: unknown) {
  if (val === 'vi' || val === 'en') {
    emit('update:language', val);
  }
}
</script>

<template>
  <FieldGroup class="gap-3.5">
    <Field>
      <FieldLabel for="quiz-ai-topic">
        {{ $t('quiz.importAiTopic') }}
      </FieldLabel>
      <Input
        id="quiz-ai-topic"
        :model-value="props.topic"
        class="min-h-10"
        :placeholder="$t('quiz.importAiTopicPlaceholder')"
        @update:model-value="(val) => emit('update:topic', String(val))"
      />
    </Field>

    <div class="flex flex-col gap-3.5 sm:flex-row sm:items-end">
      <Field class="sm:flex-1">
        <FieldLabel id="quiz-ai-count-label">
          {{ $t('quiz.importAiCount') }}
        </FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-labelledby="quiz-ai-count-label"
          class="flex flex-nowrap justify-start"
          :model-value="String(props.count)"
          @update:model-value="handleCountChange"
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
        <Select
          :model-value="props.difficulty"
          @update:model-value="handleDifficultyChange"
        >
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
        <FieldLabel id="quiz-ai-language-label">
          {{ $t('quiz.importAiLanguage') }}
        </FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-labelledby="quiz-ai-language-label"
          class="h-10 w-full"
          :model-value="props.language"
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
  </FieldGroup>
</template>
