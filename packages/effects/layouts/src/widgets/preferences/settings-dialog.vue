<script setup lang="ts">
import type { CustomPreferencesRecord } from '@operon/preferences';

import type { SegmentedItem } from '@operon-core/shadcn-ui';

import { computed, ref } from 'vue';

import {
  Keyboard,
  LayoutTemplate,
  Palette,
  Settings,
} from '@operon/icons';
import { $t, loadLocaleMessages } from '@operon/locales';
import {
  clearCache,
  preferences,
  resetPreferences,
  updateCustomPreferences,
  usePreferences,
} from '@operon/preferences';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';
import { globalShareState } from '@operon-core/shared/global-state';

import { useClipboard, useMediaQuery } from '@vueuse/core';

import {
  Animation,
  Block,
  Breadcrumb,
  BuiltinTheme,
  ColorMode,
  Content,
  Copyright,
  Custom,
  FontSize,
  Footer,
  General,
  GlobalShortcutKeys,
  Header,
  Layout,
  Navigation,
  Radius,
  Sidebar,
  Tabbar,
  Theme,
  Widget,
} from './blocks';
import PreferencesActions from './preferences-actions.vue';

const emit = defineEmits<{ clearPreferencesAndLogout: [] }>();

const message = globalShareState.getMessage();

const {
  customPreferences,
  diffCustomPreference,
  diffPreference,
  isDark,
  isFullContent,
  isMixedNav,
  preferencesExtension,
  isSideMode,
} = usePreferences();
const { copy } = useClipboard({ legacy: true });

const open = defineModel<boolean>('open', { default: false });

const activeTab = ref('general');
const isDesktop = useMediaQuery('(min-width: 768px)');

const customPreferencesTab = computed(() => {
  return preferencesExtension.value;
});

const mergedDiffPreference = computed(() => {
  const result: Record<string, unknown> = {};

  if (diffPreference.value) {
    Object.assign(result, diffPreference.value);
  }

  if (diffCustomPreference.value) {
    result.custom = diffCustomPreference.value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
});

const tabs = computed((): SegmentedItem[] => {
  return [
    {
      icon: Settings,
      label: $t('preferences.general'),
      value: 'general',
    },
    {
      icon: LayoutTemplate,
      label: $t('preferences.application'),
      value: 'application',
    },
    {
      icon: Palette,
      label: $t('preferences.appearance'),
      value: 'appearance',
    },
    {
      icon: Keyboard,
      label: $t('preferences.shortcutKeys.title'),
      value: 'shortcutKey',
    },
  ];
});

const showBreadcrumbConfig = computed(() => {
  return !isFullContent.value && preferences.header.enable;
});

async function handleCopy() {
  await copy(JSON.stringify(mergedDiffPreference.value, null, 2));

  message.copyPreferencesSuccess?.(
    $t('preferences.copyPreferencesSuccessTitle'),
    $t('preferences.copyPreferencesSuccess'),
  );
}

async function handleClearCache() {
  await resetPreferences();
  await clearCache();
  emit('clearPreferencesAndLogout');
}

async function handleReset() {
  if (!mergedDiffPreference.value) {
    return;
  }
  await resetPreferences();
  await loadLocaleMessages(preferences.app.locale);
}

function handleCustomPreferencesUpdate(updates: CustomPreferencesRecord) {
  updateCustomPreferences(updates);
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      :aria-describedby="undefined"
      :open="open"
      modal
      class="flex h-[88vh] max-h-[88vh] w-[min(1100px,96vw)] max-w-none select-text flex-col gap-0 overflow-hidden p-0 sm:max-w-none [&_[data-slot=label]]:select-text"
      @close="open = false"
    >
      <DialogHeader class="shrink-0 border-b border-border px-6 py-4 pr-12">
        <DialogTitle>{{ $t('preferences.settingsTitle') }}</DialogTitle>
      </DialogHeader>

      <Tabs
        v-model="activeTab"
        :orientation="isDesktop ? 'vertical' : 'horizontal'"
        class="min-h-0 w-full flex-1 gap-0 overflow-hidden md:flex-row"
      >
        <nav
          class="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-border p-2 md:w-52 md:flex-col md:items-stretch md:border-b-0 md:border-r md:py-4"
        >
          <div class="min-w-0 flex-1 md:flex-none">
            <TabsList
              :aria-label="$t('preferences.title')"
              class="h-auto min-w-full justify-start gap-0.5 bg-transparent p-0 md:w-full md:flex-col md:items-stretch"
            >
              <TabsTrigger
                v-for="tab in tabs"
                :key="tab.value"
                :value="tab.value"
                class="h-9 shrink-0 gap-2 rounded-lg px-2.5 text-muted-foreground hover:bg-accent/50 hover:text-foreground data-[state=active]:bg-accent data-[state=active]:text-foreground data-[state=active]:shadow-none md:w-full md:flex-none md:justify-start"
              >
                <component :is="tab.icon" />
                {{ tab.label }}
              </TabsTrigger>
            </TabsList>
          </div>
        </nav>
        <div class="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <TabsContent
            value="appearance"
            class="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-4 md:px-8 md:py-6"
          >
            <Block :title="$t('preferences.theme.title')">
              <Theme />
            </Block>
            <Block :title="$t('preferences.theme.builtin.title')">
              <BuiltinTheme :is-dark="isDark" />
            </Block>
            <Block :title="$t('preferences.theme.radius')">
              <Radius />
            </Block>
            <Block :title="$t('preferences.typography.title')">
              <Custom
                v-if="customPreferencesTab?.fields.length"
                :fields="customPreferencesTab.fields"
                :values="customPreferences"
                @update="handleCustomPreferencesUpdate"
              />
              <FontSize />
            </Block>
            <Block :title="$t('preferences.other')">
              <ColorMode />
            </Block>
          </TabsContent>
          <TabsContent
            value="application"
            class="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-4 md:px-8 md:py-6"
          >
            <Block :title="$t('preferences.layout')">
              <Layout />
              <Content />
            </Block>
            <Block :title="$t('preferences.sidebar.title')">
              <Sidebar
                :current-layout="preferences.app.layout"
                :disabled="!isSideMode"
              />
            </Block>
            <Block :title="$t('preferences.header.title')">
              <Header :disabled="isFullContent" />
            </Block>
            <Block :title="$t('preferences.navigationMenu.title')">
              <Navigation
                :disabled="isFullContent"
                :disabled-navigation-split="!isMixedNav"
              />
            </Block>
            <Block
              v-if="preferences.widget.breadcrumbButtonPosition !== 'none'"
              :title="$t('preferences.breadcrumb.title')"
            >
              <Breadcrumb :disabled="!showBreadcrumbConfig" />
            </Block>
            <Block :title="$t('preferences.widget.title')">
              <Widget />
            </Block>
            <Block :title="$t('preferences.tabbar.title')">
              <Tabbar />
            </Block>
            <Block :title="$t('preferences.footer.title')">
              <Footer />
            </Block>
            <Block
              v-if="preferences.copyright.settingShow"
              :title="$t('preferences.copyright.title')"
            >
              <Copyright :disabled="!preferences.footer.enable" />
            </Block>
          </TabsContent>
          <TabsContent
            value="shortcutKey"
            class="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-4 md:px-8 md:py-6"
          >
            <Block :title="$t('preferences.shortcutKeys.global')">
              <GlobalShortcutKeys />
            </Block>
          </TabsContent>
          <TabsContent
            value="general"
            class="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-4 md:px-8 md:py-6"
          >
            <Block>
              <General />
            </Block>
            <Block :title="$t('preferences.animation.title')">
              <Animation />
            </Block>
          </TabsContent>
        </div>
      </Tabs>
      <DialogFooter class="shrink-0 border-t border-border px-4 py-3 sm:px-6">
        <PreferencesActions
          :can-reset="!!mergedDiffPreference"
          :show-copy="preferences.app.enableCopyPreferences"
          @reset="handleReset"
          @copy="handleCopy"
          @clear="handleClearCache"
        />
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
