import type { KernelApiContext } from '@operon/kernel';
import type {
  CreateQuizRequest,
  GenerateQuizRequest,
  ImportQuizRequest,
  QuizAttemptRecord,
  QuizAttemptResultRecord,
  QuizDetailRecord,
  QuizQuestionRecord,
  QuizResponseInput,
  QuizSummaryRecord,
} from '@operon/sdk';

import { computed, ref } from 'vue';

import {
  createKernelGatewayClient,
  subscribeGatewayEvents,
  useKernel,
} from '@operon/kernel';

import { defineStore } from 'pinia';

function tryUseKernel() {
  try {
    return useKernel();
  } catch {
    return null;
  }
}

export const useQuizStore = defineStore('quiz:store', () => {
  const kernel = tryUseKernel();
  const gatewayApi: KernelApiContext | null =
    kernel?.api && typeof kernel.api.localGatewayFetch === 'function'
      ? kernel.api
      : null;
  const api = gatewayApi ? createKernelGatewayClient(gatewayApi) : null;

  const quizzes = ref<QuizSummaryRecord[]>([]);
  const activeQuiz = ref<null | QuizDetailRecord>(null);
  const attempts = ref<QuizAttemptRecord[]>([]);
  const mistakes = ref<QuizQuestionRecord[]>([]);
  const lastResult = ref<null | QuizAttemptResultRecord>(null);
  const secretNames = ref<string[]>([]);
  const loading = ref(false);
  const error = ref<null | string>(null);

  let unsubscribeSse: (() => void) | null = null;
  let refreshTimer: null | ReturnType<typeof setTimeout> = null;

  const activeWorkspaceId = computed(
    () => kernel?.workspace?.activeId || kernel?.auth?.workspaceId || '',
  );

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

  function subscribeEvents() {
    if (!api || unsubscribeSse) return;
    const port = gatewayApi?.gatewayPort || 8765;
    unsubscribeSse = subscribeGatewayEvents(port, {
      onEvent: (data) => {
        if (
          data?.type === 'quiz_changed' ||
          data?.type === 'workspace_switched'
        ) {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            void fetchQuizzes().catch(() => {});
          }, 120);
        }
      },
    });
  }

  function unsubscribeEvents() {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    if (unsubscribeSse) {
      unsubscribeSse();
      unsubscribeSse = null;
    }
  }

  async function fetchQuizzes(search?: string) {
    if (!api) return;
    loading.value = true;
    error.value = null;
    try {
      const ws = activeWorkspaceId.value || undefined;
      quizzes.value = await api.quizzes.list({
        search: search?.trim() || undefined,
        workspaceId: ws,
      });
    } catch (error_) {
      error.value = error_ instanceof Error ? error_.message : String(error_);
      throw error_;
    } finally {
      loading.value = false;
    }
  }

  async function fetchSecretNames() {
    if (!api) return;
    try {
      const list = await api.secrets.credentials.list();
      secretNames.value = list.local.map((row) => row.name);
    } catch {
      secretNames.value = [];
    }
  }

  async function openQuiz(id: string) {
    if (!api) return null;
    loading.value = true;
    error.value = null;
    try {
      const detail = await api.quizzes.get(id);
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
    if (!api) return null;
    const created = await api.quizzes.create({
      ...payload,
      workspaceId: payload.workspaceId || activeWorkspaceId.value || undefined,
    });
    await fetchQuizzes();
    return created;
  }

  async function importQuiz(payload: ImportQuizRequest) {
    if (!api) return null;
    const created = await api.quizzes.importQuiz({
      ...payload,
      workspaceId: payload.workspaceId || activeWorkspaceId.value || undefined,
    });
    await fetchQuizzes();
    return created;
  }

  async function generateQuiz(payload: GenerateQuizRequest) {
    if (!api) return null;
    const created = await api.quizzes.generate({
      ...payload,
      workspaceId: payload.workspaceId || activeWorkspaceId.value || undefined,
    });
    await fetchQuizzes();
    return created;
  }

  async function deleteQuiz(id: string) {
    if (!api) return;
    await api.quizzes.remove(id);
    quizzes.value = quizzes.value.filter((q) => q.id !== id);
  }

  async function submitAttempt(
    quizId: string,
    mode: 'review_mistakes' | 'solo',
    durationMs: number,
    answers: QuizResponseInput[],
  ) {
    if (!api) return null;
    const result = await api.quizzes.submitAttempt(quizId, {
      answers,
      durationMs,
      mode,
      workspaceId: activeWorkspaceId.value || undefined,
    });
    lastResult.value = result;
    await Promise.allSettled([
      fetchQuizzes(),
      loadAttempts(quizId),
      loadMistakes(quizId),
    ]);
    return result;
  }

  async function loadAttempts(quizId: string) {
    if (!api) return [];
    attempts.value = await api.quizzes.listAttempts(quizId);
    return attempts.value;
  }

  async function loadMistakes(quizId: string) {
    if (!api) return [];
    mistakes.value = await api.quizzes.listMistakes(quizId);
    return mistakes.value;
  }

  return {
    activeQuiz,
    activeWorkspaceId,
    attempts,
    createQuiz,
    deleteQuiz,
    error,
    fetchQuizzes,
    fetchSecretNames,
    generateQuiz,
    importQuiz,
    lastResult,
    loadAttempts,
    loadMistakes,
    loading,
    mistakes,
    openQuiz,
    quizzes,
    secretNames,
    stats,
    submitAttempt,
    subscribeEvents,
    unsubscribeEvents,
  };
});
