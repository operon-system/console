<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { preferences, usePreferences } from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';
import { openWindow } from '@operon/utils';

import {
  Badge,
  Button,
  Card,
  CardContent,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Globe,
  ListTodo,
  ShieldCheck,
  Terminal,
  Zap,
} from '@lucide/vue';

import { useClipboard } from '#/composables';
import { $t } from '#/locales';
import {
  clearWelcomeRedirect,
  resolveWelcomeRedirect,
  setShowWelcomeOnStartup,
} from '#/utils/welcome';

defineOptions({ name: 'Welcome' });

const DOCS_URL = 'https://docs.tuquet.com';
const GITHUB_URL = 'https://github.com/operon-system/operon';
const RELEASES_URL = 'https://github.com/operon-system/operon/releases';
const RELEASE_BASE = `${GITHUB_URL}/releases/latest/download`;

const INSTALL_COMMANDS = {
  unix: `curl -fsSL ${RELEASE_BASE}/install.sh | sh`,
  windows: `irm ${RELEASE_BASE}/install.ps1 | iex`,
} as const;

const isWindowsHost =
  typeof navigator !== 'undefined' &&
  navigator.userAgent.toLowerCase().includes('windows');

const installTab = ref<'unix' | 'windows'>(isWindowsHost ? 'windows' : 'unix');

const route = useRoute();
const router = useRouter();
const { isDark } = usePreferences();
const { copyToClipboard, isCopied } = useClipboard();
const accessStore = useAccessStore();
const userStore = useUserStore();

const isSignedIn = computed(() => Boolean(accessStore.accessToken));
const accountLabel = computed(
  () =>
    userStore.userInfo?.realName ||
    userStore.userInfo?.username ||
    $t('page.welcome.accountFallback'),
);
const logoSrc = computed(() =>
  isDark.value ? preferences.logo.sourceDark : preferences.logo.source,
);
const targetRedirectPath = computed(() =>
  resolveWelcomeRedirect(route.query.redirect, DEFAULT_HOME_PATH),
);
const activeInstallCommand = computed(() => INSTALL_COMMANDS[installTab.value]);

const proofItems = computed(() => [
  $t('page.welcome.proof1'),
  $t('page.welcome.proof2'),
  $t('page.welcome.proof3'),
]);

const architectureFlow = computed(() => [
  {
    description: $t('page.welcome.flow1Desc'),
    icon: Bot,
    tag: $t('page.welcome.flow1Tag'),
    title: $t('page.welcome.flow1Title'),
  },
  {
    description: $t('page.welcome.flow2Desc'),
    icon: Cpu,
    tag: $t('page.welcome.flow2Tag'),
    title: $t('page.welcome.flow2Title'),
  },
  {
    description: $t('page.welcome.flow3Desc'),
    icon: Globe,
    tag: $t('page.welcome.flow3Tag'),
    title: $t('page.welcome.flow3Title'),
  },
]);

const capabilities = computed(() => [
  {
    description: $t('page.welcome.cap1Desc'),
    icon: Bot,
    title: $t('page.welcome.cap1Title'),
  },
  {
    description: $t('page.welcome.cap2Desc'),
    icon: Terminal,
    title: $t('page.welcome.cap2Title'),
  },
  {
    description: $t('page.welcome.cap3Desc'),
    icon: Cpu,
    title: $t('page.welcome.cap3Title'),
  },
  {
    description: $t('page.welcome.cap4Desc'),
    icon: Globe,
    title: $t('page.welcome.cap4Title'),
  },
  {
    description: $t('page.welcome.cap5Desc'),
    icon: ListTodo,
    title: $t('page.welcome.cap5Title'),
  },
  {
    description: $t('page.welcome.cap6Desc'),
    icon: ShieldCheck,
    title: $t('page.welcome.cap6Title'),
  },
]);

function openConsole() {
  setShowWelcomeOnStartup(false);
  const target = targetRedirectPath.value;
  clearWelcomeRedirect();
  void router.replace(target);
}
</script>

<template>
  <div
    class="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-background text-foreground"
  >
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_75%_60%_at_50%_-15%,hsl(var(--primary)/0.14),transparent_70%)]"
    ></div>

    <header
      class="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md"
    >
      <div
        class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <div class="flex items-center gap-2.5">
          <img
            :src="logoSrc"
            alt="Operon"
            class="size-6 shrink-0 rounded-md object-contain"
          />
          <span class="text-sm font-semibold tracking-tight text-foreground">
            {{ preferences.app.name || 'Operon' }}
          </span>
          <Badge
            variant="secondary"
            class="hidden rounded-full px-2 py-0 text-[11px] font-normal sm:inline-flex"
          >
            {{ $t('page.welcome.navBadge') }}
          </Badge>
        </div>

        <div class="flex items-center gap-2 sm:gap-3">
          <Button
            size="sm"
            variant="ghost"
            class="hidden h-8 text-muted-foreground hover:text-foreground sm:inline-flex"
            @click="openWindow(DOCS_URL, { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerDocs') }}</span>
            <ExternalLink class="size-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            class="hidden h-8 text-muted-foreground hover:text-foreground sm:inline-flex"
            @click="openWindow(GITHUB_URL, { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerGithub') }}</span>
            <ExternalLink class="size-3.5" />
          </Button>

          <span
            v-if="isSignedIn"
            class="px-2 text-xs font-medium text-muted-foreground"
          >
            {{ accountLabel }}
          </span>
          <Button
            v-else
            size="sm"
            variant="outline"
            class="h-8 shadow-none"
            @click="openConsole"
          >
            <span>{{ $t('page.welcome.openConsole') }}</span>
            <ArrowRight data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </header>

    <main
      class="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-16 px-4 py-10 sm:gap-20 sm:px-6 sm:py-16"
    >
      <section class="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div class="flex flex-col items-start text-left lg:col-span-7">
          <Badge
            variant="outline"
            class="mb-5 gap-1.5 rounded-full border-border/80 bg-card/80 px-3 py-1 font-normal text-muted-foreground"
          >
            <Zap class="size-3.5 text-primary" />
            <span>{{ $t('page.welcome.heroBadge') }}</span>
          </Badge>

          <h1
            class="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]"
          >
            {{ $t('page.welcome.heroTitle') }}
          </h1>

          <p
            class="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base"
          >
            {{ $t('page.welcome.heroSubtitle') }}
          </p>

          <div class="mt-8 flex flex-wrap items-center gap-3">
            <Button size="lg" @click="openConsole">
              <span>{{
                isSignedIn
                  ? $t('page.welcome.continueToConsole')
                  : $t('page.welcome.openConsole')
              }}</span>
              <ArrowRight data-icon="inline-end" />
            </Button>

            <Button
              size="lg"
              variant="outline"
              class="shadow-none"
              @click="openWindow(DOCS_URL, { target: '_blank' })"
            >
              <span>{{ $t('page.welcome.readDocs') }}</span>
              <ExternalLink class="size-4" />
            </Button>
          </div>

          <div
            class="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
          >
            <div
              v-for="proof in proofItems"
              :key="proof"
              class="flex items-center gap-1.5"
            >
              <span class="size-1.5 rounded-full bg-primary/80"></span>
              <span>{{ proof }}</span>
            </div>
          </div>
        </div>

        <Card
          class="border-border/70 bg-card/85 shadow-sm backdrop-blur-sm lg:col-span-5"
        >
          <CardContent class="flex flex-col gap-4 p-5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <div class="flex items-center gap-1.5">
                  <span class="size-2.5 rounded-full bg-border"></span>
                  <span class="size-2.5 rounded-full bg-border"></span>
                  <span class="size-2.5 rounded-full bg-border"></span>
                </div>
                <span class="text-xs font-medium text-muted-foreground">
                  {{ $t('page.welcome.terminalTitle') }}
                </span>
              </div>

              <Button
                size="icon-xs"
                variant="ghost"
                :aria-label="$t('page.welcome.copyCommand')"
                class="text-muted-foreground hover:text-foreground"
                @click="
                  copyToClipboard(
                    activeInstallCommand,
                    'welcome-install-command',
                  )
                "
              >
                <Check
                  v-if="isCopied('welcome-install-command')"
                  class="size-3.5 text-primary"
                />
                <Copy v-else class="size-3.5" />
              </Button>
            </div>

            <Tabs v-model="installTab" class="w-full">
              <TabsList class="grid w-full grid-cols-2">
                <TabsTrigger value="windows">
                  {{ $t('page.welcome.tabWindows') }}
                </TabsTrigger>
                <TabsTrigger value="unix">
                  {{ $t('page.welcome.tabUnix') }}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="windows" class="mt-3">
                <div
                  class="overflow-x-auto rounded-lg border border-border/60 bg-muted/45 p-3 font-mono text-xs leading-relaxed text-foreground"
                >
                  <code>{{ INSTALL_COMMANDS.windows }}</code>
                </div>
              </TabsContent>

              <TabsContent value="unix" class="mt-3">
                <div
                  class="overflow-x-auto rounded-lg border border-border/60 bg-muted/45 p-3 font-mono text-xs leading-relaxed text-foreground"
                >
                  <code>{{ INSTALL_COMMANDS.unix }}</code>
                </div>
              </TabsContent>
            </Tabs>

            <div
              class="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-muted/25 p-3.5 font-mono text-xs leading-relaxed"
            >
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="text-foreground">$ opn gateway start</span>
                <span class="text-[11px] text-muted-foreground">
                  # {{ $t('page.welcome.terminalLine1Comment') }}
                </span>
              </div>
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="text-foreground">$ opn mcp</span>
                <span class="text-[11px] text-muted-foreground">
                  # {{ $t('page.welcome.terminalLine2Comment') }}
                </span>
              </div>
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="text-foreground">$ opn browser launch work</span>
                <span class="text-[11px] text-muted-foreground">
                  # {{ $t('page.welcome.terminalLine3Comment') }}
                </span>
              </div>
            </div>

            <p class="text-xs text-muted-foreground">
              {{ $t('page.welcome.terminalFootnote') }}
            </p>
          </CardContent>
        </Card>
      </section>

      <section class="flex flex-col gap-5">
        <div class="flex flex-col gap-1.5">
          <h2
            class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
          >
            {{ $t('page.welcome.flowHeading') }}
          </h2>
          <p class="max-w-2xl text-sm text-muted-foreground">
            {{ $t('page.welcome.flowSubheading') }}
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card
            v-for="step in architectureFlow"
            :key="step.tag"
            class="border-border/60 bg-card/60 shadow-none"
          >
            <CardContent class="flex flex-col gap-3 p-5">
              <div class="flex items-center justify-between gap-2">
                <span
                  class="font-mono text-[11px] font-medium uppercase tracking-wider text-primary"
                >
                  {{ step.tag }}
                </span>
                <div
                  class="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary"
                >
                  <component :is="step.icon" class="size-4" />
                </div>
              </div>
              <div class="flex flex-col gap-1.5">
                <h3 class="text-sm font-semibold text-foreground">
                  {{ step.title }}
                </h3>
                <p class="text-xs leading-relaxed text-muted-foreground">
                  {{ step.description }}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section class="flex flex-col gap-5">
        <div class="flex flex-col gap-1.5">
          <h2
            class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
          >
            {{ $t('page.welcome.gridHeading') }}
          </h2>
          <p class="max-w-2xl text-sm text-muted-foreground">
            {{ $t('page.welcome.gridSubheading') }}
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card
            v-for="item in capabilities"
            :key="item.title"
            class="border-border/60 bg-card/60 shadow-none transition-colors hover:border-border"
          >
            <CardContent class="flex flex-col gap-3 p-5">
              <div
                class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
              >
                <component :is="item.icon" class="size-4" />
              </div>
              <div class="flex flex-col gap-1.5">
                <h3 class="text-sm font-semibold text-foreground">
                  {{ item.title }}
                </h3>
                <p class="text-xs leading-relaxed text-muted-foreground">
                  {{ item.description }}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </main>

    <footer class="border-t border-border/60">
      <div
        class="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-3 px-4 py-5 text-ui-caption text-muted-foreground sm:flex-row sm:items-center sm:px-6"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium text-foreground">
            {{ preferences.app.name || 'Operon' }}
          </span>
          <span class="hidden text-border sm:inline">·</span>
          <span>{{ $t('page.welcome.footerTagline') }}</span>
        </div>

        <div class="flex items-center gap-4">
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(DOCS_URL, { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerDocs') }}</span>
            <ExternalLink class="size-3" />
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(GITHUB_URL, { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerGithub') }}</span>
            <ExternalLink class="size-3" />
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(RELEASES_URL, { target: '_blank' })"
          >
            <span>{{ $t('page.welcome.footerReleases') }}</span>
            <ExternalLink class="size-3" />
          </button>
        </div>
      </div>
    </footer>
  </div>
</template>
