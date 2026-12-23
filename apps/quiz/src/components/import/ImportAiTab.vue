<script lang="ts" setup>
import type {
  PromptDifficulty,
  PromptLanguage,
} from '../../utils/import-helper';

import { ref } from 'vue';

import {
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
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { Check, Copy, Download, Link2 } from '@lucide/vue';

import { $t } from '../../locales';
import { SAMPLE_JSON_PATH } from '../../utils/import-helper';

defineOptions({ name: 'ImportAiTab' });

const props = defineProps<{
  copiedLink: boolean;
  count: number;
  difficulty: PromptDifficulty;
  generatedPrompt: string;
  language: PromptLanguage;
  sampleJsonUrl: string;
  topic: string;
}>();

const emit = defineEmits<{
  copyLink: [];
  'update:count': [value: number];
  'update:difficulty': [value: PromptDifficulty];
  'update:language': [value: PromptLanguage];
  'update:topic': [value: string];
}>();

const AI_COUNT_OPTIONS = [10, 20, 30, 50] as const;

const promptTextareaRef = ref<HTMLTextAreaElement | null>(null);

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

function selectPrompt() {
  promptTextareaRef.value?.focus();
  promptTextareaRef.value?.select();
}

defineExpose({ selectPrompt });
</script>

<template>
  <div class="flex flex-col gap-4">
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
          {{ props.sampleJsonUrl }}
        </code>
        <div class="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            class="min-h-9"
            @click="emit('copyLink')"
          >
            <Check v-if="props.copiedLink" data-icon="inline-start" />
            <Copy v-else data-icon="inline-start" />
            <span>
              {{
                props.copiedLink
                  ? $t('quiz.importCopied')
                  : $t('quiz.importCopyLink')
              }}
            </span>
          </Button>
          <Button as-child size="sm" variant="outline" class="min-h-9">
            <a :href="SAMPLE_JSON_PATH" download="quiz-sample.json">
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

      <Field>
        <FieldLabel for="quiz-ai-prompt">
          {{ $t('quiz.importPromptLabel') }}
        </FieldLabel>
        <Textarea
          id="quiz-ai-prompt"
          ref="promptTextareaRef"
          :model-value="props.generatedPrompt"
          readonly
          rows="8"
          class="bg-muted/30 font-mono text-[11px] leading-relaxed"
        />
      </Field>
    </FieldGroup>
  </div>
</template>
