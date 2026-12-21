<script lang="ts" setup>
import type { useQuizTimer } from '../../composables/useQuizTimer';

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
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
</script>

<template>
  <div class="flex shrink-0 flex-wrap items-center gap-1.5">
    <DropdownMenu v-if="!loading && sessionCount > 0">
      <DropdownMenuTrigger as-child>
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
          <Clock class="size-3.5" />
          <span>{{ timer.timerDisplay.value }}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-44">
        <DropdownMenuLabel class="text-xs">
          {{ $t('quiz.timerModeLabel') }}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          v-for="mins in COUNTDOWN_PRESETS"
          :key="mins"
          class="justify-between text-xs"
          @select="timer.setTimerMode(mins)"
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
            class="size-3.5"
          />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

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
