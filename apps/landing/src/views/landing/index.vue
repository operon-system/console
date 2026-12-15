<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type { PreviewTabKey } from './components/ConsolePreview.vue';
import type { CopyStatus } from './components/QuickstartTerminal.vue';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { openWindow } from '@operon/utils';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  Separator,
} from '@operon-core/shadcn-ui';

import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Globe,
  Layers,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Terminal,
  Zap,
} from '@lucide/vue';

import { $t, loadLocaleMessages } from '#/locales';
import { copyToClipboard } from '#/utils/clipboard';
import {
  detectClientOs,
  getClientOsLabel,
  getPrioritizedOsList,
} from '#/utils/platform';
import { handleSpotlightMove } from '#/utils/spotlight';

import ConsolePreview from './components/ConsolePreview.vue';
import QuickstartTerminal from './components/QuickstartTerminal.vue';

defineOptions({ name: 'LandingPage' });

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

const clientOs = detectClientOs();

const { isDark } = usePreferences();
const activePreviewTab = ref<PreviewTabKey>('agent-browser');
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
  clientOs === 'windows' ? INSTALL_COMMANDS.windows : INSTALL_COMMANDS.unix,
);

const desktopCtaLabel = computed(() =>
  $t('landing.ctaDesktopOs', { os: getClientOsLabel(clientOs) }),
);

const prioritizedOsLinks = computed(() => getPrioritizedOsList(clientOs));

const heroCopyLabel = computed(() => {
  if (copyStatus.value === 'copied') {
    return $t('landing.ctaCopiedCli');
  }
  if (copyStatus.value === 'failed') {
    return $t('landing.ctaCopyFailed');
  }
  return $t('landing.ctaCopyCli');
});

const featureCards = computed(() => [
  {
    description: $t('landing.bento1Desc'),
    icon: Cpu,
    title: $t('landing.bento1Title'),
  },
  {
    description: $t('landing.bento2Desc'),
    icon: Layers,
    title: $t('landing.bento2Title'),
  },
  {
    description: $t('landing.bento3Desc'),
    icon: ShieldCheck,
    title: $t('landing.bento3Title'),
  },
]);

const faqItems = computed(() => [
  {
    answer: $t('landing.faq1A'),
    question: $t('landing.faq1Q'),
    value: 'faq-1',
  },
  {
    answer: $t('landing.faq2A'),
    question: $t('landing.faq2Q'),
    value: 'faq-2',
  },
  {
    answer: $t('landing.faq3A'),
    question: $t('landing.faq3Q'),
    value: 'faq-3',
  },
  {
    answer: $t('landing.faq4A'),
    question: $t('landing.faq4Q'),
    value: 'faq-4',
  },
  {
    answer: $t('landing.faq5A'),
    question: $t('landing.faq5Q'),
    value: 'faq-5',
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

function scrollToTarget(targetId: string, previewTab?: PreviewTabKey) {
  if (previewTab) {
    activePreviewTab.value = previewTab;
  }
  if (typeof document === 'undefined') {
    return;
  }
  document
    .querySelector(`#${targetId}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <a
          href="#"
          class="flex shrink-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
        >
          <img
            :src="logoSrc"
            alt="Operon"
            class="size-6 shrink-0 rounded-md object-contain"
          />
          <span>Operon</span>
        </a>

        <nav
          aria-label="Primary navigation"
          class="hidden items-center gap-1 md:flex"
        >
          <Button size="sm" variant="ghost" @click="scrollToTarget('features')">
            {{ $t('landing.navArchitecture') }}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            @click="scrollToTarget('showcase', 'vault')"
          >
            {{ $t('landing.navSecurity') }}
          </Button>
          <Button size="sm" variant="ghost" @click="scrollToTarget('faq')">
            {{ $t('landing.navFaq') }}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            @click="openWindow(DOCS_URL, { target: '_blank' })"
          >
            <span>{{ $t('landing.navDocs') }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
        </nav>

        <div class="flex items-center gap-2">
          <Button
            size="icon"
            variant="outline"
            :aria-label="$t('landing.themeToggleAria')"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" />
            <Moon v-else />
          </Button>

          <Select
            :model-value="currentLocale"
            @update:model-value="handleLocaleChange"
          >
            <SelectTrigger
              :aria-label="$t('landing.localeLabel')"
              class="h-8 w-[76px] gap-1.5 text-xs font-medium"
            >
              <Globe class="size-3.5 shrink-0 text-muted-foreground" />
              <span>{{
                currentLocale === 'vi-VN'
                  ? $t('landing.localeViCode')
                  : $t('landing.localeEnCode')
              }}</span>
            </SelectTrigger>
            <SelectContent align="end">
              <SelectGroup>
                <SelectItem value="en-US">
                  {{ $t('landing.localeEn') }}
                </SelectItem>
                <SelectItem value="vi-VN">
                  {{ $t('landing.localeVi') }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Separator
            orientation="vertical"
            class="hidden h-4 sm:inline-block"
          />

          <Button size="sm" @click="scrollToTarget('quickstart-cli')">
            <Download data-icon="inline-start" />
            <span>{{ $t('landing.navGetOperon') }}</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button
                size="icon"
                variant="outline"
                :aria-label="$t('landing.navMenuAria')"
                class="md:hidden"
              >
                <Menu />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem @click="scrollToTarget('features')">
                  {{ $t('landing.navArchitecture') }}
                </DropdownMenuItem>
                <DropdownMenuItem @click="scrollToTarget('showcase', 'vault')">
                  {{ $t('landing.navSecurity') }}
                </DropdownMenuItem>
                <DropdownMenuItem @click="scrollToTarget('faq')">
                  {{ $t('landing.navFaq') }}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  @click="openWindow(DOCS_URL, { target: '_blank' })"
                >
                  {{ $t('landing.navDocs') }}
                </DropdownMenuItem>
                <DropdownMenuItem
                  @click="openWindow(RELEASES_URL, { target: '_blank' })"
                >
                  {{ $t('landing.navReleases') }}
                </DropdownMenuItem>
                <DropdownMenuItem
                  @click="openWindow(GITHUB_URL, { target: '_blank' })"
                >
                  {{ $t('landing.navGithub') }}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>

    <main
      class="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-16 px-4 py-10 sm:gap-20 sm:px-6 sm:py-16"
    >
      <section
        id="hero"
        data-section="hero"
        class="mx-auto flex max-w-3xl flex-col items-center gap-6 py-4 text-center sm:py-8"
      >
        <Badge variant="outline" class="gap-1.5">
          <Zap class="size-3.5 text-primary" />
          <span>{{ $t('landing.heroBadge') }}</span>
        </Badge>

        <h1
          class="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.1]"
        >
          {{ $t('landing.heroTitle') }}
        </h1>

        <p
          class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base"
        >
          {{ $t('landing.heroSubtitle') }}
        </p>

        <div class="flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" @click="copyInstallCommand()">
            <Check v-if="copyStatus === 'copied'" data-icon="inline-start" />
            <AlertCircle
              v-else-if="copyStatus === 'failed'"
              data-icon="inline-start"
            />
            <Copy v-else data-icon="inline-start" />
            <span>{{ heroCopyLabel }}</span>
          </Button>

          <Button size="lg" variant="outline" @click="consoleDialogOpen = true">
            <span>{{ $t('landing.ctaOpenLocal') }}</span>
            <ArrowUpRight data-icon="inline-end" />
          </Button>

          <Button
            size="lg"
            variant="ghost"
            @click="openWindow(RELEASES_URL, { target: '_blank' })"
          >
            <Download data-icon="inline-start" />
            <span>{{ desktopCtaLabel }}</span>
          </Button>
        </div>
      </section>

      <section
        id="quickstart"
        data-section="quickstart"
        class="mx-auto w-full max-w-3xl scroll-mt-20"
      >
        <QuickstartTerminal
          :client-os="clientOs"
          :commands="INSTALL_COMMANDS"
          :copy-status="copyStatus"
          @copy="copyInstallCommand"
        />
      </section>

      <ConsolePreview v-model:active-tab="activePreviewTab" />

      <section
        id="features"
        data-section="features"
        class="flex scroll-mt-20 flex-col gap-6"
      >
        <div class="flex flex-col gap-2">
          <Badge variant="outline" class="w-fit">
            {{ $t('landing.bentoBadge') }}
          </Badge>
          <h2
            class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            {{ $t('landing.bentoTitle') }}
          </h2>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card
            v-for="card in featureCards"
            :key="card.title"
            class="landing-spotlight-card"
            @mousemove="handleSpotlightMove"
          >
            <CardHeader class="gap-3">
              <div
                class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
              >
                <component :is="card.icon" class="size-4" />
              </div>
              <CardTitle class="text-sm font-semibold">
                {{ card.title }}
              </CardTitle>
              <CardDescription class="text-xs leading-relaxed">
                {{ card.description }}
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      <section
        id="faq"
        data-section="faq"
        class="flex scroll-mt-20 flex-col gap-6"
      >
        <div class="flex flex-col gap-2">
          <Badge variant="outline" class="w-fit">
            {{ $t('landing.faqBadge') }}
          </Badge>
          <h2
            class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            {{ $t('landing.faqTitle') }}
          </h2>
        </div>

        <Accordion type="single" collapsible class="w-full">
          <AccordionItem
            v-for="faq in faqItems"
            :key="faq.value"
            :value="faq.value"
          >
            <AccordionTrigger class="text-left text-sm font-medium">
              {{ faq.question }}
            </AccordionTrigger>
            <AccordionContent
              class="text-xs leading-relaxed text-muted-foreground"
            >
              {{ faq.answer }}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>
    </main>

    <Separator />

    <footer id="footer" data-section="footer">
      <div
        class="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-3 px-4 py-5 text-ui-caption text-muted-foreground sm:flex-row sm:items-center sm:px-6"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium text-foreground">Operon</span>
          <span class="hidden text-border sm:inline">·</span>
          <span>{{ $t('landing.footerNote') }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            @click="openWindow(RELEASES_URL, { target: '_blank' })"
          >
            <span>{{ prioritizedOsLinks }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            @click="openWindow(DOCS_URL, { target: '_blank' })"
          >
            <span>{{ $t('landing.navDocs') }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            @click="openWindow(GITHUB_URL, { target: '_blank' })"
          >
            <span>{{ $t('landing.navGithub') }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            @click="openWindow(RELEASES_URL, { target: '_blank' })"
          >
            <span>{{ $t('landing.navReleases') }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </footer>

    <Dialog v-model:open="consoleDialogOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{{ $t('landing.consoleDialogTitle') }}</DialogTitle>
          <DialogDescription>
            {{ $t('landing.consoleDialogDesc') }}
          </DialogDescription>
        </DialogHeader>

        <div class="flex flex-col gap-3 text-xs text-muted-foreground">
          <p>{{ $t('landing.consoleDialogStep1') }}</p>
          <div
            class="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 font-mono text-foreground"
          >
            <div class="flex items-center gap-2">
              <Terminal class="size-3.5 text-primary" />
              <code>$ {{ LOCAL_CONSOLE_CMD }}</code>
            </div>
            <Button
              size="sm"
              variant="ghost"
              :aria-label="$t('landing.copyAria')"
              @click="copyLocalConsoleCommand"
            >
              <Check v-if="consoleCmdCopied" data-icon="inline-start" />
              <Copy v-else data-icon="inline-start" />
              <span>{{
                consoleCmdCopied
                  ? $t('landing.copiedLabel')
                  : $t('landing.copyLabel')
              }}</span>
            </Button>
          </div>
          <p>{{ $t('landing.consoleDialogStep2') }}</p>
          <p class="rounded-md bg-muted/40 px-3 py-2">
            {{ $t('landing.consoleDialogDockerNote') }}
          </p>
        </div>

        <DialogFooter class="gap-2 sm:gap-0">
          <Button variant="outline" @click="consoleDialogOpen = false">
            {{ $t('landing.consoleDialogCancel') }}
          </Button>
          <Button @click="openLocalConsolePage">
            <span>{{ $t('landing.consoleDialogConfirm') }}</span>
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
