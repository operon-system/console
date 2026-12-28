import type { QuizDetailRecord, QuizSummaryRecord } from '@operon/quiz-core';

import type {
  InProgressSessionSummary,
  PlaySessionOptions,
} from '../utils/session';

import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { confirm } from '@operon/common-ui';

import { $t } from '../locales';
import { BOOKMARKED_DECK_ID, DUE_DECK_ID } from '../quiz-repo';
import { useQuizStore } from '../stores/quiz';
import { exportQuizFile } from '../utils/export';
import {
  buildPlayQueryParams,
  collectInProgressSessions,
  defaultQuizCount,
  parseSessionOptionsFromSummary,
  QUICK_SESSION_COUNTS,
} from '../utils/session';
import { buildSharedQuizUrl } from '../utils/share-link';

export function useLibraryActions(options: {
  onEdit: (quiz: QuizDetailRecord) => void;
  onNotify: (severity: 'error' | 'info' | 'success', title: string) => void;
}) {
  const router = useRouter();
  const store = useQuizStore();

  const selectedCounts = ref<Record<string, number>>({});
  const inProgressMap = ref<Record<string, InProgressSessionSummary | null>>(
    {},
  );
  const printOpen = ref(false);
  const printQuizDetail = ref<null | QuizDetailRecord>(null);
  const sessionOpen = ref(false);
  const sessionQuizSummary = ref<null | QuizSummaryRecord>(null);
  const backupOpen = ref(false);
  const shareOpen = ref(false);
  const shareState = ref<{
    hint: string;
    showQr: boolean;
    title: string;
    url: string;
  }>({ hint: '', showQr: true, title: '', url: '' });

  const countOptionsMap = computed(() => {
    const map = new Map<string, number[]>();
    for (const quiz of store.quizzes) {
      const presets = QUICK_SESSION_COUNTS.filter(
        (n) => n < quiz.questionCount,
      );
      map.set(quiz.id, presets.length > 0 ? [...presets, 0] : []);
    }
    return map;
  });

  function refreshInProgressMap() {
    inProgressMap.value = collectInProgressSessions();
  }

  function getSelectedCount(quiz: QuizSummaryRecord): number {
    return (
      selectedCounts.value[quiz.id] ?? defaultQuizCount(quiz.questionCount)
    );
  }

  function setSelectedCount(quizId: string, count: number) {
    selectedCounts.value = { ...selectedCounts.value, [quizId]: count };
  }

  function playDueToday() {
    void router.push({ name: 'QuizPlay', params: { id: DUE_DECK_ID } });
  }

  function playBookmarked() {
    void router.push({ name: 'QuizPlay', params: { id: BOOKMARKED_DECK_ID } });
  }

  function openCustomSession(quiz: QuizSummaryRecord) {
    sessionQuizSummary.value = quiz;
    sessionOpen.value = true;
  }

  function startCustomSession(
    quiz: QuizSummaryRecord,
    sessionOpts: PlaySessionOptions,
  ) {
    const query = buildPlayQueryParams(sessionOpts);
    void router.push({
      name: 'QuizPlay',
      params: { id: quiz.id },
      query: Object.keys(query).length > 0 ? query : undefined,
    });
  }

  function playQuiz(
    quiz: QuizSummaryRecord,
    mode: 'review_mistakes' | 'solo',
    explicitCount?: number,
  ) {
    if (mode === 'review_mistakes') {
      void router.push({
        name: 'QuizPlay',
        params: { id: quiz.id },
        query: { mode: 'review_mistakes' },
      });
      return;
    }
    const count = explicitCount ?? getSelectedCount(quiz);
    const query: Record<string, string> = {};
    if (count > 0) {
      query.count = String(count);
      query.shuffle = '1';
    } else if (quiz.questionCount > 20) {
      query.shuffle = '1';
    }
    void router.push({
      name: 'QuizPlay',
      params: { id: quiz.id },
      query: Object.keys(query).length > 0 ? query : undefined,
    });
  }

  function resumeQuiz(quiz: QuizSummaryRecord) {
    const session = inProgressMap.value[quiz.id];
    if (!session) {
      playQuiz(quiz, 'solo');
      return;
    }
    const query = buildPlayQueryParams(
      parseSessionOptionsFromSummary(quiz.id, session),
    );
    if (session.mode === 'review_mistakes') {
      query.mode = 'review_mistakes';
    }
    void router.push({
      name: 'QuizPlay',
      params: { id: quiz.id },
      query: Object.keys(query).length > 0 ? query : undefined,
    });
  }

  function learnQuiz(quiz: QuizSummaryRecord) {
    void router.push({ name: 'QuizLearn', params: { id: quiz.id } });
  }

  function viewResults(quiz: QuizSummaryRecord) {
    void router.push({ name: 'QuizResults', params: { id: quiz.id } });
  }

  async function handleShare(quiz: QuizSummaryRecord) {
    try {
      const detail = await store.openQuiz(quiz.id);
      if (!detail) return;
      const encoded = await buildSharedQuizUrl(detail);
      shareState.value = {
        hint: encoded.qrSafe ? '' : $t('quiz.shareLinkTooDenseQr'),
        showQr: encoded.qrSafe,
        title: detail.title,
        url: encoded.url,
      };
      shareOpen.value = true;
    } catch (error) {
      options.onNotify(
        'error',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async function handlePrint(quiz: QuizSummaryRecord) {
    try {
      const detail = await store.openQuiz(quiz.id);
      if (!detail) return;
      printQuizDetail.value = detail;
      printOpen.value = true;
    } catch (error) {
      options.onNotify(
        'error',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async function handleEdit(quiz: QuizSummaryRecord) {
    try {
      const detail = await store.openQuiz(quiz.id);
      if (detail) options.onEdit(detail);
    } catch (error) {
      options.onNotify(
        'error',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async function handleExport(quiz: QuizSummaryRecord) {
    try {
      const detail = await store.openQuiz(quiz.id);
      if (!detail) return;
      exportQuizFile(detail);
      options.onNotify(
        'success',
        $t('quiz.exportSuccess', { title: quiz.title }),
      );
    } catch (error) {
      options.onNotify(
        'error',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async function handleDelete(quiz: QuizSummaryRecord) {
    await confirm({
      beforeClose: async ({ isConfirm }) => {
        if (!isConfirm) return true;
        try {
          await store.deleteQuiz(quiz.id);
          refreshInProgressMap();
        } catch (error) {
          options.onNotify(
            'error',
            error instanceof Error ? error.message : String(error),
          );
          return false;
        }
        options.onNotify('success', $t('quiz.quizDeleted'));
        return true;
      },
      cancelText: $t('common.cancel'),
      confirmText: $t('quiz.deleteQuiz'),
      content: $t('quiz.confirmDeleteDesc'),
      icon: 'warning',
      title: $t('quiz.confirmDeleteTitle'),
    }).catch(() => {});
  }

  async function handleBulkDelete(
    picked: QuizSummaryRecord[],
    onDone: () => void,
  ) {
    if (picked.length === 0) return;
    await confirm({
      beforeClose: async ({ isConfirm }) => {
        if (!isConfirm) return true;
        const { deletedIds, results } = await store.deleteQuizzes(
          picked.map((quiz) => quiz.id),
        );
        const deleted = deletedIds.size;
        if (deleted > 0) {
          refreshInProgressMap();
          options.onNotify(
            'success',
            $t('quiz.bulkDeletedMsg', { count: deleted }),
          );
        }
        const failed = results.find((r) => r.status === 'rejected');
        if (failed && failed.status === 'rejected') {
          options.onNotify(
            'error',
            failed.reason instanceof Error
              ? failed.reason.message
              : String(failed.reason),
          );
        }
        onDone();
        return true;
      },
      cancelText: $t('common.cancel'),
      confirmText: $t('quiz.deleteQuiz'),
      content: $t('quiz.bulkDeleteConfirmDesc'),
      icon: 'warning',
      title: $t('quiz.bulkDeleteConfirmTitle', { count: picked.length }),
    }).catch(() => {});
  }

  const rowCallbacks = {
    onCustomSession: openCustomSession,
    onDelete: handleDelete,
    onEdit: (quiz: QuizSummaryRecord) => void handleEdit(quiz),
    onExport: (quiz: QuizSummaryRecord) => void handleExport(quiz),
    onLearn: learnQuiz,
    onPlay: playQuiz,
    onPrint: (quiz: QuizSummaryRecord) => void handlePrint(quiz),
    onResults: viewResults,
    onShare: (quiz: QuizSummaryRecord) => void handleShare(quiz),
  };

  return {
    backupOpen,
    countOptionsMap,
    getSelectedCount,
    handleBulkDelete,
    inProgressMap,
    learnQuiz,
    playBookmarked,
    playDueToday,
    playQuiz,
    printOpen,
    printQuizDetail,
    refreshInProgressMap,
    resumeQuiz,
    rowCallbacks,
    sessionOpen,
    sessionQuizSummary,
    setSelectedCount,
    shareOpen,
    shareState,
    startCustomSession,
  };
}
