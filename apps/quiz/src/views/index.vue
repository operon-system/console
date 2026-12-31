<script lang="ts" setup>
import type { Component } from 'vue';

import type { OperonEcosystemAppId } from '@operon/constants';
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
import {
  OPERON_ECOSYSTEM_APPS,
  OPERON_ECOSYSTEM_URLS,
  OPERON_PORTFOLIO_URL,
} from '@operon/constants';
import { useKernelEvents, useKernelNotifications } from '@operon/kernel';
import { loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import {
  Button,
  ButtonGroup,
  ButtonGroupSeparator,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  OperonEcosystemSwitcher,
  OperonLanguageToggle,
  OperonLogo,
  OperonThemeToggleButton,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@operon-core/shadcn-ui';

import {
  ArrowUpRight,
  BookOpenCheck,
  ChevronDown,
  CloudDownload,
  Download,
  EllipsisVertical,
  HelpCircle,
  Languages,
  MoonStar,
  Plus,
  ShoppingBag,
  Sun,
  Terminal,
  Upload,
} from '@lucide/vue';

import QuizHubPanel from '../components/hub/hub-panel.vue';
import QuizLibraryPanel from '../components/library/library-panel.vue';
import QuizCreateSheet from '../components/QuizCreateSheet.vue';
import QuizImportDialog from '../components/QuizImportDialog.vue';
import QuizInstallPrompt from '../components/QuizInstallPrompt.vue';
import QuizNotificationBell from '../components/QuizNotificationBell.vue';
import QuizOnboardingDialog from '../components/QuizOnboardingDialog.vue';
import QuizSharedImportDialog from '../components/QuizSharedImportDialog.vue';
import { $t } from '../locales';
import { hasSeenOnboarding, QUIZ_STANDALONE_KEY } from '../utils/onboarding';
import {
  decodeSharedQuizFromHash,
  extractShareTokenFromHash,
} from '../utils/share-link';
import { stripManagedQuizQuery } from '../utils/table-url-sync';

defineOptions({ name: 'QuizIndexView' });

const props = withDefaults(
  defineProps<{
    initialTab?: 'hub' | 'library';
  }>(),
  {
    initialTab: 'library',
  },
);

const ECOSYSTEM_ICON_MAP: Record<OperonEcosystemAppId, Component> = {
  browser: Terminal,
  quiz: BookOpenCheck,
  store: ShoppingBag,
};

const ecosystemApps = OPERON_ECOSYSTEM_APPS.map((app) => ({
  ...app,
  icon: ECOSYSTEM_ICON_MAP[app.id],
}));

const route = useRoute();
const router = useRouter();
const kernelEvents = useKernelEvents();
const kernelNotifications = useKernelNotifications();
const isStandalone = inject(QUIZ_STANDALONE_KEY, false);
const ecosystemOtherApps = OPERON_ECOSYSTEM_APPS.filter(
  (app) => app.id !== 'quiz',
);
const quizLandingUrl = `${OPERON_ECOSYSTEM_URLS.landing}/quiz`;

function resolveInitialTab(): 'hub' | 'library' {
  if (route.name === 'QuizHub') return 'hub';
  return props.initialTab;
}

const activeTab = ref<'hub' | 'library'>(resolveInitialTab());
const visitedTabs = reactive({
  hub: activeTab.value === 'hub',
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
const languageOptions = computed(() => [
  { label: $t('quiz.logoVietnamese'), shortLabel: 'VI', value: 'vi-VN' },
  { label: $t('quiz.logoEnglish'), shortLabel: 'EN', value: 'en-US' },
]);
let mounted = true;

function setThemeDark(nextDark: boolean) {
  updatePreferences({ theme: { mode: nextDark ? 'dark' : 'light' } });
}

async function setLocale(value: string) {
  const next = value === 'vi-VN' ? 'vi-VN' : 'en-US';
  updatePreferences({ app: { locale: next } });
  await loadLocaleMessages(next);
}

function toggleTheme() {
  setThemeDark(!isDark.value);
}

async function toggleLocale() {
  await setLocale(preferences.app.locale === 'vi-VN' ? 'en-US' : 'vi-VN');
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

const tabQueries = reactive<Record<'hub' | 'library', Record<string, string>>>({
  hub: {},
  library: {},
});

function updateTabQuery(
  tab: 'hub' | 'library',
  nextQuery: Record<string, string>,
) {
  tabQueries[tab] = nextQuery;
}

function stripLegacyTabParam() {
  const nextQuery = { ...route.query };
  delete nextQuery.tab;
  return nextQuery;
}

watch(
  () => [route.name, route.query.tab] as const,
  ([name, tabQuery]) => {
    if (name === 'QuizHub' || name === 'QuizPack') {
      activeTab.value = 'hub';
      return;
    }
    if (name === 'QuizIndex') {
      activeTab.value = 'library';
      if (tabQuery === 'learn' && router.hasRoute('QuizIndex')) {
        void router.replace({
          name: 'QuizIndex',
          query: stripLegacyTabParam(),
        });
      }
    }
  },
);

watch(activeTab, (tab) => {
  if (tab === 'hub') {
    if (route.name !== 'QuizHub' && router.hasRoute('QuizHub')) {
      const query = {
        ...stripManagedQuizQuery(route.query, ['tab']),
        ...tabQueries.hub,
      };
      void router.replace({ name: 'QuizHub', query });
    }
    return;
  }
  const needsUpdate = route.name !== 'QuizIndex' || Boolean(route.query.tab);
  if (needsUpdate && router.hasRoute('QuizIndex')) {
    const query = {
      ...stripManagedQuizQuery(route.query, ['tab']),
      ...tabQueries.library,
    };
    void router.replace({ name: 'QuizIndex', query });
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
  if (
    route.name === 'QuizIndex' &&
    route.query.tab === 'learn' &&
    router.hasRoute('QuizIndex')
  ) {
    void router.replace({ name: 'QuizIndex', query: stripLegacyTabParam() });
  }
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
    if (kernelNotifications?.push) {
      void kernelNotifications.push({
        body: options.description,
        channels: ['in-app'],
        severity,
        title,
      });
    } else {
      kernelEvents?.notify(severity, title);
    }
    return;
  }
  if (kernelNotifications?.push) {
    void kernelNotifications.push({
      channels: ['in-app', 'toast'],
      severity,
      title,
    });
    return;
  }
  kernelEvents?.notify(severity, title);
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
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
          <a
            v-if="isStandalone"
            :href="quizLandingUrl"
            rel="noopener"
            aria-label="Quiz"
            title="Quiz"
            class="inline-flex shrink-0 items-center gap-2 rounded-md p-0.5 transition-opacity hover:opacity-80"
            data-testid="quiz-standalone-brand"
          >
            <OperonLogo
              :collapsed="true"
              :logo-size="22"
              :show-text="false"
              :theme="isDark ? 'dark' : 'light'"
              text="Quiz"
            />
            <span
              class="hidden text-sm font-semibold tracking-tight text-foreground sm:inline"
            >
              Quiz
            </span>
          </a>
          <Separator
            v-if="isStandalone"
            orientation="vertical"
            class="hidden h-4 sm:block"
          />
          <TabsList class="flex h-9 w-auto shrink-0 flex-nowrap items-center">
            <TabsTrigger
              value="library"
              class="h-7 shrink-0 justify-center gap-1.5 px-2.5 text-xs whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs data-[state=active]:ring-1 data-[state=active]:ring-border/60 sm:px-3 sm:text-sm"
            >
              <BookOpenCheck
                class="hidden size-3.5 shrink-0 sm:block"
                aria-hidden="true"
              />
              <span>{{ $t('quiz.tabLibrary') }}</span>
            </TabsTrigger>
            <TabsTrigger
              value="hub"
              class="h-7 shrink-0 justify-center gap-1.5 px-2.5 text-xs whitespace-nowrap data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs data-[state=active]:ring-1 data-[state=active]:ring-border/60 sm:px-3 sm:text-sm"
            >
              <CloudDownload
                class="hidden size-3.5 shrink-0 sm:block"
                aria-hidden="true"
              />
              <span>{{ $t('quiz.tabHub') }}</span>
            </TabsTrigger>
          </TabsList>
        </div>
      </template>

      <template #header-right>
        <ButtonGroup class="hidden shrink-0 sm:inline-flex">
          <Button
            size="sm"
            class="h-9 px-3"
            :variant="activeTab === 'hub' ? 'outline' : 'default'"
            :aria-label="$t('quiz.newQuiz')"
            :title="$t('quiz.newQuiz')"
            data-testid="quiz-create-trigger"
            @click="openCreate"
          >
            <Plus data-icon="inline-start" />
            <span>{{ $t('quiz.newQuiz') }}</span>
          </Button>
          <ButtonGroupSeparator
            :class="
              activeTab === 'hub' ? undefined : 'bg-primary-foreground/25'
            "
          />
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button
                size="icon"
                class="h-9 w-8"
                :variant="activeTab === 'hub' ? 'outline' : 'default'"
                :aria-label="$t('quiz.moreActions')"
                :title="$t('quiz.importBtn')"
                data-testid="quiz-create-menu-trigger"
              >
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-48">
              <DropdownMenuGroup>
                <DropdownMenuItem @select="openCreate">
                  <Plus />
                  <span>{{ $t('quiz.newQuiz') }}</span>
                </DropdownMenuItem>
                <DropdownMenuItem @select="importOpen = true">
                  <Upload />
                  <span>{{ $t('quiz.importBtn') }}</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </ButtonGroup>

        <Separator
          v-if="isStandalone"
          orientation="vertical"
          class="hidden h-4 sm:block"
        />

        <div
          v-if="isStandalone"
          class="hidden shrink-0 items-center gap-0.5 sm:inline-flex"
        >
          <OperonLanguageToggle
            :aria-label="$t('quiz.toggleLangLabel')"
            :model-value="preferences.app.locale"
            :options="languageOptions"
            :title="$t('quiz.toggleLangLabel')"
            class="h-9 shrink-0 px-2.5 text-muted-foreground hover:text-foreground"
            data-testid="quiz-lang-toggle"
            show-short-label
            trigger-size="sm"
            trigger-variant="ghost"
            @update:model-value="setLocale"
          />
          <OperonThemeToggleButton
            :aria-label="$t('quiz.toggleThemeLabel')"
            :model-value="isDark"
            :title="$t('quiz.toggleThemeLabel')"
            class="size-9 shrink-0 text-muted-foreground hover:text-foreground"
            data-testid="quiz-theme-toggle"
            size="icon"
            variant="ghost"
            @update:model-value="setThemeDark"
          />
          <Button
            variant="ghost"
            size="icon"
            class="size-9 shrink-0 text-muted-foreground hover:text-foreground"
            :aria-label="$t('quiz.guideButtonLabel')"
            :title="$t('quiz.guideButtonLabel')"
            data-testid="quiz-guide-trigger"
            @click="guideOpen = true"
          >
            <HelpCircle />
          </Button>
          <QuizNotificationBell />
          <OperonEcosystemSwitcher
            :apps="ecosystemApps"
            :aria-label="$t('quiz.ecosystemAria')"
            :current-badge-label="$t('quiz.ecosystemCurrent')"
            :footer-link="{
              label: $t('quiz.ecosystemPortfolio'),
              url: OPERON_PORTFOLIO_URL,
            }"
            :heading="$t('quiz.ecosystemHeading')"
            current-app-id="quiz"
            trigger-size="icon"
            trigger-variant="ghost"
          />
        </div>

        <Button
          v-else
          variant="ghost"
          size="icon"
          class="hidden size-9 shrink-0 text-muted-foreground hover:text-foreground sm:inline-flex"
          :aria-label="$t('quiz.guideButtonLabel')"
          :title="$t('quiz.guideButtonLabel')"
          data-testid="quiz-guide-trigger"
          @click="guideOpen = true"
        >
          <HelpCircle />
        </Button>

        <div class="shrink-0 sm:hidden">
          <QuizNotificationBell />
        </div>

        <Button
          size="icon"
          class="size-9 shrink-0 touch-manipulation sm:hidden"
          :variant="activeTab === 'hub' ? 'outline' : 'default'"
          :aria-label="$t('quiz.newQuiz')"
          :title="$t('quiz.newQuiz')"
          @click="openCreate"
        >
          <Plus />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="size-9 shrink-0 touch-manipulation sm:hidden"
              :aria-label="$t('quiz.moreActions')"
              :title="$t('quiz.moreActions')"
              data-testid="quiz-more-actions"
            >
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuGroup>
              <DropdownMenuItem @select="importOpen = true">
                <Upload />
                <span>{{ $t('quiz.importBtn') }}</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <template v-if="isStandalone">
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem @select="toggleTheme">
                  <Sun v-if="isDark" />
                  <MoonStar v-else />
                  <span>{{ $t('quiz.toggleThemeLabel') }}</span>
                </DropdownMenuItem>
                <DropdownMenuItem @select="toggleLocale">
                  <Languages />
                  <span>{{ $t('quiz.toggleLangLabel') }}</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem @select="guideOpen = true">
                  <HelpCircle />
                  <span>{{ $t('quiz.guideButtonLabel') }}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  v-if="canInstallApp"
                  @select="installPromptRef?.reopen()"
                >
                  <Download />
                  <span>{{ $t('quiz.installReopenBtn') }}</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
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
                    <ArrowUpRight class="text-muted-foreground" />
                  </a>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </template>
            <template v-else>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem @select="guideOpen = true">
                  <HelpCircle />
                  <span>{{ $t('quiz.guideButtonLabel') }}</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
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
          :active="activeTab === 'library'"
          @browse-hub="activeTab = 'hub'"
          @create="openCreate"
          @edit="openEdit"
          @import="importOpen = true"
          @notify="notify"
          @query-change="updateTabQuery('library', $event)"
        />
      </TabsContent>

      <TabsContent
        value="hub"
        class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <QuizHubPanel
          v-if="visitedTabs.hub"
          :active="activeTab === 'hub'"
          @browse-library="activeTab = 'library'"
          @notify="notify"
          @query-change="updateTabQuery('hub', $event)"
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
</template>
