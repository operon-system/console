<script lang="ts" setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { preferences, usePreferences } from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';
import { openWindow } from '@operon/utils';

import { Badge, Button, Card, CardContent } from '@operon-core/shadcn-ui';

import {
  ArrowRight,
  ExternalLink,
  Globe,
  Layers,
  ListTodo,
  LogIn,
  ShieldCheck,
} from '@lucide/vue';

import { $t } from '#/locales';
import {
  clearWelcomeRedirect,
  resolveWelcomeRedirect,
  setShowWelcomeOnStartup,
} from '#/utils/welcome';

defineOptions({ name: 'Welcome' });

const RELEASES_URL = 'https://github.com/operon-system/operon/releases';
const DOCS_URL = 'https://docs.operon.com';

const route = useRoute();
const router = useRouter();
const { isDark } = usePreferences();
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

const capabilities = computed(() => [
  {
    description: $t('page.welcome.suite1Desc'),
    icon: Layers,
    title: $t('page.welcome.suite1Title'),
  },
  {
    description: $t('page.welcome.suite2Desc'),
    icon: ListTodo,
    title: $t('page.welcome.suite2Title'),
  },
  {
    description: $t('page.welcome.suite3Desc'),
    icon: Globe,
    title: $t('page.welcome.suite3Title'),
  },
  {
    description: $t('page.welcome.suite4Desc'),
    icon: ShieldCheck,
    title: $t('page.welcome.suite4Title'),
  },
]);

function openConsole() {
  setShowWelcomeOnStartup(false);
  const target = targetRedirectPath.value;
  clearWelcomeRedirect();
  void router.replace(target);
}

function openSignIn() {
  setShowWelcomeOnStartup(false);
  void router.push('/auth/login');
}
</script>

<template>
  <div class="flex min-h-dvh w-full flex-col bg-background text-foreground">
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
          <span class="text-sm font-medium tracking-tight text-foreground">
            {{ preferences.app.name || 'Operon' }}
          </span>
        </div>

        <span
          v-if="isSignedIn"
          class="text-xs font-medium text-muted-foreground"
        >
          {{ accountLabel }}
        </span>
        <Button
          v-else
          size="sm"
          variant="outline"
          class="h-8 gap-1.5 shadow-none"
          @click="openSignIn"
        >
          <LogIn class="size-3.5" />
          <span>{{ $t('page.welcome.signIn') }}</span>
        </Button>
      </div>
    </header>

    <main
      class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-14 px-4 py-12 sm:px-6 sm:py-16"
    >
      <section class="mx-auto flex max-w-2xl flex-col items-center text-center">
        <Badge
          variant="outline"
          class="mb-5 rounded-full border-border/80 bg-card px-3 py-1 font-normal text-muted-foreground"
        >
          {{ $t('page.welcome.heroBadge') }}
        </Badge>

        <h1
          class="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl"
        >
          {{ $t('page.welcome.heroTitle') }}
        </h1>

        <p
          class="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base"
        >
          {{ $t('page.welcome.heroSubtitle') }}
        </p>

        <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            v-if="isSignedIn"
            size="lg"
            class="gap-2"
            @click="openConsole"
          >
            <span>{{ $t('page.welcome.continueToConsole') }}</span>
            <ArrowRight class="size-4" />
          </Button>
          <template v-else>
            <Button size="lg" class="gap-2" @click="openSignIn">
              <LogIn class="size-4" />
              <span>{{ $t('page.welcome.signIn') }}</span>
            </Button>
            <Button
              size="lg"
              variant="outline"
              class="gap-2 shadow-none"
              @click="openConsole"
            >
              <span>{{ $t('page.welcome.openConsole') }}</span>
              <ArrowRight class="size-4" />
            </Button>
          </template>
        </div>
      </section>

      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          v-for="item in capabilities"
          :key="item.title"
          class="border-border/60 bg-card/60 shadow-none"
        >
          <CardContent class="flex flex-col gap-3 p-5">
            <div
              class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <component :is="item.icon" class="size-4" />
            </div>
            <div class="flex flex-col gap-1.5">
              <h2 class="text-sm font-medium text-foreground">
                {{ item.title }}
              </h2>
              <p class="text-xs leading-relaxed text-muted-foreground">
                {{ item.description }}
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    </main>

    <footer class="border-t border-border/60">
      <div
        class="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 text-ui-caption text-muted-foreground sm:px-6"
      >
        <span>{{ preferences.app.name || 'Operon' }}</span>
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
