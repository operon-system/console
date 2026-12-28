<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@operon/common-ui';

import { Button } from '@operon-core/shadcn-ui';

import { ArrowLeft, Play } from '@lucide/vue';

import LearnPanel from '../components/learn/LearnPanel.vue';
import { $t } from '../locales';
import { getQuiz } from '../quiz-repo';

defineOptions({ name: 'QuizLearnView' });

const route = useRoute();
const router = useRouter();
const quizId = computed(() => String(route.params.id ?? ''));
const quizTitle = ref('');

watch(
  quizId,
  async (id) => {
    quizTitle.value = '';
    if (!id) return;
    const detail = await getQuiz(id).catch(() => null);
    if (quizId.value === id && detail) {
      quizTitle.value = detail.title;
    }
  },
  { immediate: true },
);

function goBack() {
  void router.push({ name: 'QuizIndex' });
}

function goHub() {
  void router.push({ name: 'QuizHub' });
}

function startQuiz() {
  if (!quizId.value) return;
  void router.push({ name: 'QuizPlay', params: { id: quizId.value } });
}
</script>

<template>
  <Page
    content-class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
  >
    <template #header-left>
      <div class="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          class="size-8 shrink-0"
          :aria-label="$t('quiz.tabLibrary')"
          @click="goBack"
        >
          <ArrowLeft class="size-4" />
        </Button>
        <h1 class="truncate text-sm font-semibold sm:text-base">
          {{ quizTitle || $t('quiz.tabLearn') }}
        </h1>
      </div>
    </template>

    <template #header-right>
      <Button
        v-if="quizId"
        size="sm"
        class="h-8 shrink-0 px-3 text-xs"
        @click="startQuiz"
      >
        <Play data-icon="inline-start" />
        <span>{{ $t('quiz.playSolo') }}</span>
      </Button>
    </template>

    <LearnPanel :quiz-id="quizId" @browse-hub="goHub" />
  </Page>
</template>
