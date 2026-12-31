<script lang="ts" setup>
import type { OperonEcosystemAppId } from '@operon/constants';

import { computed } from 'vue';

import { OPERON_PORTFOLIO_URL } from '@operon/constants';
import {
  ArrowUpRight,
  EllipsisVertical,
  Languages,
  MoonStar,
  Sun,
} from '@operon/icons';
import { $t, loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  OperonEcosystemSwitcher,
  OperonLanguageToggle,
  OperonThemeToggleButton,
  Separator,
} from '@operon-core/shadcn-ui';

import {
  getStandaloneEcosystemApps,
  STANDALONE_LANGUAGE_OPTIONS,
} from './constants';

defineOptions({ name: 'StandaloneHeaderControls' });

const props = withDefaults(
  defineProps<{
    currentAppId?: OperonEcosystemAppId;
    showSeparator?: boolean;
  }>(),
  {
    currentAppId: undefined,
    showSeparator: true,
  },
);

const isDark = computed(() => preferences.theme.mode === 'dark');
const ecosystemApps = getStandaloneEcosystemApps();
const otherApps = computed(() =>
  props.currentAppId
    ? ecosystemApps.filter((app) => app.id !== props.currentAppId)
    : ecosystemApps,
);

function setThemeDark(nextDark: boolean) {
  updatePreferences({ theme: { mode: nextDark ? 'dark' : 'light' } });
}

function toggleTheme() {
  setThemeDark(!isDark.value);
}

async function setLocale(value: unknown) {
  const next = value === 'vi-VN' ? 'vi-VN' : 'en-US';
  updatePreferences({ app: { locale: next } });
  await loadLocaleMessages(next);
}

async function toggleLocale() {
  await setLocale(preferences.app.locale === 'vi-VN' ? 'en-US' : 'vi-VN');
}
</script>

<template>
  <Separator
    v-if="showSeparator"
    orientation="vertical"
    class="hidden h-4 sm:block"
  />

  <div class="hidden shrink-0 items-center gap-0.5 sm:inline-flex">
    <OperonLanguageToggle
      :aria-label="$t('ui.widgets.standalone.toggleLanguage')"
      :model-value="preferences.app.locale"
      :options="[...STANDALONE_LANGUAGE_OPTIONS]"
      :title="$t('ui.widgets.standalone.toggleLanguage')"
      class="text-muted-foreground hover:text-foreground h-9 shrink-0 px-2.5"
      data-testid="standalone-lang-toggle"
      show-short-label
      trigger-size="sm"
      trigger-variant="ghost"
      @update:model-value="setLocale"
    />
    <OperonThemeToggleButton
      :aria-label="$t('ui.widgets.standalone.toggleTheme')"
      :model-value="isDark"
      :title="$t('ui.widgets.standalone.toggleTheme')"
      class="text-muted-foreground hover:text-foreground size-9 shrink-0"
      data-testid="standalone-theme-toggle"
      size="icon"
      variant="ghost"
      @update:model-value="setThemeDark"
    />
    <slot name="extra"></slot>
    <slot name="notification"></slot>
    <OperonEcosystemSwitcher
      :apps="ecosystemApps"
      :aria-label="$t('ui.widgets.standalone.switchApp')"
      :current-badge-label="$t('ui.widgets.standalone.currentApp')"
      :footer-link="{
        label: $t('ui.widgets.standalone.portfolio'),
        url: OPERON_PORTFOLIO_URL,
      }"
      :heading="$t('ui.widgets.standalone.ecosystemHeading')"
      :current-app-id="currentAppId"
      trigger-size="icon"
      trigger-variant="ghost"
    />
  </div>

  <div class="inline-flex shrink-0 items-center gap-0.5 sm:hidden">
    <slot name="notification"></slot>
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          variant="ghost"
          size="icon"
          class="size-9 shrink-0 touch-manipulation"
          :aria-label="$t('ui.widgets.standalone.moreActions')"
          :title="$t('ui.widgets.standalone.moreActions')"
          data-testid="standalone-more-actions"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-56">
        <template v-if="$slots['mobile-actions']">
          <DropdownMenuGroup>
            <slot name="mobile-actions"></slot>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
        </template>

        <DropdownMenuGroup>
          <DropdownMenuItem @select="toggleTheme">
            <Sun v-if="isDark" />
            <MoonStar v-else />
            <span>{{ $t('ui.widgets.standalone.toggleTheme') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem @select="toggleLocale">
            <Languages />
            <span>{{ $t('ui.widgets.standalone.toggleLanguage') }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <template v-if="$slots['mobile-extra']">
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <slot name="mobile-extra"></slot>
          </DropdownMenuGroup>
        </template>

        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel class="text-muted-foreground text-xs">
            {{ $t('ui.widgets.standalone.ecosystemHeading') }}
          </DropdownMenuLabel>
          <DropdownMenuItem
            v-for="app in otherApps"
            :key="app.id"
            as-child
            :data-testid="`standalone-mobile-ecosystem-${app.id}`"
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
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
