<script lang="ts" setup>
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
  Textarea,
} from '@operon-core/shadcn-ui';

import { $t } from '../../locales';
import QuizLogoPicker from './QuizLogoPicker.vue';

defineOptions({ name: 'QuizMetaFields' });

withDefaults(
  defineProps<{
    idPrefix: string;
    showDescription?: boolean;
    showLogoPicker?: boolean;
    titlePlaceholder?: string;
  }>(),
  {
    showDescription: false,
    showLogoPicker: false,
    titlePlaceholder: '',
  },
);

const title = defineModel<string>('title', { required: true });
const description = defineModel<string>('description', { default: '' });
const category = defineModel<string>('category', { required: true });
const difficulty = defineModel<string>('difficulty', { required: true });
const logo = defineModel<string>('logo', { default: '' });
</script>

<template>
  <FieldGroup class="gap-3.5">
    <div class="flex items-start gap-2.5">
      <QuizLogoPicker
        v-if="showLogoPicker"
        v-model="logo"
        :category="category"
        :id-prefix="idPrefix"
      />

      <Field class="min-w-0 flex-1">
        <FieldLabel :for="`${idPrefix}-title`">
          {{ $t('quiz.importQuizTitle') }}
        </FieldLabel>
        <Input
          :id="`${idPrefix}-title`"
          v-model="title"
          class="min-h-10"
          :placeholder="titlePlaceholder || undefined"
        />
      </Field>
    </div>

    <Field v-if="showDescription">
      <FieldLabel :for="`${idPrefix}-desc`">
        {{ $t('quiz.quizDescLabel') }}
      </FieldLabel>
      <Textarea :id="`${idPrefix}-desc`" v-model="description" rows="2" />
    </Field>

    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <Field>
        <FieldLabel :for="`${idPrefix}-category`">
          {{ $t('quiz.importQuizCategory') }}
        </FieldLabel>
        <Input
          :id="`${idPrefix}-category`"
          v-model="category"
          class="min-h-10"
        />
      </Field>

      <Field>
        <FieldLabel :for="`${idPrefix}-difficulty`">
          {{ $t('quiz.aiDifficulty') }}
        </FieldLabel>
        <Select v-model="difficulty">
          <SelectTrigger :id="`${idPrefix}-difficulty`" class="min-h-10">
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
  </FieldGroup>
</template>
