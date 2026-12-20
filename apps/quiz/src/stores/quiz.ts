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

import type { HubPackInput, UpdateQuizInput } from '../quiz-repo';

import { computed, ref } from 'vue';

import { defineStore } from 'pinia';

import {
  appendQuizQuestions as appendQuizQuestionsInDb,
  createQuiz as createQuizInDb,
  deleteQuiz as deleteQuizInDb,
  exportAllQuizData,
  getAnsweredQuestionIds,
  getLatestAttemptResult,
  getQuiz,
  importAllQuizData as importAllQuizDataInDb,
  importQuiz as importQuizInDb,
  installPack as installPackInDb,
  listAttempts,
  listInstalledPacks,
  listMistakes,
  listQuizzes,
  submitAttempt as submitAttemptInDb,
  updateQuiz as updateQuizInDb,
} from '../quiz-repo';
import { recordStreakActivity } from '../utils/streak';

export const useQuizStore = defineStore('quiz:store', () => {
  const quizzes = ref<QuizSummaryRecord[]>([]);
  const activeQuiz = ref<null | QuizDetailRecord>(null);
  const attempts = ref<QuizAttemptRecord[]>([]);
  const mistakes = ref<QuizQuestionRecord[]>([]);
  const lastResult = ref<null | QuizAttemptResultRecord>(null);
  const loading = ref(false);
  const error = ref<null | string>(null);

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

  async function fetchQuizzes(search?: string) {
    loading.value = true;
    error.value = null;
    try {
      quizzes.value = await listQuizzes(search);
    } catch (error_) {
      error.value = error_ instanceof Error ? error_.message : String(error_);
      throw error_;
    } finally {
      loading.value = false;
    }
  }

  async function openQuiz(id: string) {
    loading.value = true;
    error.value = null;
    try {
      const detail = await getQuiz(id);
      activeQuiz.value = detail;
      return detail;
    } catch (error_) {
      error.value = error_ instanceof Error ? error_.message : String(error_);
      throw error_;
    } finally {
      loading.value = false;
    }
  }

  async function createQuiz(payload: CreateQuizRequest) {
    const created = await createQuizInDb(payload);
    await fetchQuizzes();
    return created;
  }

  async function updateQuiz(id: string, payload: UpdateQuizInput) {
    const updated = await updateQuizInDb(id, payload);
    if (activeQuiz.value?.id === id) {
      activeQuiz.value = updated;
    }
    await fetchQuizzes();
    return updated;
  }

  async function appendQuizQuestions(
    quizId: string,
    payload: { content: string; format: string },
  ) {
    const result = await appendQuizQuestionsInDb(quizId, payload);
    if (activeQuiz.value?.id === quizId) {
      activeQuiz.value = result.quiz;
    }
    await fetchQuizzes();
    return result;
  }

  async function importAllQuizData(raw: unknown) {
    const summary = await importAllQuizDataInDb(raw);
    await fetchQuizzes();
    return summary;
  }

  async function importQuiz(payload: ImportQuizRequest) {
    const created = await importQuizInDb(payload);
    await fetchQuizzes();
    return created;
  }

  async function installPack(pack: HubPackInput) {
    const result = await installPackInDb(pack);
    await fetchQuizzes();
    return result;
  }

  async function loadInstalledPacks() {
    return listInstalledPacks();
  }

  async function deleteQuiz(id: string) {
    await deleteQuizInDb(id);
    quizzes.value = quizzes.value.filter((q) => q.id !== id);
  }

  async function submitAttempt(
    quizId: string,
    mode: 'review_mistakes' | 'solo',
    durationMs: number,
    answers: SubmitQuizAttemptRequest['answers'],
  ) {
    const result = await submitAttemptInDb(quizId, {
      answers,
      durationMs,
      mode,
    });
    lastResult.value = result;
    recordStreakActivity(answers.length);
    await Promise.allSettled([
      fetchQuizzes(),
      loadAttempts(quizId),
      loadMistakes(quizId),
    ]);
    return result;
  }

  async function loadAttempts(quizId: string) {
    attempts.value = await listAttempts(quizId);
    return attempts.value;
  }

  async function loadMistakes(quizId: string) {
    mistakes.value = await listMistakes(quizId);
    return mistakes.value;
  }

  async function loadLatestResult(quizId: string) {
    const latest = await getLatestAttemptResult(quizId);
    if (latest) {
      lastResult.value = latest;
    }
    return latest;
  }

  return {
    activeQuiz,
    appendQuizQuestions,
    attempts,
    createQuiz,
    deleteQuiz,
    error,
    exportAllQuizData,
    fetchQuizzes,
    getAnsweredQuestionIds,
    importAllQuizData,
    importQuiz,
    installPack,
    lastResult,
    loadAttempts,
    loadInstalledPacks,
    loadLatestResult,
    loadMistakes,
    loading,
    mistakes,
    openQuiz,
    quizzes,
    stats,
    submitAttempt,
    updateQuiz,
  };
});
