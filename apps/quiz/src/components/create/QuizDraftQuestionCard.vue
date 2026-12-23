<script lang="ts" setup>
import type { DraftQuestion, DraftQuestionType } from '../../draft-question';

import { computed, shallowRef, watch } from 'vue';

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

// Keep edits scoped to this card so typing never invalidates sibling cards or parent lists.
const localDraft = shallowRef<DraftQuestion>(props.draft);
watch(
  () => props.draft,
  (next) => {
    if (next !== localDraft.value) localDraft.value = next;
  },
);

const isMulti = computed(() => localDraft.value.questionType === 'multi');
const isSurvey = computed(() => localDraft.value.questionType === 'survey');
const isImageMedia = computed(
  () =>
    localDraft.value.mediaType === 'image_data' ||
    /^data:image\//i.test(localDraft.value.mediaContent),
);

function patchDraft(partial: Partial<DraftQuestion>) {
  const next: DraftQuestion = { ...localDraft.value, ...partial };
  localDraft.value = next;
  emit('update:draft', next);
}

function handleTypeChange(questionType: DraftQuestionType) {
  if ((localDraft.value.questionType ?? 'single') === questionType) return;
  patchDraft({ questionType });
}

function handleSingleCorrectChange(val: unknown) {
  if (typeof val === 'string') {
    patchDraft({ correctIndex: val });
  }
}

function toggleMultiCorrect(optZeroIdx: number) {
  const current = localDraft.value.correctIndices ?? [];
  const next = current.includes(optZeroIdx)
    ? current.filter((i) => i !== optZeroIdx)
    : [...current, optZeroIdx].toSorted((a, b) => a - b);
  patchDraft({ correctIndices: next });
}

function updateOption(optZeroIdx: number, value: number | string) {
  const next = [...localDraft.value.options];
  next[optZeroIdx] = String(value);
  patchDraft({ options: next });
}

function addFifthOption() {
  if (localDraft.value.options.length < 5) {
    patchDraft({ options: [...localDraft.value.options, ''] });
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
  <Card
    class="gap-4 py-4 shadow-none sm:py-5 [content-visibility:auto] [contain-intrinsic-size:auto_360px]"
  >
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
              :model-value="localDraft.question"
              class="min-h-10"
              @update:model-value="
                (val) => patchDraft({ question: String(val) })
              "
            />
          </Field>
          <Field>
            <FieldLabel>
              {{ $t('quiz.questionType') }}
            </FieldLabel>
            <div
              role="group"
              :aria-label="$t('quiz.questionType')"
              class="grid min-h-10 grid-cols-3 gap-0.5 rounded-md border border-border bg-muted/40 p-0.5"
            >
              <Button
                v-for="opt in [
                  { label: $t('quiz.typeSingle'), value: 'single' as const },
                  { label: $t('quiz.typeMulti'), value: 'multi' as const },
                  { label: $t('quiz.typeSurvey'), value: 'survey' as const },
                ]"
                :key="opt.value"
                type="button"
                size="sm"
                :variant="
                  (localDraft.questionType ?? 'single') === opt.value
                    ? 'secondary'
                    : 'ghost'
                "
                class="h-full min-h-8 px-1.5 text-xs font-medium"
                :aria-pressed="
                  (localDraft.questionType ?? 'single') === opt.value
                "
                @click="handleTypeChange(opt.value)"
              >
                <span class="truncate">{{ opt.label }}</span>
              </Button>
            </div>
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
                    modelValue: localDraft.correctIndex,
                    'onUpdate:modelValue': handleSingleCorrectChange,
                  }
            "
            class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            <div
              v-for="optIdx in localDraft.options.length"
              :key="optIdx"
              class="flex items-center gap-2"
            >
              <Checkbox
                v-if="isMulti"
                :id="optionControlId(optIdx)"
                :model-value="
                  (localDraft.correctIndices ?? []).includes(optIdx - 1)
                "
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
                :model-value="localDraft.options[optIdx - 1]"
                class="min-h-10 flex-1"
                :aria-label="$t('quiz.optionPlaceholder', { n: optIdx })"
                :placeholder="$t('quiz.optionPlaceholder', { n: optIdx })"
                @update:model-value="(val) => updateOption(optIdx - 1, val)"
              />
            </div>
          </component>

          <Button
            v-if="localDraft.options.length < 5"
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
            :src="localDraft.mediaContent"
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
            :model-value="localDraft.mediaContent"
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
            :model-value="localDraft.explanation"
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
