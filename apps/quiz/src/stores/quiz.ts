import type {
  CreateQuizRequest,
  ImportQuizRequest,
  QuizAttemptRecord,
  QuizAttemptResultRecord,
  QuizDetailRecord,
  QuizQuestionRecord,
  QuizSummaryRecord,
  SubmitQuizAttemptRequest,
} from '@operon/quiz-core';

import type { QuizRepository } from '../data/quiz-store-port';
import type { HubPackInput, UpdateQuizInput } from '../quiz-repo';

import { computed, onScopeDispose, ref } from 'vue';

import { defineStore } from 'pinia';

import { createDexieQuizRepository } from '../data/quiz-store-port';
import { recordStreakActivity } from '../utils/streak';

let activeRepo: QuizRepository = createDexieQuizRepository();

/** Replaces the repository used by useQuizStore (useful for tests or alternate storage adapters). */
export function setQuizRepository(repo: QuizRepository): void {
  activeRepo = repo;
}

/** Restores the default Dexie-backed repository. */
export function resetQuizRepository(): void {
  activeRepo = createDexieQuizRepository();
}

export const useQuizStore = defineStore('quiz:store', () => {
  const quizzes = ref<QuizSummaryRecord[]>([]);
  const activeQuiz = ref<null | QuizDetailRecord>(null);
  const attempts = ref<QuizAttemptRecord[]>([]);
  const mistakes = ref<QuizQuestionRecord[]>([]);
  const bookmarkedIds = ref<Set<string>>(new Set());
  const lastResult = ref<null | QuizAttemptResultRecord>(null);
  const listLoading = ref(false);
  const detailLoading = ref(false);
  const loading = computed(() => listLoading.value);
  const error = ref<null | string>(null);
  let lastSearch: string | undefined;

  const stats = computed(() => {
    const totalQuizzes = quizzes.value.length;
    let totalQuestions = 0;
    let dueReview = 0;
    for (const q of quizzes.value) {
      totalQuestions += q.questionCount;
      dueReview += q.mistakesCount;
    }
    return { dueReview, totalQuestions, totalQuizzes };
  });
  const dueTotal = computed(() => {
    let total = 0;
    for (const q of quizzes.value) {
      total += q.dueCount ?? 0;
    }
    return total;
  });
  const bookmarkedCount = computed(() => bookmarkedIds.value.size);

  async function fetchQuizzes(search?: string) {
    lastSearch = search;
    listLoading.value = true;
    error.value = null;
    try {
      quizzes.value = await activeRepo.listQuizzes(search);
    } catch (error_) {
      error.value = error_ instanceof Error ? error_.message : String(error_);
      throw error_;
    } finally {
      listLoading.value = false;
    }
  }

  async function openQuiz(id: string) {
    detailLoading.value = true;
    error.value = null;
    try {
      const detail = await activeRepo.getQuiz(id);
      activeQuiz.value = detail;
      return detail;
    } catch (error_) {
      error.value = error_ instanceof Error ? error_.message : String(error_);
      throw error_;
    } finally {
      detailLoading.value = false;
    }
  }

  async function createQuiz(payload: CreateQuizRequest) {
    const created = await activeRepo.createQuiz(payload);
    await fetchQuizzes(lastSearch);
    return created;
  }

  async function updateQuiz(id: string, payload: UpdateQuizInput) {
    const updated = await activeRepo.updateQuiz(id, payload);
    if (activeQuiz.value?.id === id) {
      activeQuiz.value = updated;
    }
    await Promise.allSettled([fetchQuizzes(lastSearch), fetchBookmarkedIds()]);
    return updated;
  }

  async function appendQuizQuestions(
    quizId: string,
    payload: { content: string; format: string },
  ) {
    const result = await activeRepo.appendQuizQuestions(quizId, payload);
    if (activeQuiz.value?.id === quizId) {
      activeQuiz.value = result.quiz;
    }
    await fetchQuizzes(lastSearch);
    return result;
  }

  async function importAllQuizData(raw: unknown) {
    const summary = await activeRepo.importAllQuizData(raw);
    await fetchQuizzes(lastSearch);
    return summary;
  }

  async function importQuiz(payload: ImportQuizRequest) {
    const created = await activeRepo.importQuiz(payload);
    await fetchQuizzes(lastSearch);
    return created;
  }

  async function installPack(pack: HubPackInput) {
    const result = await activeRepo.installPack(pack);
    await Promise.allSettled([fetchQuizzes(lastSearch), fetchBookmarkedIds()]);
    return result;
  }

  async function loadInstalledPacks() {
    return activeRepo.listInstalledPacks();
  }

  async function exportAllQuizData() {
    return activeRepo.exportAllQuizData();
  }

  async function getAnsweredQuestionIds(quizId: string) {
    return activeRepo.getAnsweredQuestionIds(quizId);
  }

  async function deleteQuiz(id: string) {
    await activeRepo.deleteQuiz(id);
    quizzes.value = quizzes.value.filter((q) => q.id !== id);
    if (activeQuiz.value?.id === id) {
      activeQuiz.value = null;
    }
    await fetchBookmarkedIds();
  }

  async function deleteQuizzes(ids: readonly string[]) {
    const results = await Promise.allSettled(
      ids.map((id) => activeRepo.deleteQuiz(id)),
    );
    const deletedIds = new Set<string>();
    for (const [idx, result] of results.entries()) {
      const id = ids[idx];
      if (result.status === 'fulfilled' && id) {
        deletedIds.add(id);
      }
    }
    if (deletedIds.size > 0) {
      quizzes.value = quizzes.value.filter((q) => !deletedIds.has(q.id));
      if (activeQuiz.value && deletedIds.has(activeQuiz.value.id)) {
        activeQuiz.value = null;
      }
      await fetchBookmarkedIds();
    }
    return { deletedIds, results };
  }

  async function submitAttempt(
    quizId: string,
    mode: 'review_mistakes' | 'solo',
    durationMs: number,
    answers: SubmitQuizAttemptRequest['answers'],
  ) {
    const result = await activeRepo.submitAttempt(quizId, {
      answers,
      durationMs,
      mode,
    });
    lastResult.value = result;
    recordStreakActivity(answers.length);
    await Promise.allSettled([
      fetchQuizzes(lastSearch),
      loadAttempts(quizId),
      loadMistakes(quizId),
    ]);
    return result;
  }

  async function loadAttempts(quizId: string) {
    attempts.value = await activeRepo.listAttempts(quizId);
    return attempts.value;
  }

  async function loadMistakes(quizId: string) {
    mistakes.value = await activeRepo.listMistakes(quizId);
    return mistakes.value;
  }

  async function loadAttemptResult(quizId: string, attemptId: string) {
    const found = await activeRepo.getAttemptResult(quizId, attemptId);
    if (found) {
      lastResult.value = found;
    }
    return found;
  }

  async function loadLatestResult(quizId: string) {
    const latest = await activeRepo.getLatestAttemptResult(quizId);
    if (latest) {
      lastResult.value = latest;
    }
    return latest;
  }

  async function fetchBookmarkedIds() {
    try {
      bookmarkedIds.value = await activeRepo.loadBookmarkedQuestionIds();
    } catch {
      // Keep previous state on transient storage errors.
    }
    return bookmarkedIds.value;
  }

  async function toggleBookmark(questionId: string) {
    const added = await activeRepo.toggleQuestionBookmark(questionId);
    const next = new Set(bookmarkedIds.value);
    if (added) next.add(questionId);
    else next.delete(questionId);
    bookmarkedIds.value = next;
    return added;
  }

  async function loadDueQuestions() {
    return activeRepo.listDueQuestions();
  }

  async function loadBookmarkedQuestions() {
    const rows = await activeRepo.listBookmarkedQuestions();
    bookmarkedIds.value = new Set(rows.map((r) => r.id));
    return rows;
  }

  async function submitCrossDeckAttempt(
    mode: 'bookmarked' | 'due',
    durationMs: number,
    answers: SubmitQuizAttemptRequest['answers'],
  ) {
    const summary = await activeRepo.submitCrossDeckAttempt(
      mode,
      durationMs,
      answers,
    );
    recordStreakActivity(answers.length);
    await Promise.allSettled([fetchQuizzes(lastSearch), fetchBookmarkedIds()]);
    return summary;
  }

  const unsubscribe = activeRepo.subscribeChanges(() => {
    void fetchQuizzes(lastSearch).catch(() => {});
    void fetchBookmarkedIds();
  });
  onScopeDispose(unsubscribe);

  return {
    activeQuiz,
    appendQuizQuestions,
    attempts,
    bookmarkedCount,
    bookmarkedIds,
    createQuiz,
    deleteQuiz,
    deleteQuizzes,
    detailLoading,
    dueTotal,
    error,
    exportAllQuizData,
    fetchBookmarkedIds,
    fetchQuizzes,
    getAnsweredQuestionIds,
    importAllQuizData,
    importQuiz,
    installPack,
    lastResult,
    listLoading,
    loadAttemptResult,
    loadAttempts,
    loadBookmarkedQuestions,
    loadDueQuestions,
    loadInstalledPacks,
    loadLatestResult,
    loadMistakes,
    loading,
    mistakes,
    openQuiz,
    quizzes,
    stats,
    submitAttempt,
    submitCrossDeckAttempt,
    toggleBookmark,
    updateQuiz,
  };
});
