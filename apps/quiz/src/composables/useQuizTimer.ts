import type { MaybeRefOrGetter } from 'vue';

import { computed, onBeforeUnmount, onMounted, ref, toValue } from 'vue';

import { toast } from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { formatElapsedTimer } from '../utils/session';
import {
  readStorageJson,
  removeStorageKey,
  writeStorageJson,
} from '../utils/storage';

export { COUNTDOWN_PRESETS } from '../utils/constants';

const MAX_TIMER_MINUTES = 600;

interface PersistedTimerState extends Record<string, unknown> {
  countdownBaseElapsedMs?: number;
  countdownMinutes: number;
}

function isPersistedTimerState(
  value: Record<string, unknown>,
): value is PersistedTimerState {
  const mins = value.countdownMinutes;
  const base = value.countdownBaseElapsedMs;
  const validBase =
    base === undefined ||
    (typeof base === 'number' && Number.isFinite(base) && base >= 0);
  return (
    typeof mins === 'number' &&
    Number.isInteger(mins) &&
    mins >= 0 &&
    mins <= MAX_TIMER_MINUTES &&
    validBase
  );
}

function timerStorageKey(sessionStorageKey: string): string {
  return `${sessionStorageKey}:timer`;
}

export function useQuizTimer(sessionStorageKey: MaybeRefOrGetter<string>) {
  const runStartedAt = ref(Date.now());
  const nowTick = ref(Date.now());
  const accumulatedMs = ref(0);
  const segmentStartedAt = ref<null | number>(null);
  const countdownBaseElapsedMs = ref(0);
  const countdownMinutes = ref(0);

  let wantsRunning = false;
  let timeUpNotified = false;
  let timerInterval: null | ReturnType<typeof setInterval> = null;

  function computeElapsedMs(now = Date.now()): number {
    const activeSegment =
      segmentStartedAt.value === null
        ? 0
        : Math.max(0, now - segmentStartedAt.value);
    return accumulatedMs.value + activeSegment;
  }

  function flushSegment(now = Date.now()) {
    if (segmentStartedAt.value !== null) {
      accumulatedMs.value += Math.max(0, now - segmentStartedAt.value);
      segmentStartedAt.value = null;
    }
    nowTick.value = now;
  }

  const elapsedMs = computed(() => {
    const activeSegment =
      segmentStartedAt.value === null
        ? 0
        : Math.max(0, nowTick.value - segmentStartedAt.value);
    return accumulatedMs.value + activeSegment;
  });

  const countdownElapsedMs = computed(() =>
    Math.max(0, elapsedMs.value - countdownBaseElapsedMs.value),
  );

  const remainingMs = computed(() =>
    countdownMinutes.value > 0
      ? Math.max(0, countdownMinutes.value * 60_000 - countdownElapsedMs.value)
      : 0,
  );

  const isTimeLow = computed(
    () =>
      countdownMinutes.value > 0 &&
      remainingMs.value > 0 &&
      remainingMs.value <= 60_000,
  );

  const isTimeUp = computed(
    () => countdownMinutes.value > 0 && remainingMs.value === 0,
  );

  const timerDisplay = computed(() =>
    countdownMinutes.value > 0
      ? formatElapsedTimer(remainingMs.value)
      : formatElapsedTimer(elapsedMs.value),
  );

  function loadPersistedCountdown(
    key = toValue(sessionStorageKey),
  ): null | PersistedTimerState {
    if (!key) return null;
    return readStorageJson(timerStorageKey(key), isPersistedTimerState);
  }

  function persistCountdown(key = toValue(sessionStorageKey)) {
    if (!key) return;
    writeStorageJson(timerStorageKey(key), {
      countdownBaseElapsedMs: countdownBaseElapsedMs.value,
      countdownMinutes: countdownMinutes.value,
    });
  }

  function clearPersistedCountdown(key = toValue(sessionStorageKey)) {
    if (!key) return;
    removeStorageKey(timerStorageKey(key));
  }

  function clearIntervalOnly() {
    if (timerInterval !== null) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startInterval() {
    clearIntervalOnly();
    const now = Date.now();
    segmentStartedAt.value = now;
    nowTick.value = now;
    timerInterval = setInterval(() => {
      const tick = Date.now();
      nowTick.value = tick;
      if (
        countdownMinutes.value > 0 &&
        !timeUpNotified &&
        computeElapsedMs(tick) - countdownBaseElapsedMs.value >=
          countdownMinutes.value * 60_000
      ) {
        timeUpNotified = true;
        toast.warning($t('quiz.timerUpTitle'), {
          description: $t('quiz.timerUpDesc'),
        });
      }
    }, 1000);
  }

  function startTimer() {
    wantsRunning = true;
    if (typeof document !== 'undefined' && document.hidden) {
      flushSegment();
      clearIntervalOnly();
      return;
    }
    startInterval();
  }

  function stopTimer() {
    wantsRunning = false;
    flushSegment();
    clearIntervalOnly();
  }

  function initialize(initialElapsedMs: number, limitMinutes?: number) {
    stopTimer();
    const clampedElapsed = Math.max(0, initialElapsedMs);
    const now = Date.now();
    accumulatedMs.value = clampedElapsed;
    runStartedAt.value = now - clampedElapsed;
    nowTick.value = now;
    countdownBaseElapsedMs.value = 0;
    const persisted = loadPersistedCountdown();
    if (persisted !== null) {
      countdownMinutes.value = persisted.countdownMinutes;
      countdownBaseElapsedMs.value =
        persisted.countdownMinutes > 0 &&
        typeof persisted.countdownBaseElapsedMs === 'number' &&
        Number.isFinite(persisted.countdownBaseElapsedMs) &&
        persisted.countdownBaseElapsedMs >= 0
          ? persisted.countdownBaseElapsedMs
          : 0;
    } else if (limitMinutes && limitMinutes > 0) {
      countdownMinutes.value = limitMinutes;
    } else {
      countdownMinutes.value = 0;
    }
    timeUpNotified = false;
  }

  function setTimerMode(minutes: number) {
    const now = Date.now();
    countdownMinutes.value = minutes;
    timeUpNotified = false;
    countdownBaseElapsedMs.value = minutes > 0 ? computeElapsedMs(now) : 0;
    nowTick.value = now;
    persistCountdown();
  }

  function handleVisibilityChange() {
    if (typeof document === 'undefined' || !wantsRunning) return;
    if (document.hidden) {
      flushSegment();
      clearIntervalOnly();
    } else if (timerInterval === null) {
      startInterval();
    }
  }

  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
  });

  onBeforeUnmount(() => {
    stopTimer();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  });

  return {
    clearPersistedCountdown,
    countdownMinutes,
    elapsedMs,
    getElapsedMs: () => computeElapsedMs(),
    initialize,
    isTimeLow,
    isTimeUp,
    remainingMs,
    runStartedAt,
    setTimerMode,
    startTimer,
    stopTimer,
    timerDisplay,
  };
}
