import type { QuizResponseInput } from '@operon/quiz-core';

import type { PlayQuestionItem } from '../utils/session';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';

import { confirm } from '@operon/common-ui';
import { isAnswerCorrect } from '@operon/quiz-core';

import { toast } from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { BOOKMARKED_DECK_ID, DUE_DECK_ID } from '../quiz-repo';
import { useQuizStore } from '../stores/quiz';
import {
  buildPlaySession,
  buildPlaySessionStorageKey,
  clearPlaySession,
  loadPlaySession,
  parsePlaySessionOptions,
  savePlaySession,
  toOriginalIndices,
} from '../utils/session';
import {
  isSoundEnabled,
  playComplete,
  playCorrect,
  playNext,
  playSelect,
  playWrong,
  toggleSound,
} from '../utils/sound';
import { useQuizTimer } from './useQuizTimer';

export interface UsePlaySessionOptions {
  onAnswerChecked?: (payload: {
    isCorrect: boolean;
    item: PlayQuestionItem;
  }) => void;
  onOptionSelected?: (payload: {
    isMultiSelect: boolean;
    item: PlayQuestionItem;
  }) => void;
  onStopSpeech: () => void;
}

function mapDisplayToOriginal(
  selectedDisplayIndices: readonly number[],
  optionOrder: readonly number[],
): number[] {
  const mapped: number[] = [];
  for (const displayIdx of selectedDisplayIndices) {
    const originalIdx = optionOrder[displayIdx];
    if (originalIdx !== undefined) mapped.push(originalIdx);
  }
  return mapped;
}

function scrollPageToTop() {
  if (typeof document === 'undefined') return;
  void nextTick(() => {
    const scroller = document.querySelector<HTMLElement>(
      '[data-layout-region="page-content"]',
    );
    if (!scroller) return;
    scroller.scrollTo({
      behavior: 'auto',
      top: 0,
    });
  });
}

export function usePlaySession({
  onAnswerChecked,
  onOptionSelected,
  onStopSpeech,
}: UsePlaySessionOptions) {
  const route = useRoute();
  const router = useRouter();
  const store = useQuizStore();

  const quizId = computed(() => String(route.params.id ?? ''));
  const isDueDeck = computed(() => quizId.value === DUE_DECK_ID);
  const isBookmarkedDeck = computed(() => quizId.value === BOOKMARKED_DECK_ID);
  const isCrossDeck = computed(() => isDueDeck.value || isBookmarkedDeck.value);
  const mode = computed<'bookmarked' | 'due' | 'review_mistakes' | 'solo'>(
    () => {
      if (isDueDeck.value) return 'due';
      if (isBookmarkedDeck.value) return 'bookmarked';
      return route.query.mode === 'review_mistakes'
        ? 'review_mistakes'
        : 'solo';
    },
  );
  const topicFilter = computed(() =>
    typeof route.query.topic === 'string' ? route.query.topic.trim() : '',
  );
  const sessionOptions = computed(() => parsePlaySessionOptions(route.query));
  const sessionStorageKey = computed(() =>
    buildPlaySessionStorageKey(
      quizId.value,
      mode.value === 'review_mistakes' ? 'review_mistakes' : 'solo',
      sessionOptions.value,
    ),
  );
  const loadKey = computed(
    () =>
      `${quizId.value}|${mode.value}|${sessionStorageKey.value}|${topicFilter.value}|${sessionOptions.value.kind ?? ''}`,
  );
  const isExamMode = computed(() => Boolean(sessionOptions.value.examMode));

  const timer = useQuizTimer(sessionStorageKey);

  const sessionItems = shallowRef<PlayQuestionItem[]>([]);
  const totalAvailable = ref(0);
  const currentIndex = ref(0);
  const selectedMap = ref<Record<string, number[]>>({});
  const checkedMap = ref<Record<string, boolean>>({});
  const checkedCorrectMap = ref<Record<string, boolean>>({});
  const flaggedMap = ref<Record<string, boolean>>({});
  const questionStartedAt = ref(Date.now());
  const responseMsMap = ref<Record<string, number>>({});
  const submitting = ref(false);
  const loading = ref(true);
  const quizNotFound = ref(false);
  const soundEnabled = ref(isSoundEnabled());
  const loadError = ref<null | string>(null);
  const submitError = ref<null | string>(null);

  let isUnmounted = false;
  let didSubmit = false;
  let loadSeq = 0;
  let persistTimer: null | ReturnType<typeof setTimeout> = null;
  let hasPendingPersist = false;

  const currentItem = computed(() => sessionItems.value[currentIndex.value]);
  const currentQuestion = computed(() => currentItem.value?.question);
  const isMultiSelect = computed(
    () =>
      currentQuestion.value?.questionType === 'multi' ||
      currentQuestion.value?.questionType === 'survey',
  );
  const selectionHint = computed(() => {
    const type = currentQuestion.value?.questionType;
    if (type === 'multi') return $t('quiz.hintMulti');
    if (type === 'survey') return $t('quiz.hintSurvey');
    return $t('quiz.hintSingle');
  });
  const displayOptions = computed(() => {
    const item = currentItem.value;
    if (!item) return [];
    return item.optionOrder.map(
      (origIdx) => item.question.options[origIdx] ?? '',
    );
  });
  const isChecked = computed(() =>
    currentQuestion.value
      ? Boolean(checkedMap.value[currentQuestion.value.id])
      : false,
  );
  const currentSelected = computed(() =>
    currentQuestion.value
      ? (selectedMap.value[currentQuestion.value.id] ?? [])
      : [],
  );
  const isCurrentCorrect = computed(() => {
    const q = currentQuestion.value;
    if (!q) return false;
    const cached = checkedCorrectMap.value[q.id];
    if (cached !== undefined) return cached;
    const item = currentItem.value;
    if (!item) return false;
    return isAnswerCorrect(
      item.question,
      mapDisplayToOriginal(currentSelected.value, item.optionOrder),
    );
  });
  const progressPct = computed(() => {
    if (sessionItems.value.length === 0) return 0;
    return Math.round(
      ((currentIndex.value + 1) / sessionItems.value.length) * 100,
    );
  });
  const checkedCount = computed(() => {
    let count = 0;
    for (const item of sessionItems.value) {
      if (checkedMap.value[item.question.id]) count += 1;
    }
    return count;
  });
  const allChecked = computed(
    () =>
      sessionItems.value.length > 0 &&
      checkedCount.value === sessionItems.value.length,
  );
  const hasUnsavedCrossDeckProgress = computed(() => {
    if (!isCrossDeck.value || didSubmit) return false;
    return sessionItems.value.some((item) => {
      const qid = item.question.id;
      return (
        Boolean(checkedMap.value[qid]) ||
        (selectedMap.value[qid]?.length ?? 0) > 0
      );
    });
  });
  const liveScore = computed(() => {
    let correct = 0;
    let wrong = 0;
    for (const item of sessionItems.value) {
      const qid = item.question.id;
      if (!checkedMap.value[qid]) continue;
      const ok =
        checkedCorrectMap.value[qid] ??
        isAnswerCorrect(
          item.question,
          mapDisplayToOriginal(selectedMap.value[qid] ?? [], item.optionOrder),
        );
      if (ok) {
        correct += 1;
      } else {
        wrong += 1;
      }
    }
    return { correct, wrong };
  });

  function writeSessionNow() {
    if (persistTimer !== null) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    hasPendingPersist = false;
    if (
      sessionItems.value.length === 0 ||
      isCrossDeck.value ||
      topicFilter.value
    ) {
      return;
    }
    savePlaySession(sessionStorageKey.value, {
      checkedMap: checkedMap.value,
      currentIndex: currentIndex.value,
      elapsedMs: timer.getElapsedMs(),
      flaggedMap: flaggedMap.value,
      items: sessionItems.value,
      responseMsMap: responseMsMap.value,
      selectedMap: selectedMap.value,
      totalAvailable: totalAvailable.value,
    });
  }

  function persistSession(immediate = false) {
    if (
      sessionItems.value.length === 0 ||
      isCrossDeck.value ||
      topicFilter.value
    ) {
      return;
    }
    if (immediate) {
      writeSessionNow();
      return;
    }
    hasPendingPersist = true;
    if (persistTimer !== null) clearTimeout(persistTimer);
    persistTimer = setTimeout(writeSessionNow, 350);
  }

  function handlePageHide() {
    if (hasPendingPersist) writeSessionNow();
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) {
      handlePageHide();
    }
  }

  function onToggleSound() {
    soundEnabled.value = toggleSound();
  }

  function toggleFlagCurrent() {
    const q = currentQuestion.value;
    if (!q) return;
    flaggedMap.value[q.id] = !flaggedMap.value[q.id];
    persistSession();
  }

  function goPrevious() {
    if (currentIndex.value <= 0) return;
    onStopSpeech();
    currentIndex.value -= 1;
    questionStartedAt.value = Date.now();
    persistSession();
    scrollPageToTop();
  }

  function jumpToQuestion(idx: number) {
    if (idx < 0 || idx >= sessionItems.value.length) return;
    onStopSpeech();
    currentIndex.value = idx;
    questionStartedAt.value = Date.now();
    persistSession();
    scrollPageToTop();
  }

  function selectOption(optIdx: number) {
    const item = currentItem.value;
    const q = currentQuestion.value;
    if (!item || !q || isChecked.value) return;
    const isMultiSelect =
      q.questionType === 'multi' || q.questionType === 'survey';
    if (isMultiSelect) {
      const existing = selectedMap.value[q.id] ?? [];
      selectedMap.value[q.id] = existing.includes(optIdx)
        ? existing.filter((x) => x !== optIdx)
        : [...existing, optIdx];
      playSelect();
      persistSession();
      onOptionSelected?.({ isMultiSelect: true, item });
      return;
    }
    selectedMap.value[q.id] = [optIdx];
    playSelect();
    persistSession();
    onOptionSelected?.({ isMultiSelect: false, item });
  }

  function checkCurrent() {
    const item = currentItem.value;
    const q = currentQuestion.value;
    if (!item || !q || isChecked.value || currentSelected.value.length === 0) {
      return;
    }
    responseMsMap.value[q.id] = Math.max(
      100,
      Date.now() - questionStartedAt.value,
    );
    checkedMap.value[q.id] = true;
    const correct = isAnswerCorrect(
      item.question,
      mapDisplayToOriginal(currentSelected.value, item.optionOrder),
    );
    checkedCorrectMap.value[q.id] = correct;
    if (correct) {
      playCorrect();
    } else {
      playWrong();
    }
    persistSession();
    onAnswerChecked?.({ isCorrect: correct, item });
  }

  async function reportCurrentQuestion() {
    const q = currentQuestion.value;
    if (!q) return;
    const report = [
      `Quiz ID: ${quizId.value}`,
      `Quiz: ${store.activeQuiz?.title ?? ''}`,
      `Question #${currentIndex.value + 1}: ${q.question}`,
      `Options: ${q.options.join(' | ')}`,
    ].join('\n');
    try {
      await navigator.clipboard?.writeText(report);
      toast.success($t('quiz.reportCopiedMsg'));
    } catch {
      toast.info(report);
    }
  }

  const isCurrentBookmarked = computed(() =>
    currentQuestion.value
      ? store.bookmarkedIds.has(currentQuestion.value.id)
      : false,
  );

  async function toggleBookmarkCurrent() {
    const q = currentQuestion.value;
    if (!q) return;
    try {
      const added = await store.toggleBookmark(q.id);
      toast.success(
        added ? $t('quiz.bookmarkAdded') : $t('quiz.bookmarkRemoved'),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  }

  async function submitSessionNow() {
    if (submitting.value || isUnmounted || sessionItems.value.length === 0) {
      return;
    }
    const targetQuizId = quizId.value;
    const targetMode = mode.value;
    const targetStorageKey = sessionStorageKey.value;
    const durationMs = timer.getElapsedMs();
    const answers: QuizResponseInput[] = sessionItems.value.map((item) => ({
      questionId: item.question.id,
      responseMs: responseMsMap.value[item.question.id] ?? 0,
      selectedIndices: toOriginalIndices(
        selectedMap.value[item.question.id] ?? [],
        item.optionOrder,
      ),
    }));

    submitting.value = true;
    submitError.value = null;
    try {
      if (targetMode === 'due' || targetMode === 'bookmarked') {
        const summary = await store.submitCrossDeckAttempt(
          targetMode,
          durationMs,
          answers,
        );
        if (persistTimer !== null) {
          clearTimeout(persistTimer);
          persistTimer = null;
        }
        hasPendingPersist = false;
        clearPlaySession(targetStorageKey);
        timer.clearPersistedCountdown(targetStorageKey);
        if (isUnmounted || quizId.value !== targetQuizId) return;
        timer.stopTimer();
        onStopSpeech();
        playComplete();
        didSubmit = true;
        toast.success(
          $t('quiz.crossDeckCompleteMsg', {
            accuracy: summary.accuracyPct,
            correct: summary.correctCount,
            total: summary.totalQuestions,
          }),
        );
        void router.push({ name: 'QuizIndex' });
        return;
      }
      await store.submitAttempt(targetQuizId, targetMode, durationMs, answers);
    } catch (error) {
      if (!isUnmounted && quizId.value === targetQuizId) {
        const message = error instanceof Error ? error.message : String(error);
        submitError.value = message;
        toast.error(message);
      }
      return;
    } finally {
      if (!isUnmounted) {
        submitting.value = false;
      }
    }

    if (persistTimer !== null) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    hasPendingPersist = false;
    clearPlaySession(targetStorageKey);
    timer.clearPersistedCountdown(targetStorageKey);
    if (isUnmounted || quizId.value !== targetQuizId) return;

    timer.stopTimer();
    onStopSpeech();
    playComplete();
    didSubmit = true;
    const resultsQuery: Record<string, string> = {};
    if (typeof route.query.count === 'string') {
      resultsQuery.count = route.query.count;
    }
    if (typeof route.query.shuffle === 'string') {
      resultsQuery.shuffle = route.query.shuffle;
    }
    void router.push({
      name: 'QuizResults',
      params: { id: targetQuizId },
      query: Object.keys(resultsQuery).length > 0 ? resultsQuery : undefined,
    });
  }

  async function advanceOrFinish() {
    onStopSpeech();
    if (currentIndex.value + 1 < sessionItems.value.length) {
      playNext();
      currentIndex.value += 1;
      questionStartedAt.value = Date.now();
      persistSession();
      scrollPageToTop();
      return;
    }

    if (isExamMode.value) {
      const unanswered = sessionItems.value.filter(
        (item) => (selectedMap.value[item.question.id]?.length ?? 0) === 0,
      ).length;
      if (unanswered > 0) {
        let confirmed = false;
        await confirm({
          beforeClose: ({ isConfirm }) => {
            confirmed = Boolean(isConfirm);
            return true;
          },
          cancelText: $t('common.cancel'),
          confirmText: $t('quiz.submitExam'),
          content: $t('quiz.unansweredConfirmDesc', { count: unanswered }),
          icon: 'warning',
          title: $t('quiz.unansweredConfirmTitle'),
        }).catch(() => {});
        if (!confirmed || isUnmounted) return;
      }
    }
    await submitSessionNow();
  }

  async function loadSession() {
    const seq = ++loadSeq;
    const targetQuizId = quizId.value;
    const targetMode = mode.value;
    const targetOptions = sessionOptions.value;
    const targetTopic = topicFilter.value;
    const targetStorageKey = sessionStorageKey.value;

    timer.stopTimer();
    onStopSpeech();
    loading.value = true;
    loadError.value = null;
    submitError.value = null;
    didSubmit = false;
    quizNotFound.value = false;
    sessionItems.value = [];
    totalAvailable.value = 0;
    currentIndex.value = 0;
    selectedMap.value = {};
    checkedMap.value = {};
    checkedCorrectMap.value = {};
    flaggedMap.value = {};
    responseMsMap.value = {};

    try {
      let rawQuestions;
      if (targetMode === 'due') {
        void store.fetchBookmarkedIds();
        rawQuestions = await store.loadDueQuestions();
        if (isUnmounted || seq !== loadSeq) return;
      } else if (targetMode === 'bookmarked') {
        rawQuestions = await store.loadBookmarkedQuestions();
        if (isUnmounted || seq !== loadSeq) return;
      } else {
        void store.fetchBookmarkedIds();
        const detail = await store.openQuiz(targetQuizId);
        if (isUnmounted || seq !== loadSeq) return;
        if (!detail) {
          quizNotFound.value = true;
          return;
        }
        rawQuestions =
          targetMode === 'review_mistakes' ||
          targetOptions.source === 'mistakes'
            ? await store.loadMistakes(targetQuizId)
            : detail.questions;
        if (isUnmounted || seq !== loadSeq) return;
      }

      if (targetTopic) {
        rawQuestions = rawQuestions.filter((q) => q.topic === targetTopic);
      }

      if (targetOptions.kind === 'code') {
        rawQuestions = rawQuestions.filter((q) => q.mediaType === 'code');
      } else if (targetOptions.kind === 'multi') {
        rawQuestions = rawQuestions.filter((q) => q.questionType === 'multi');
      }

      if (
        !isCrossDeck.value &&
        targetMode !== 'review_mistakes' &&
        targetOptions.source === 'unseen'
      ) {
        const answeredIds = await store.getAnsweredQuestionIds(targetQuizId);
        if (isUnmounted || seq !== loadSeq) return;
        const unseen = rawQuestions.filter((q) => !answeredIds.has(q.id));
        const seen = rawQuestions.filter((q) => answeredIds.has(q.id));
        rawQuestions = [...unseen, ...seen];
      }

      const restored =
        targetTopic || targetOptions.kind || isCrossDeck.value
          ? null
          : loadPlaySession(targetStorageKey, rawQuestions);
      if (restored) {
        sessionItems.value = restored.items;
        totalAvailable.value = restored.totalAvailable;
        currentIndex.value = restored.currentIndex;
        selectedMap.value = restored.selectedMap;
        checkedMap.value = restored.checkedMap;
        const restoredCorrect: Record<string, boolean> = {};
        for (const item of restored.items) {
          const qid = item.question.id;
          if (restored.checkedMap[qid]) {
            restoredCorrect[qid] = isAnswerCorrect(
              item.question,
              mapDisplayToOriginal(
                restored.selectedMap[qid] ?? [],
                item.optionOrder,
              ),
            );
          }
        }
        checkedCorrectMap.value = restoredCorrect;
        flaggedMap.value = restored.flaggedMap;
        responseMsMap.value = restored.responseMsMap;
        timer.initialize(restored.elapsedMs, targetOptions.limitMinutes);
        questionStartedAt.value = Date.now();
        if (!isUnmounted && seq === loadSeq) {
          timer.startTimer();
        }
        return;
      }

      totalAvailable.value = rawQuestions.length;
      sessionItems.value =
        targetMode === 'review_mistakes' || isCrossDeck.value
          ? buildPlaySession(rawQuestions, {
              shuffleOptions: true,
              shuffleQuestions: false,
            })
          : buildPlaySession(rawQuestions, targetOptions);
      timer.initialize(0, targetOptions.limitMinutes);
      questionStartedAt.value = Date.now();
      if (!isUnmounted && seq === loadSeq) {
        timer.startTimer();
        persistSession(true);
      }
    } catch (error) {
      if (!isUnmounted && seq === loadSeq) {
        loadError.value =
          error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (!isUnmounted && seq === loadSeq) {
        loading.value = false;
      }
    }
  }

  onMounted(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', handlePageHide);
      window.addEventListener('pagehide', handlePageHide);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    void loadSession();
  });

  watch(loadKey, () => {
    if (!isUnmounted) {
      void loadSession();
    }
  });

  onBeforeRouteLeave(async () => {
    if (!hasUnsavedCrossDeckProgress.value) return true;
    let confirmed = false;
    await confirm({
      beforeClose: ({ isConfirm }) => {
        confirmed = Boolean(isConfirm);
        return true;
      },
      cancelText: $t('common.cancel'),
      confirmText: $t('quiz.leaveUnsavedConfirmBtn'),
      content: $t('quiz.leaveUnsavedConfirmDesc'),
      icon: 'warning',
      title: $t('quiz.leaveUnsavedConfirmTitle'),
    }).catch(() => {});
    return confirmed;
  });

  onBeforeUnmount(() => {
    isUnmounted = true;
    if (hasPendingPersist) writeSessionNow();
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('pagehide', handlePageHide);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    timer.stopTimer();
    onStopSpeech();
  });

  return {
    advanceOrFinish,
    allChecked,
    checkCurrent,
    checkedCorrectMap,
    checkedMap,
    currentIndex,
    currentItem,
    currentQuestion,
    currentSelected,
    displayOptions,
    flaggedMap,
    goPrevious,
    isChecked,
    isCrossDeck,
    isCurrentBookmarked,
    isCurrentCorrect,
    isExamMode,
    isMultiSelect,
    jumpToQuestion,
    liveScore,
    loadError,
    loading,
    mode,
    onToggleSound,
    progressPct,
    quizId,
    quizNotFound,
    reportCurrentQuestion,
    selectedMap,
    selectOption,
    selectionHint,
    sessionItems,
    sessionOptions,
    soundEnabled,
    store,
    submitError,
    submitSessionNow,
    submitting,
    timer,
    toggleBookmarkCurrent,
    toggleFlagCurrent,
    totalAvailable,
  };
}
