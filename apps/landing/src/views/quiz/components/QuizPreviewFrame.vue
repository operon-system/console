<script setup lang="ts">
import { computed, ref } from 'vue';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { CheckCircle2, RotateCcw, Volume2, XCircle } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'QuizPreviewFrame' });

const selectedOption = ref<null | number>(null);
const spokeSample = ref(false);

const correctIndex = 1;

const options = computed(() => [
  { id: 0, label: 'A', text: '12' },
  { id: 1, label: 'B', text: '15' },
  { id: 2, label: 'C', text: '14' },
  { id: 3, label: 'D', text: '16' },
]);

const isCorrect = computed(() => selectedOption.value === correctIndex);

function selectOption(index: number) {
  selectedOption.value = index;
}

function resetPreview() {
  selectedOption.value = null;
  spokeSample.value = false;
}

function previewVoice() {
  spokeSample.value = true;
}
</script>

<template>
  <div
    data-testid="quiz-preview-frame"
    class="relative flex w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-lg backdrop-blur-md"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-3 py-2"
    >
      <div class="flex items-center gap-1" aria-hidden="true">
        <span class="size-2 rounded-full bg-red-500/70"></span>
        <span class="size-2 rounded-full bg-amber-500/70"></span>
        <span class="size-2 rounded-full bg-emerald-500/70"></span>
      </div>
      <span class="font-mono text-[10px] text-muted-foreground">
        quiz.tuquet.com
      </span>
      <Badge variant="outline" class="px-1.5 py-0 font-mono text-[9.5px]">
        offline
      </Badge>
    </div>

    <div class="flex flex-col gap-4 p-5">
      <div class="flex items-center justify-between gap-2">
        <Badge variant="secondary" class="text-[11px] font-normal">
          {{ $t('landing.quizPreviewPackBadge') }}
        </Badge>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          class="h-7 gap-1 px-2 text-xs"
          data-testid="quiz-preview-tts-btn"
          @click="previewVoice"
        >
          <Volume2 class="size-3.5" />
          <span>{{
            spokeSample
              ? $t('landing.quizPreviewTtsActive')
              : $t('landing.quizPreviewTtsBtn')
          }}</span>
        </Button>
      </div>

      <p class="text-sm leading-relaxed font-medium text-foreground">
        {{ $t('landing.quizPreviewQuestion') }}
      </p>

      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="opt in options"
          :key="opt.id"
          type="button"
          :data-testid="`quiz-preview-option-${opt.id}`"
          class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors"
          :class="
            selectedOption === null
              ? 'border-border/70 bg-background/70 hover:border-primary/45'
              : opt.id === correctIndex
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : selectedOption === opt.id
                  ? 'border-destructive/50 bg-destructive/10 text-destructive'
                  : 'border-border/50 bg-muted/20 text-muted-foreground'
          "
          @click="selectOption(opt.id)"
        >
          <span
            class="flex size-5 shrink-0 items-center justify-center rounded border border-border/70 font-mono text-[10px]"
          >
            {{ opt.label }}
          </span>
          <span>{{ opt.text }}</span>
        </button>
      </div>

      <div
        v-if="selectedOption !== null"
        data-testid="quiz-preview-feedback"
        class="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-muted/35 p-3 text-xs"
      >
        <div class="flex items-start gap-2">
          <CheckCircle2
            v-if="isCorrect"
            class="mt-0.5 size-4 shrink-0 text-emerald-500"
          />
          <XCircle v-else class="mt-0.5 size-4 shrink-0 text-destructive" />
          <span class="leading-relaxed text-muted-foreground">
            {{
              isCorrect
                ? $t('landing.quizPreviewCorrect')
                : $t('landing.quizPreviewWrong')
            }}
          </span>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          class="size-6 shrink-0"
          :aria-label="$t('landing.quizPreviewResetAria')"
          @click="resetPreview"
        >
          <RotateCcw class="size-3.5" />
        </Button>
      </div>
    </div>
  </div>
</template>
