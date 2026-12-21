<script lang="ts" setup>
import type { DraftQuestion, DraftQuestionType } from '../../draft-question';

import { computed } from 'vue';

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Input,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Copy, Plus, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import { optionLetter } from '../../utils/constants';

defineOptions({ name: 'QuizDraftQuestionCard' });

const props = defineProps<{
  canRemove: boolean;
  draft: DraftQuestion;
  index: number;
  rowKey: number;
}>();

const emit = defineEmits<{
  duplicate: [];
  remove: [];
  'update:draft': [value: DraftQuestion];
}>();

const isMulti = computed(() => props.draft.questionType === 'multi');
const isSurvey = computed(() => props.draft.questionType === 'survey');
const isImageMedia = computed(
  () =>
    props.draft.mediaType === 'image_data' ||
    /^data:image\//i.test(props.draft.mediaContent),
);

function patchDraft(partial: Partial<DraftQuestion>) {
  emit('update:draft', { ...props.draft, ...partial });
}

function handleTypeChange(val: unknown) {
  const questionType: DraftQuestionType =
    val === 'multi' || val === 'survey' ? val : 'single';
  patchDraft({ questionType });
}

function handleSingleCorrectChange(val: unknown) {
  if (typeof val === 'string') {
    patchDraft({ correctIndex: val });
  }
}

function toggleMultiCorrect(optZeroIdx: number) {
  const current = props.draft.correctIndices ?? [];
  const next = current.includes(optZeroIdx)
    ? current.filter((i) => i !== optZeroIdx)
    : [...current, optZeroIdx].toSorted((a, b) => a - b);
  patchDraft({ correctIndices: next });
}

function updateOption(optZeroIdx: number, value: number | string) {
  const next = [...props.draft.options];
  next[optZeroIdx] = String(value);
  patchDraft({ options: next });
}

function addFifthOption() {
  if (props.draft.options.length < 5) {
    patchDraft({ options: [...props.draft.options, ''] });
  }
}

function optionControlId(optIdx: number): string {
  return `q-${props.rowKey}-${isMulti.value ? 'mopt' : 'opt'}-${optIdx}`;
}

function optionInputId(optIdx: number): string {
  return `q-${props.rowKey}-text-${optIdx}`;
}

function optionLabelFor(optIdx: number): string {
  return isSurvey.value ? optionInputId(optIdx) : optionControlId(optIdx);
}
</script>

<template>
  <Card class="gap-4 py-4 shadow-none sm:py-5">
    <CardHeader
      class="flex flex-row items-center justify-between gap-2 px-4 sm:px-5"
    >
      <CardTitle class="text-sm font-medium text-foreground">
        {{ $t('quiz.questionLabel') }} #{{ index + 1 }}
      </CardTitle>
      <div class="flex items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          class="min-h-9 text-muted-foreground hover:text-foreground"
          :aria-label="`${$t('quiz.duplicateQuestion')} #${index + 1}`"
          :title="$t('quiz.duplicateQuestion')"
          @click="emit('duplicate')"
        >
          <Copy />
        </Button>
        <Button
          v-if="canRemove"
          type="button"
          size="sm"
          variant="ghost"
          class="min-h-9 text-muted-foreground hover:text-destructive"
          :aria-label="`${$t('quiz.removeQuestion')} #${index + 1}`"
          @click="emit('remove')"
        >
          <Trash2 data-icon="inline-start" />
          <span>{{ $t('quiz.removeQuestion') }}</span>
        </Button>
      </div>
    </CardHeader>

    <CardContent class="px-4 sm:px-5">
      <FieldGroup class="gap-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field class="sm:col-span-2">
            <FieldLabel :for="`quiz-q-${rowKey}`">
              {{ $t('quiz.questionLabel') }}
            </FieldLabel>
            <Input
              :id="`quiz-q-${rowKey}`"
              :model-value="draft.question"
              class="min-h-10"
              @update:model-value="
                (val) => patchDraft({ question: String(val) })
              "
            />
          </Field>
          <Field>
            <FieldLabel :for="`quiz-type-${rowKey}`">
              {{ $t('quiz.questionType') }}
            </FieldLabel>
            <Select
              :model-value="draft.questionType ?? 'single'"
              @update:model-value="handleTypeChange"
            >
              <SelectTrigger :id="`quiz-type-${rowKey}`" class="min-h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="single">
                    {{ $t('quiz.typeSingle') }}
                  </SelectItem>
                  <SelectItem value="multi">
                    {{ $t('quiz.typeMulti') }}
                  </SelectItem>
                  <SelectItem value="survey">
                    {{ $t('quiz.typeSurvey') }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <FieldSet class="gap-2">
          <FieldLegend variant="label" class="mb-1 text-sm">
            {{
              isSurvey
                ? $t('quiz.hintSurvey')
                : isMulti
                  ? $t('quiz.hintMulti')
                  : $t('quiz.correctAnswer')
            }}
          </FieldLegend>

          <component
            :is="isMulti ? 'div' : RadioGroup"
            v-bind="
              isMulti
                ? {}
                : {
                    modelValue: draft.correctIndex,
                    'onUpdate:modelValue': handleSingleCorrectChange,
                  }
            "
            class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            <div
              v-for="optIdx in draft.options.length"
              :key="optIdx"
              class="flex items-center gap-2"
            >
              <Checkbox
                v-if="isMulti"
                :id="optionControlId(optIdx)"
                :model-value="(draft.correctIndices ?? []).includes(optIdx - 1)"
                :aria-label="$t('quiz.selectCorrectOptionAria', { n: optIdx })"
                @update:model-value="toggleMultiCorrect(optIdx - 1)"
              />
              <RadioGroupItem
                v-else-if="!isSurvey"
                :id="optionControlId(optIdx)"
                :value="String(optIdx - 1)"
                :aria-label="$t('quiz.selectCorrectOptionAria', { n: optIdx })"
              />
              <label
                :for="optionLabelFor(optIdx)"
                class="w-4 shrink-0 cursor-pointer text-xs font-medium text-muted-foreground select-none"
              >
                {{ optionLetter(optIdx - 1) }}
              </label>
              <Input
                :id="optionInputId(optIdx)"
                :model-value="draft.options[optIdx - 1]"
                class="min-h-10 flex-1"
                :aria-label="$t('quiz.optionPlaceholder', { n: optIdx })"
                :placeholder="$t('quiz.optionPlaceholder', { n: optIdx })"
                @update:model-value="(val) => updateOption(optIdx - 1, val)"
              />
            </div>
          </component>

          <Button
            v-if="draft.options.length < 5"
            type="button"
            variant="ghost"
            size="sm"
            class="mt-1 h-8 self-start px-2 text-xs text-muted-foreground"
            @click="addFifthOption"
          >
            <Plus data-icon="inline-start" />
            <span>{{ $t('quiz.addOption') }}</span>
          </Button>
        </FieldSet>

        <Field v-if="isImageMedia">
          <FieldLabel>{{ $t('quiz.questionAttachmentAlt') }}</FieldLabel>
          <img
            :src="draft.mediaContent"
            :alt="$t('quiz.questionAttachmentAlt')"
            class="max-h-40 w-auto rounded-md border border-border object-contain"
          />
        </Field>
        <Field v-else>
          <FieldLabel :for="`quiz-code-${rowKey}`">
            {{ $t('quiz.codeSnippetLabel') }}
          </FieldLabel>
          <Textarea
            :id="`quiz-code-${rowKey}`"
            :model-value="draft.mediaContent"
            rows="2"
            class="font-mono text-xs"
            @update:model-value="
              (val) =>
                patchDraft({
                  mediaContent: String(val),
                  mediaType: String(val).trim() ? 'code' : 'none',
                })
            "
          />
        </Field>

        <Field>
          <FieldLabel :for="`quiz-exp-${rowKey}`">
            {{ $t('quiz.explanationLabel') }}
          </FieldLabel>
          <Input
            :id="`quiz-exp-${rowKey}`"
            :model-value="draft.explanation"
            class="min-h-10"
            @update:model-value="
              (val) => patchDraft({ explanation: String(val) })
            "
          />
        </Field>
      </FieldGroup>
    </CardContent>
  </Card>
</template>
