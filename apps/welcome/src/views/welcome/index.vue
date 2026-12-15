<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type { CopyStatus } from './components/QuickstartTerminal.vue';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { openWindow } from '@operon/utils';

import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@operon-core/shadcn-ui';

import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Globe,
  Layers,
  LockKeyhole,
  Moon,
  ShieldCheck,
  Sun,
  Terminal,
  Zap,
} from '@lucide/vue';

import { $t, loadLocaleMessages } from '#/locales';
import { copyToClipboard } from '#/utils/clipboard';

import ConsolePreview from './components/ConsolePreview.vue';
import QuickstartTerminal from './components/QuickstartTerminal.vue';

defineOptions({ name: 'WelcomeLanding' });

const DOCS_URL = 'https://docs.tuquet.com';
const GITHUB_URL = 'https://github.com/operon-system/operon';
const RELEASES_URL = 'https://github.com/operon-system/operon/releases';
const LOCAL_CONSOLE_URL = 'http://localhost:5320';
const LOCAL_CONSOLE_CMD = 'opn web';
const RELEASE_DOWNLOAD_BASE = `${GITHUB_URL}/releases/latest/download`;

const INSTALL_COMMANDS = {
  unix: `curl -fsSL ${RELEASE_DOWNLOAD_BASE}/install.sh | sh`,
  windows: `irm ${RELEASE_DOWNLOAD_BASE}/install.ps1 | iex`,
} as const;

const isWindowsHost =
  typeof navigator !== 'undefined' &&
  navigator.userAgent.toLowerCase().includes('windows');

const { isDark } = usePreferences();
const copyStatus = ref<CopyStatus>('idle');
const consoleDialogOpen = ref(false);
const consoleCmdCopied = ref(false);
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;
let dialogCopyTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
  if (dialogCopyTimer) {
    clearTimeout(dialogCopyTimer);
  }
});

const currentLocale = computed<SupportedLanguagesType>(() =>
  preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US',
);

const logoSrc = computed(() =>
  isDark.value
    ? preferences.logo.sourceDark || '/logo.svg'
    : preferences.logo.source || '/logo.svg',
);

const primaryInstallCommand = computed(() =>
  isWindowsHost ? INSTALL_COMMANDS.windows : INSTALL_COMMANDS.unix,
);

const heroCopyLabel = computed(() => {
  if (copyStatus.value === 'copied') {
    return $t('welcome.ctaCopiedCli');
  }
  if (copyStatus.value === 'failed') {
    return $t('welcome.ctaCopyFailed');
  }
  return $t('welcome.ctaCopyCli');
});

const proofItems = computed(() => [
  $t('welcome.proof1'),
  $t('welcome.proof2'),
  $t('welcome.proof3'),
]);

const bentoCards = computed(() => [
  {
    badge: $t('welcome.bento1Badge'),
    description: $t('welcome.bento1Desc'),
    featured: true,
    icon: ShieldCheck,
    title: $t('welcome.bento1Title'),
  },
  {
    badge: $t('welcome.bento2Badge'),
    description: $t('welcome.bento2Desc'),
    featured: true,
    icon: Bot,
    title: $t('welcome.bento2Title'),
  },
  {
    badge: undefined,
    description: $t('welcome.bento3Desc'),
    featured: false,
    icon: Globe,
    title: $t('welcome.bento3Title'),
  },
  {
    badge: undefined,
    description: $t('welcome.bento4Desc'),
    featured: false,
    icon: LockKeyhole,
    title: $t('welcome.bento4Title'),
  },
  {
    badge: undefined,
    description: $t('welcome.bento5Desc'),
    featured: false,
    icon: Cpu,
    title: $t('welcome.bento5Title'),
  },
  {
    badge: undefined,
    description: $t('welcome.bento6Desc'),
    featured: false,
    icon: Layers,
    title: $t('welcome.bento6Title'),
  },
]);

async function copyInstallCommand(
  command: string = primaryInstallCommand.value,
) {
  const ok = await copyToClipboard(command);
  copyStatus.value = ok ? 'copied' : 'failed';
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
  copyResetTimer = setTimeout(() => {
    copyStatus.value = 'idle';
  }, 2200);
}

async function copyLocalConsoleCommand() {
  const ok = await copyToClipboard(LOCAL_CONSOLE_CMD);
  if (!ok) {
    return;
  }
  consoleCmdCopied.value = true;
  if (dialogCopyTimer) {
    clearTimeout(dialogCopyTimer);
  }
  dialogCopyTimer = setTimeout(() => {
    consoleCmdCopied.value = false;
  }, 2000);
}

function toggleTheme() {
  updatePreferences({
    theme: {
      mode: isDark.value ? 'light' : 'dark',
    },
  });
}

function openLocalConsolePage() {
  consoleDialogOpen.value = false;
  openWindow(LOCAL_CONSOLE_URL, { target: '_blank' });
}

async function handleLocaleChange(value: unknown) {
  const nextLocale: SupportedLanguagesType =
    value === 'vi-VN' ? 'vi-VN' : 'en-US';
  updatePreferences({
    app: {
      locale: nextLocale,
    },
  });
  await loadLocaleMessages(nextLocale);
}

function handleSpotlightMove(event: MouseEvent) {
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  const rect = target.getBoundingClientRect();
  target.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
  target.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
}
</script>

<template>
  <div
    class="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-background text-foreground"
  >
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(ellipse_75%_60%_at_50%_-15%,hsl(var(--primary)/0.14),transparent_70%)]"
    ></div>

    <header
      class="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md"
    >
      <div
        class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6"
      >
        <div class="flex items-center gap-2.5">
          <img
            :src="logoSrc"
            alt="Operon"
            class="size-6 shrink-0 rounded-md object-contain"
          />
          <span class="text-sm font-semibold tracking-tight text-foreground">
            Operon
          </span>
          <Badge
            variant="secondary"
            class="hidden rounded-full px-2 py-0 text-[11px] font-normal sm:inline-flex"
          >
            {{ $t('welcome.navBadge') }}
          </Badge>
        </div>

        <div class="flex items-center gap-1.5 sm:gap-2.5">
          <Button
            size="sm"
            variant="ghost"
            class="hidden h-8 text-muted-foreground hover:text-foreground md:inline-flex"
            @click="openWindow(DOCS_URL, { target: '_blank' })"
          >
            <span>{{ $t('welcome.navDocs') }}</span>
            <ExternalLink class="size-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            class="hidden h-8 text-muted-foreground hover:text-foreground md:inline-flex"
            @click="openWindow(GITHUB_URL, { target: '_blank' })"
          >
            <span>{{ $t('welcome.navGithub') }}</span>
            <ExternalLink class="size-3.5" />
          </Button>

          <Button
            size="icon"
            variant="outline"
            :aria-label="$t('welcome.themeToggleAria')"
            class="size-8 border-border/70 bg-card/60 shadow-none"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="size-3.5" />
            <Moon v-else class="size-3.5" />
          </Button>

          <Select
            :model-value="currentLocale"
            @update:model-value="handleLocaleChange"
          >
            <SelectTrigger
              :aria-label="$t('welcome.localeLabel')"
              class="h-8 w-[76px] gap-1.5 border-border/70 bg-card/60 px-2.5 text-xs font-medium shadow-none"
            >
              <Globe class="size-3.5 shrink-0 text-muted-foreground" />
              <span>{{
                currentLocale === 'vi-VN'
                  ? $t('welcome.localeViCode')
                  : $t('welcome.localeEnCode')
              }}</span>
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="en-US">
                {{ $t('welcome.localeEn') }}
              </SelectItem>
              <SelectItem value="vi-VN">
                {{ $t('welcome.localeVi') }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Button
            size="sm"
            variant="outline"
            class="h-8 gap-1 shadow-none"
            @click="consoleDialogOpen = true"
          >
            <span>{{ $t('welcome.navOpenLocal') }}</span>
            <ArrowUpRight class="size-3.5" />
          </Button>
        </div>
      </div>
    </header>

    <main
      class="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-16 px-4 py-10 sm:gap-24 sm:px-6 sm:py-16"
    >
      <section class="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div class="flex flex-col items-start text-left lg:col-span-6">
          <Badge
            variant="outline"
            class="mb-5 gap-1.5 rounded-full border-border/80 bg-card/80 px-3 py-1 font-normal text-muted-foreground"
          >
            <Zap class="size-3.5 text-primary" />
            <span>{{ $t('welcome.heroBadge') }}</span>
          </Badge>

          <h1
            class="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.1]"
          >
            {{ $t('welcome.heroTitle') }}
          </h1>

          <p
            class="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base"
          >
            {{ $t('welcome.heroSubtitle') }}
          </p>

          <div class="mt-8 flex flex-wrap items-center gap-3">
            <Button size="lg" class="gap-2" @click="copyInstallCommand()">
              <Check v-if="copyStatus === 'copied'" class="size-4" />
              <AlertCircle v-else-if="copyStatus === 'failed'" class="size-4" />
              <Copy v-else class="size-4" />
              <span>{{ heroCopyLabel }}</span>
            </Button>

            <Button
              size="lg"
              variant="outline"
              class="gap-1.5 shadow-none"
              @click="consoleDialogOpen = true"
            >
              <span>{{ $t('welcome.ctaOpenLocal') }}</span>
              <ArrowUpRight class="size-4" />
            </Button>

            <Button
              size="lg"
              variant="ghost"
              class="gap-1.5 text-muted-foreground hover:text-foreground"
              @click="openWindow(RELEASES_URL, { target: '_blank' })"
            >
              <Download class="size-4" />
              <span>{{ $t('welcome.ctaDesktop') }}</span>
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

        <div class="lg:col-span-6">
          <QuickstartTerminal
            :commands="INSTALL_COMMANDS"
            :copy-status="copyStatus"
            @copy="copyInstallCommand"
          />
        </div>
      </section>

      <ConsolePreview />

      <section class="flex flex-col gap-6">
        <div class="flex flex-col gap-2">
          <Badge
            variant="outline"
            class="w-fit rounded-full border-border/80 bg-card/70 px-3 py-0.5 font-normal text-muted-foreground"
          >
            {{ $t('welcome.bentoBadge') }}
          </Badge>
          <h2
            class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            {{ $t('welcome.bentoTitle') }}
          </h2>
          <p class="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {{ $t('welcome.bentoSubtitle') }}
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card
            v-for="card in bentoCards"
            :key="card.title"
            class="welcome-spotlight-card border-border/60 bg-card/65 shadow-none transition-colors hover:border-border"
            :class="[
              card.featured ? 'md:col-span-1 lg:col-span-2' : 'col-span-1',
            ]"
            @mousemove="handleSpotlightMove"
          >
            <CardContent class="flex h-full flex-col gap-4 p-5 sm:p-6">
              <div class="flex items-center justify-between gap-2">
                <div
                  class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                >
                  <component :is="card.icon" class="size-4" />
                </div>
                <Badge
                  v-if="card.badge"
                  variant="secondary"
                  class="text-[11px] font-normal"
                >
                  {{ card.badge }}
                </Badge>
              </div>
              <div class="flex flex-col gap-1.5">
                <h3 class="text-sm font-semibold text-foreground">
                  {{ card.title }}
                </h3>
                <p class="text-xs leading-relaxed text-muted-foreground">
                  {{ card.description }}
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
          <span class="font-medium text-foreground">Operon</span>
          <span class="hidden text-border sm:inline">·</span>
          <span>{{ $t('welcome.footerNote') }}</span>
        </div>

        <div class="flex items-center gap-4">
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(DOCS_URL, { target: '_blank' })"
          >
            <span>{{ $t('welcome.navDocs') }}</span>
            <ExternalLink class="size-3" />
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(GITHUB_URL, { target: '_blank' })"
          >
            <span>{{ $t('welcome.navGithub') }}</span>
            <ExternalLink class="size-3" />
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            @click="openWindow(RELEASES_URL, { target: '_blank' })"
          >
            <span>{{ $t('welcome.navReleases') }}</span>
            <ExternalLink class="size-3" />
          </button>
        </div>
      </div>
    </footer>

    <Dialog v-model:open="consoleDialogOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{{ $t('welcome.consoleDialogTitle') }}</DialogTitle>
          <DialogDescription>
            {{ $t('welcome.consoleDialogDesc') }}
          </DialogDescription>
        </DialogHeader>

        <div class="flex flex-col gap-3 text-xs text-muted-foreground">
          <p>{{ $t('welcome.consoleDialogStep1') }}</p>
          <div
            class="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/40 px-3 py-2 font-mono text-foreground"
          >
            <div class="flex items-center gap-2">
              <Terminal class="size-3.5 text-primary" />
              <code>$ {{ LOCAL_CONSOLE_CMD }}</code>
            </div>
            <Button
              size="sm"
              variant="ghost"
              :aria-label="$t('welcome.copyAria')"
              class="h-7 gap-1 px-2 text-xs"
              @click="copyLocalConsoleCommand"
            >
              <Check v-if="consoleCmdCopied" class="size-3 text-primary" />
              <Copy v-else class="size-3" />
              <span>{{
                consoleCmdCopied
                  ? $t('welcome.copiedLabel')
                  : $t('welcome.copyLabel')
              }}</span>
            </Button>
          </div>
          <p>{{ $t('welcome.consoleDialogStep2') }}</p>
          <p class="rounded-md bg-muted/30 px-3 py-2">
            {{ $t('welcome.consoleDialogDockerNote') }}
          </p>
        </div>

        <DialogFooter class="gap-2 sm:gap-0">
          <Button variant="outline" @click="consoleDialogOpen = false">
            {{ $t('welcome.consoleDialogCancel') }}
          </Button>
          <Button class="gap-1.5" @click="openLocalConsolePage">
            <span>{{ $t('welcome.consoleDialogConfirm') }}</span>
            <ArrowUpRight class="size-4" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
