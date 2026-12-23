<script lang="ts" setup>
import type { CreateQuizRequest, QuizDetailRecord } from '@operon/quiz-core';

import type { QuizToastOptions } from '../types/toast';

import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';
import { loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  OPERON_ECOSYSTEM_APPS,
  OperonEcosystemSwitcher,
  OperonLogo,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@operon-core/shadcn-ui';

import {
  ArrowUpRight,
  BookOpenCheck,
  CloudDownload,
  Download,
  EllipsisVertical,
  GraduationCap,
  HelpCircle,
  Languages,
  Moon,
  Plus,
  Sun,
  Upload,
} from '@lucide/vue';

import QuizHubPanel from '../components/hub/hub-panel.vue';
import LearnPanel from '../components/learn/LearnPanel.vue';
import QuizLibraryPanel from '../components/library/library-panel.vue';
import QuizCreateSheet from '../components/QuizCreateSheet.vue';
import QuizImportDialog from '../components/QuizImportDialog.vue';
import QuizInstallPrompt from '../components/QuizInstallPrompt.vue';
import QuizOnboardingDialog from '../components/QuizOnboardingDialog.vue';
import QuizSharedImportDialog from '../components/QuizSharedImportDialog.vue';
import { $t } from '../locales';
import { hasSeenOnboarding, QUIZ_STANDALONE_KEY } from '../utils/onboarding';
import {
  decodeSharedQuizFromHash,
  extractShareTokenFromHash,
} from '../utils/share-link';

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
const ecosystemOtherApps = OPERON_ECOSYSTEM_APPS.filter(
  (app) => app.id !== 'quiz',
);

function resolveInitialTab(): 'hub' | 'learn' | 'library' {
  if (route.name === 'QuizHub') return 'hub';
  if (route.query.tab === 'learn') return 'learn';
  return props.initialTab;
}

const activeTab = ref<'hub' | 'learn' | 'library'>(resolveInitialTab());
const visitedTabs = reactive({
  hub: activeTab.value === 'hub',
  learn: activeTab.value === 'learn',
  library: activeTab.value === 'library',
});
const importOpen = ref(false);
const createOpen = ref(false);
const editingQuiz = ref<null | QuizDetailRecord>(null);
const guideOpen = ref(false);
const sharedImportOpen = ref(false);
const sharedImportPayload = ref<CreateQuizRequest | null>(null);
const sharedImportError = ref<null | string>(null);
const mountedImport = ref(false);
const mountedCreate = ref(false);
const mountedGuide = ref(false);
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

watch(importOpen, (isOpen) => {
  if (isOpen) mountedImport.value = true;
});

watch(createOpen, (isOpen) => {
  if (isOpen) mountedCreate.value = true;
  if (!isOpen) editingQuiz.value = null;
});

watch(guideOpen, (isOpen) => {
  if (isOpen) mountedGuide.value = true;
});

watch(
  activeTab,
  (tab) => {
    visitedTabs[tab] = true;
  },
  { flush: 'sync' },
);

watch(
  () => [route.name, route.query.tab] as const,
  ([name, tabQuery]) => {
    if (name === 'QuizHub' || name === 'QuizPack') activeTab.value = 'hub';
    else if (name === 'QuizIndex') {
      activeTab.value = tabQuery === 'learn' ? 'learn' : 'library';
    }
  },
);

watch(activeTab, (tab) => {
  if (tab === 'hub') {
    if (route.name !== 'QuizHub' && router.hasRoute('QuizHub')) {
      void router.replace({ name: 'QuizHub' });
    }
    return;
  }
  const nextQuery = tab === 'learn' ? { tab: 'learn' } : {};
  const needsUpdate =
    route.name !== 'QuizIndex' ||
    (tab === 'learn' ? route.query.tab !== 'learn' : Boolean(route.query.tab));
  if (needsUpdate && router.hasRoute('QuizIndex')) {
    void router.replace({ name: 'QuizIndex', query: nextQuery });
  }
});

async function checkSharedImportHash() {
  if (globalThis.window === undefined) return;
  const hash = window.location.hash;
  if (!extractShareTokenFromHash(hash)) return;
  sharedImportError.value = null;
  sharedImportPayload.value = null;
  try {
    sharedImportPayload.value = await decodeSharedQuizFromHash(hash);
  } catch (error) {
    sharedImportError.value =
      error instanceof Error ? error.message : String(error);
  }
  if (!mounted) return;
  sharedImportOpen.value = true;
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}`,
  );
}

onMounted(() => {
  if (isStandalone && !hasSeenOnboarding()) {
    queueMicrotask(() => {
      if (mounted) guideOpen.value = true;
    });
  }
  void checkSharedImportHash();
  if (globalThis.window !== undefined) {
    window.addEventListener('hashchange', checkSharedImportHash);
  }
});

onBeforeUnmount(() => {
  mounted = false;
  if (globalThis.window !== undefined) {
    window.removeEventListener('hashchange', checkSharedImportHash);
  }
});

function startQuiz(quizId: string) {
  void router.push({ name: 'QuizPlay', params: { id: quizId } });
}

function notifyAndOpenLibrary(
  title: string,
  description: string,
  quizId: string,
) {
  activeTab.value = 'library';
  notify('success', title, {
    action: {
      label: $t('quiz.startNow'),
      onClick: () => startQuiz(quizId),
    },
    description,
    duration: 6000,
  });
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
    :unmount-on-hide="false"
    class="flex h-full min-h-0 flex-col"
  >
    <Page
      content-class="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:gap-3 sm:p-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <template #header-left>
        <div class="flex w-full min-w-0 items-center gap-2.5 sm:w-auto">
          <a
            v-if="isStandalone"
            href="https://operon.tuquet.com/quiz"
            rel="noopener"
            aria-label="Operon Quiz"
            title="Operon Quiz"
            class="hidden shrink-0 items-center rounded-md p-0.5 transition-opacity hover:opacity-80 sm:inline-flex"
            data-testid="quiz-standalone-brand"
          >
            <OperonLogo
              :collapsed="true"
              :logo-size="22"
              :show-text="false"
              :theme="isDark ? 'dark' : 'light'"
              text="Operon Quiz"
            />
          </a>
          <TabsList
            class="grid h-10 w-full grid-cols-3 sm:flex sm:h-9 sm:w-fit sm:flex-nowrap"
          >
            <TabsTrigger
              value="library"
              class="min-h-8 justify-center gap-1.5 px-1.5 text-xs whitespace-nowrap sm:shrink-0 sm:px-3 sm:text-sm"
            >
              <BookOpenCheck class="hidden size-3.5 shrink-0 sm:block" />
              <span>{{ $t('quiz.tabLibrary') }}</span>
            </TabsTrigger>
            <TabsTrigger
              value="hub"
              class="min-h-8 justify-center gap-1.5 px-1.5 text-xs whitespace-nowrap sm:shrink-0 sm:px-3 sm:text-sm"
            >
              <CloudDownload class="hidden size-3.5 shrink-0 sm:block" />
              <span>{{ $t('quiz.tabHub') }}</span>
            </TabsTrigger>
            <TabsTrigger
              value="learn"
              class="min-h-8 justify-center gap-1.5 px-1.5 text-xs whitespace-nowrap sm:shrink-0 sm:px-3 sm:text-sm"
            >
              <GraduationCap class="hidden size-3.5 shrink-0 sm:block" />
              <span>{{ $t('quiz.tabLearn') }}</span>
            </TabsTrigger>
          </TabsList>
        </div>
      </template>

      <template #header-right>
        <div v-if="isStandalone" class="hidden shrink-0 sm:inline-flex">
          <OperonEcosystemSwitcher
            :aria-label="$t('quiz.ecosystemAria')"
            :current-badge-label="$t('quiz.ecosystemCurrent')"
            :heading="$t('quiz.ecosystemHeading')"
            :portfolio-label="$t('quiz.ecosystemPortfolio')"
            current-app="quiz"
            trigger-size="icon"
            trigger-variant="ghost"
          />
        </div>
        <Button
          v-if="isStandalone"
          variant="ghost"
          size="sm"
          class="hidden h-9 shrink-0 px-2 font-mono text-xs sm:inline-flex"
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
          class="hidden size-9 shrink-0 sm:inline-flex"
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
          class="hidden h-9 shrink-0 px-3 sm:inline-flex"
          :aria-label="$t('quiz.importBtn')"
          :title="$t('quiz.importBtn')"
          @click="importOpen = true"
        >
          <Upload />
          <span>{{ $t('quiz.importBtn') }}</span>
        </Button>
        <Button
          size="sm"
          class="size-10 shrink-0 px-0 touch-manipulation sm:h-9 sm:w-auto sm:px-3"
          :aria-label="$t('quiz.newQuiz')"
          :title="$t('quiz.newQuiz')"
          @click="openCreate"
        >
          <Plus />
          <span class="hidden sm:inline">{{ $t('quiz.newQuiz') }}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="size-10 shrink-0 touch-manipulation sm:hidden"
              :aria-label="$t('quiz.moreActions')"
              :title="$t('quiz.moreActions')"
              data-testid="quiz-more-actions"
            >
              <EllipsisVertical class="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuItem @select="importOpen = true">
              <Upload class="size-4" />
              <span>{{ $t('quiz.importBtn') }}</span>
            </DropdownMenuItem>
            <template v-if="isStandalone">
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="toggleTheme">
                <Sun v-if="isDark" class="size-4" />
                <Moon v-else class="size-4" />
                <span>{{ $t('quiz.toggleThemeLabel') }}</span>
              </DropdownMenuItem>
              <DropdownMenuItem @select="toggleLocale">
                <Languages class="size-4" />
                <span>{{ $t('quiz.toggleLangLabel') }}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="guideOpen = true">
                <HelpCircle class="size-4" />
                <span>{{ $t('quiz.guideButtonLabel') }}</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                v-if="canInstallApp"
                @select="installPromptRef?.reopen()"
              >
                <Download class="size-4" />
                <span>{{ $t('quiz.installReopenBtn') }}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel class="text-xs text-muted-foreground">
                {{ $t('quiz.ecosystemHeading') }}
              </DropdownMenuLabel>
              <DropdownMenuItem
                v-for="app in ecosystemOtherApps"
                :key="app.id"
                as-child
                :data-testid="`quiz-mobile-ecosystem-${app.id}`"
              >
                <a
                  :href="app.url"
                  class="flex items-center justify-between"
                  rel="noopener"
                >
                  <span>{{ app.name }}</span>
                  <ArrowUpRight class="size-3.5 text-muted-foreground" />
                </a>
              </DropdownMenuItem>
            </template>
          </DropdownMenuContent>
        </DropdownMenu>
      </template>

      <TabsContent
        value="library"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <QuizLibraryPanel
          v-if="visitedTabs.library"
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
          v-if="visitedTabs.hub"
          @browse-library="activeTab = 'library'"
          @notify="notify"
        />
      </TabsContent>

      <TabsContent
        value="learn"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <LearnPanel
          v-if="visitedTabs.learn"
          :active="activeTab === 'learn'"
          @browse-hub="activeTab = 'hub'"
        />
      </TabsContent>

      <QuizImportDialog
        v-if="mountedImport || importOpen"
        v-model:open="importOpen"
        @imported="
          (title, count, id) =>
            notifyAndOpenLibrary($t('quiz.quizImported', { count }), title, id)
        "
        @merged="
          (title, added, skipped, id) =>
            notifyAndOpenLibrary(
              $t('quiz.importMergedMsg', { added, skipped }),
              title,
              id,
            )
        "
        @restored="
          (quizzes, questions) => {
            activeTab = 'library';
            notify(
              'success',
              $t('quiz.backupRestoredMsg', { questions, quizzes }),
            );
          }
        "
      />
      <QuizCreateSheet
        v-if="mountedCreate || createOpen"
        v-model:open="createOpen"
        :editing-quiz="editingQuiz"
        @created="
          (title, id) => notifyAndOpenLibrary($t('quiz.quizCreated'), title, id)
        "
        @updated="
          (title, id) => notifyAndOpenLibrary($t('quiz.quizUpdated'), title, id)
        "
      />
      <QuizOnboardingDialog
        v-if="mountedGuide || guideOpen"
        v-model:open="guideOpen"
        :can-install="isStandalone && canInstallApp"
        @browse-hub="activeTab = 'hub'"
        @import="importOpen = true"
        @install-app="installPromptRef?.reopen()"
      />
      <QuizSharedImportDialog
        v-if="sharedImportOpen"
        v-model:open="sharedImportOpen"
        :error-message="sharedImportError"
        :payload="sharedImportPayload"
        @imported="
          (title, count, id) =>
            notifyAndOpenLibrary($t('quiz.quizImported', { count }), title, id)
        "
      />
    </Page>
  </Tabs>

  <QuizInstallPrompt
    v-if="isStandalone"
    ref="installPromptRef"
    :blocked-by-dialog="
      guideOpen || importOpen || createOpen || sharedImportOpen
    "
    @accepted="notify('success', $t('quiz.installAcceptedMsg'))"
    @eligible-change="(value) => (canInstallApp = value)"
  />

  <Button
    type="button"
    variant="outline"
    size="icon"
    class="fixed right-5 bottom-20 z-40 hidden size-10 rounded-full border-border/80 bg-background/95 shadow-lg backdrop-blur-sm hover:bg-accent sm:bottom-16 sm:inline-flex"
    :aria-label="$t('quiz.guideButtonLabel')"
    :title="$t('quiz.guideButtonLabel')"
    data-testid="quiz-guide-fab"
    @click="guideOpen = true"
  >
    <HelpCircle class="size-5" />
  </Button>
</template>
