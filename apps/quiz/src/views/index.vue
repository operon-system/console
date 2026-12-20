<script lang="ts" setup>
import type { QuizDetailRecord } from '@operon/quiz-core';

import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';
import { loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import {
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@operon-core/shadcn-ui';

import {
  BookOpenCheck,
  CloudDownload,
  HelpCircle,
  Moon,
  Plus,
  Sun,
  Upload,
} from '@lucide/vue';

import QuizHubPanel from '../components/hub/hub-panel.vue';
import QuizLibraryPanel from '../components/library/library-panel.vue';
import QuizCreateSheet from '../components/QuizCreateSheet.vue';
import QuizImportDialog from '../components/QuizImportDialog.vue';
import QuizInstallPrompt from '../components/QuizInstallPrompt.vue';
import QuizOnboardingDialog from '../components/QuizOnboardingDialog.vue';
import { $t } from '../locales';
import { hasSeenOnboarding, QUIZ_STANDALONE_KEY } from '../utils/onboarding';

interface QuizToastOptions {
  action?: {
    label: string;
    onClick: () => void;
  };
  description?: string;
  duration?: number;
}

defineOptions({ name: 'QuizIndexView' });

const props = withDefaults(
  defineProps<{
    initialTab?: 'hub' | 'library';
  }>(),
  {
    initialTab: 'library',
  },
);

const route = useRoute();
const router = useRouter();
const kernel = useKernel();
const isStandalone = inject(QUIZ_STANDALONE_KEY, false);

const activeTab = ref<'hub' | 'library'>(
  route.name === 'QuizHub' ? 'hub' : props.initialTab,
);
const importOpen = ref(false);
const createOpen = ref(false);
const editingQuiz = ref<null | QuizDetailRecord>(null);
const guideOpen = ref(false);
const canInstallApp = ref(false);
const installPromptRef = ref<InstanceType<typeof QuizInstallPrompt> | null>(
  null,
);
const isDark = computed(() => preferences.theme.mode === 'dark');
const currentLangLabel = computed(() =>
  preferences.app.locale === 'vi-VN' ? 'VI' : 'EN',
);
let mounted = true;

function toggleTheme() {
  const next = isDark.value ? 'light' : 'dark';
  updatePreferences({ theme: { mode: next } });
  document.documentElement.classList.toggle('dark', next === 'dark');
}

async function toggleLocale() {
  const next = preferences.app.locale === 'vi-VN' ? 'en-US' : 'vi-VN';
  updatePreferences({ app: { locale: next } });
  await loadLocaleMessages(next);
}

function openCreate() {
  editingQuiz.value = null;
  createOpen.value = true;
}

function openEdit(quiz: QuizDetailRecord) {
  editingQuiz.value = quiz;
  createOpen.value = true;
}

watch(createOpen, (isOpen) => {
  if (!isOpen) editingQuiz.value = null;
});

watch(
  () => route.name,
  (name) => {
    if (name === 'QuizHub') activeTab.value = 'hub';
    else if (name === 'QuizIndex') activeTab.value = 'library';
  },
);

watch(activeTab, (tab) => {
  const targetName = tab === 'hub' ? 'QuizHub' : 'QuizIndex';
  if (route.name !== targetName && router.hasRoute(targetName)) {
    void router.replace({ name: targetName });
  }
});

onMounted(() => {
  if (isStandalone && !hasSeenOnboarding()) {
    queueMicrotask(() => {
      if (mounted) guideOpen.value = true;
    });
  }
});

onBeforeUnmount(() => {
  mounted = false;
});

function startQuiz(quizId: string) {
  void router.push({ name: 'QuizPlay', params: { id: quizId } });
}

function notify(
  severity: 'error' | 'info' | 'success',
  title: string,
  options?: QuizToastOptions,
) {
  if (options?.action || options?.description || options?.duration) {
    toast[severity](title, {
      action: options.action,
      description: options.description,
      duration: options.duration,
    });
    return;
  }
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels: ['toast'],
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}
</script>

<template>
  <Tabs
    v-model="activeTab"
    :unmount-on-hide="true"
    class="flex h-full min-h-0 flex-col"
  >
    <Page content-class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <template #header-left>
        <TabsList class="flex w-fit max-w-full flex-nowrap overflow-x-auto">
          <TabsTrigger
            value="library"
            class="shrink-0 gap-1.5 whitespace-nowrap"
          >
            <BookOpenCheck class="size-3.5 shrink-0" />
            <span>{{ $t('quiz.tabLibrary') }}</span>
          </TabsTrigger>
          <TabsTrigger value="hub" class="shrink-0 gap-1.5 whitespace-nowrap">
            <CloudDownload class="size-3.5 shrink-0" />
            <span>{{ $t('quiz.tabHub') }}</span>
          </TabsTrigger>
        </TabsList>
      </template>

      <template #header-right>
        <Button
          v-if="isStandalone"
          variant="ghost"
          size="sm"
          class="h-9 shrink-0 px-2 font-mono text-xs"
          :aria-label="$t('quiz.toggleLangLabel')"
          :title="$t('quiz.toggleLangLabel')"
          data-testid="quiz-lang-toggle"
          @click="toggleLocale"
        >
          {{ currentLangLabel }}
        </Button>
        <Button
          v-if="isStandalone"
          variant="ghost"
          size="icon"
          class="size-9 shrink-0"
          :aria-label="$t('quiz.toggleThemeLabel')"
          :title="$t('quiz.toggleThemeLabel')"
          data-testid="quiz-theme-toggle"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="size-4" />
          <Moon v-else class="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          class="size-9 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3"
          :aria-label="$t('quiz.importBtn')"
          :title="$t('quiz.importBtn')"
          @click="importOpen = true"
        >
          <Upload />
          <span class="hidden sm:inline">{{ $t('quiz.importBtn') }}</span>
        </Button>
        <Button
          size="sm"
          class="size-9 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3"
          :aria-label="$t('quiz.newQuiz')"
          :title="$t('quiz.newQuiz')"
          @click="openCreate"
        >
          <Plus />
          <span class="hidden sm:inline">{{ $t('quiz.newQuiz') }}</span>
        </Button>
      </template>

      <TabsContent
        value="library"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <QuizLibraryPanel
          @browse-hub="activeTab = 'hub'"
          @create="openCreate"
          @edit="openEdit"
          @import="importOpen = true"
          @notify="notify"
        />
      </TabsContent>

      <TabsContent
        value="hub"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <QuizHubPanel
          @browse-library="activeTab = 'library'"
          @notify="notify"
        />
      </TabsContent>

      <QuizImportDialog
        v-model:open="importOpen"
        @imported="
          (title, count, id) => {
            activeTab = 'library';
            notify('success', $t('quiz.quizImported', { count }), {
              action: {
                label: $t('quiz.startNow'),
                onClick: () => startQuiz(id),
              },
              description: title,
              duration: 6000,
            });
          }
        "
        @merged="
          (title, added, skipped, id) => {
            activeTab = 'library';
            notify('success', $t('quiz.importMergedMsg', { added, skipped }), {
              action: {
                label: $t('quiz.startNow'),
                onClick: () => startQuiz(id),
              },
              description: title,
              duration: 6000,
            });
          }
        "
      />
      <QuizCreateSheet
        v-model:open="createOpen"
        :editing-quiz="editingQuiz"
        @created="
          (title, id) => {
            activeTab = 'library';
            notify('success', $t('quiz.quizCreated'), {
              action: {
                label: $t('quiz.startNow'),
                onClick: () => startQuiz(id),
              },
              description: title,
              duration: 6000,
            });
          }
        "
        @updated="
          (title, id) => {
            activeTab = 'library';
            notify('success', $t('quiz.quizUpdated'), {
              action: {
                label: $t('quiz.startNow'),
                onClick: () => startQuiz(id),
              },
              description: title,
              duration: 6000,
            });
          }
        "
      />
      <QuizOnboardingDialog
        v-model:open="guideOpen"
        :can-install="isStandalone && canInstallApp"
        @browse-hub="activeTab = 'hub'"
        @import="importOpen = true"
        @install-app="installPromptRef?.reopen()"
      />
    </Page>
  </Tabs>

  <QuizInstallPrompt
    v-if="isStandalone"
    ref="installPromptRef"
    :blocked-by-dialog="guideOpen || importOpen || createOpen"
    @accepted="notify('success', $t('quiz.installAcceptedMsg'))"
    @eligible-change="(value) => (canInstallApp = value)"
  />

  <Button
    type="button"
    variant="outline"
    size="icon"
    class="fixed right-4 bottom-24 z-40 size-10 rounded-full border-border/80 bg-background/95 shadow-lg backdrop-blur-sm hover:bg-accent sm:right-5 sm:bottom-14"
    :aria-label="$t('quiz.guideButtonLabel')"
    :title="$t('quiz.guideButtonLabel')"
    data-testid="quiz-guide-fab"
    @click="guideOpen = true"
  >
    <HelpCircle class="size-5" />
  </Button>
</template>
