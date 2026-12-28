<script lang="ts" setup>
import type { useQuizTimer } from '../../composables/useQuizTimer';

import { ref } from 'vue';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
} from '@operon-core/shadcn-ui';

import { Check, Clock, Volume2, VolumeX } from '@lucide/vue';

import { $t } from '../../locales';
import { COUNTDOWN_PRESETS } from '../../utils/constants';

defineOptions({ name: 'QuizPlayHeader' });

defineProps<{
  isExamMode: boolean;
  loading: boolean;
  mode: 'bookmarked' | 'due' | 'review_mistakes' | 'solo';
  sessionCount: number;
  shuffle: boolean;
  soundEnabled: boolean;
  timer: ReturnType<typeof useQuizTimer>;
  totalAvailable: number;
}>();

const emit = defineEmits<{
  toggleSound: [];
}>();

const timerOpen = ref(false);
</script>

<template>
  <div class="flex shrink-0 flex-wrap items-center gap-1.5">
    <Popover v-if="!loading && sessionCount > 0" v-model:open="timerOpen">
      <PopoverTrigger as-child>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-9 shrink-0 gap-1.5 font-mono text-xs tabular-nums"
          :class="
            (timer.isTimeLow.value || timer.isTimeUp.value) &&
            'border-destructive/60 text-destructive'
          "
          data-testid="quiz-play-timer"
          :aria-label="$t('quiz.timerModeLabel')"
        >
          <Clock data-icon="inline-start" />
          <span>{{ timer.timerDisplay.value }}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" class="w-44 p-1.5">
        <div class="px-2 py-1 text-xs font-medium text-muted-foreground">
          {{ $t('quiz.timerModeLabel') }}
        </div>
        <Separator class="my-1" />
        <div class="flex flex-col gap-0.5">
          <Button
            v-for="mins in COUNTDOWN_PRESETS"
            :key="mins"
            type="button"
            variant="ghost"
            size="sm"
            class="h-8 w-full justify-between px-2 text-xs font-normal"
            :class="
              timer.countdownMinutes.value === mins &&
              'bg-accent font-medium text-foreground'
            "
            :aria-pressed="timer.countdownMinutes.value === mins"
            @click="
              timer.setTimerMode(mins);
              timerOpen = false;
            "
          >
            <span>
              {{
                mins === 0
                  ? $t('quiz.timerStopwatch')
                  : $t('quiz.timerMinutes', { minutes: mins })
              }}
            </span>
            <Check
              v-if="timer.countdownMinutes.value === mins"
              class="text-primary"
            />
          </Button>
        </div>
      </PopoverContent>
    </Popover>

    <Button
      type="button"
      variant="ghost"
      size="icon"
      class="size-9 shrink-0 touch-manipulation"
      :aria-label="soundEnabled ? $t('quiz.soundOn') : $t('quiz.soundOff')"
      :aria-pressed="soundEnabled"
      :title="soundEnabled ? $t('quiz.soundOn') : $t('quiz.soundOff')"
      @click="emit('toggleSound')"
    >
      <Volume2 v-if="soundEnabled" />
      <VolumeX v-else class="text-muted-foreground" />
    </Button>

    <Badge
      v-if="
        !loading &&
        sessionCount > 0 &&
        mode !== 'review_mistakes' &&
        mode !== 'due' &&
        mode !== 'bookmarked' &&
        shuffle
      "
      variant="secondary"
      class="hidden shrink-0 sm:inline-flex"
    >
      {{
        $t('quiz.randomModeBadge', {
          count: sessionCount,
          total: totalAvailable,
        })
      }}
    </Badge>

    <Badge variant="outline" class="hidden shrink-0 md:inline-flex">
      {{
        mode === 'due'
          ? $t('quiz.dueTodayLabel')
          : mode === 'bookmarked'
            ? $t('quiz.bookmarkedLabel')
            : mode === 'review_mistakes'
              ? $t('quiz.reviewMistakes')
              : isExamMode
                ? $t('quiz.examBadge')
                : $t('quiz.playSolo')
      }}
    </Badge>
  </div>
</template>
