<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { isWindowsOs } from '@operon/utils';

import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from '@operon-core/shadcn-ui';
import { useWorkbenchService } from '@operon-core/vscode-layout';

import {
  closeWindow,
  isTauriEnvironment,
  minimizeWindow,
  resetZoom,
  toggleMaximizeWindow,
  zoomIn,
  zoomOut,
} from '#/adapter/desktop';
import { checkAndNotifyUpdate } from '#/adapter/desktop/updater';
import { useAppVersion } from '#/composables/use-app-version';
import { openCommandPalette } from '#/composables/use-global-search';
import { $t } from '#/locales';

defineOptions({ name: 'TitlebarMenubar' });

const router = useRouter();
const workbench = useWorkbenchService();
const { isDark } = usePreferences();
const { version } = useAppVersion();

const isDesktop = isTauriEnvironment();
const mod = computed(() => (isWindowsOs() ? 'Ctrl' : '⌘'));

function handleOpenCommandPalette() {
  openCommandPalette('command');
}

function handleOpenPreferences() {
  window.dispatchEvent(new CustomEvent('open-preferences'));
}

function handleOpenLockScreen() {
  window.dispatchEvent(new CustomEvent('open-lock-screen-modal'));
}

function handleManageWorkspaces() {
  void router.push('/workspaces');
}

function toggleDarkTheme() {
  updatePreferences({ theme: { mode: isDark.value ? 'light' : 'dark' } });
}
</script>

<template>
  <Menubar
    class="h-full border-none bg-transparent p-0 shadow-none"
    @dblclick.stop
  >
    <MenubarMenu>
      <MenubarTrigger
        class="h-7 cursor-default px-2 text-[13px] font-normal text-muted-foreground hover:text-foreground data-[state=open]:text-foreground"
      >
        {{ $t('page.app.menu_operon') }}
      </MenubarTrigger>
      <MenubarContent class="min-w-[200px]">
        <MenubarLabel v-if="version" class="font-normal text-muted-foreground">
          {{ $t('common.version') }} {{ version }}
        </MenubarLabel>
        <MenubarSeparator v-if="version" />
        <MenubarGroup>
          <MenubarItem @select="handleOpenPreferences">
            {{ $t('preferences.settingsTitle') }}
            <MenubarShortcut>{{ mod }}+,</MenubarShortcut>
          </MenubarItem>
          <MenubarItem v-if="isDesktop" @select="checkAndNotifyUpdate">
            {{ $t('page.app.menu_check_updates') }}
          </MenubarItem>
          <MenubarItem
            v-if="preferences.widget.lockScreen"
            @select="handleOpenLockScreen"
          >
            {{ $t('ui.widgets.lockScreen.title') }}
            <MenubarShortcut>{{ mod }}+L</MenubarShortcut>
          </MenubarItem>
        </MenubarGroup>
      </MenubarContent>
    </MenubarMenu>

    <MenubarMenu>
      <MenubarTrigger
        class="h-7 cursor-default px-2 text-[13px] font-normal text-muted-foreground hover:text-foreground data-[state=open]:text-foreground"
      >
        {{ $t('page.app.menu_workspace') }}
      </MenubarTrigger>
      <MenubarContent class="min-w-[220px]">
        <MenubarGroup>
          <MenubarItem @select="handleOpenCommandPalette">
            {{ $t('page.app.menu_command_palette') }}
            <MenubarShortcut>{{ mod }}+Shift+P</MenubarShortcut>
          </MenubarItem>
          <MenubarItem @select="handleManageWorkspaces">
            {{ $t('page.workspace.manage_workspaces') }}
          </MenubarItem>
        </MenubarGroup>
      </MenubarContent>
    </MenubarMenu>

    <MenubarMenu>
      <MenubarTrigger
        class="h-7 cursor-default px-2 text-[13px] font-normal text-muted-foreground hover:text-foreground data-[state=open]:text-foreground"
      >
        {{ $t('page.app.menu_view') }}
      </MenubarTrigger>
      <MenubarContent class="min-w-[210px]">
        <MenubarGroup>
          <MenubarSub>
            <MenubarSubTrigger>Appearance</MenubarSubTrigger>
            <MenubarSubContent class="min-w-[200px]">
              <MenubarGroup>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.sidebarVisible"
                  @update:model-value="workbench.toggleSidebar()"
                >
                  Primary Sidebar
                  <MenubarShortcut>{{ mod }}+B</MenubarShortcut>
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.statusBarVisible"
                  @update:model-value="workbench.toggleStatusBar()"
                >
                  Status Bar
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.inZenMode"
                  @update:model-value="workbench.toggleZenMode()"
                >
                  Zen Mode
                </MenubarCheckboxItem>
              </MenubarGroup>
              <MenubarSeparator />
              <MenubarGroup>
                <MenubarCheckboxItem
                  :model-value="isDark"
                  @update:model-value="toggleDarkTheme()"
                >
                  {{ $t('preferences.theme.dark') }}
                </MenubarCheckboxItem>
              </MenubarGroup>
            </MenubarSubContent>
          </MenubarSub>
        </MenubarGroup>
        <template v-if="isDesktop">
          <MenubarSeparator />
          <MenubarGroup>
            <MenubarItem @select="zoomIn">
              {{ $t('page.app.menu_zoom_in') }}
              <MenubarShortcut>{{ mod }}=</MenubarShortcut>
            </MenubarItem>
            <MenubarItem @select="zoomOut">
              {{ $t('page.app.menu_zoom_out') }}
              <MenubarShortcut>{{ mod }}-</MenubarShortcut>
            </MenubarItem>
            <MenubarItem @select="resetZoom">
              {{ $t('page.app.menu_reset_zoom') }}
              <MenubarShortcut>{{ mod }}0</MenubarShortcut>
            </MenubarItem>
          </MenubarGroup>
        </template>
      </MenubarContent>
    </MenubarMenu>

    <MenubarMenu v-if="isDesktop">
      <MenubarTrigger
        class="h-7 cursor-default px-2 text-[13px] font-normal text-muted-foreground hover:text-foreground data-[state=open]:text-foreground"
      >
        {{ $t('page.app.menu_window') }}
      </MenubarTrigger>
      <MenubarContent class="min-w-[200px]">
        <MenubarGroup>
          <MenubarItem @select="minimizeWindow">
            {{ $t('common.windowMinimize') }}
          </MenubarItem>
          <MenubarItem @select="toggleMaximizeWindow">
            {{ $t('common.windowMaximize') }}
          </MenubarItem>
        </MenubarGroup>
        <MenubarSeparator />
        <MenubarGroup>
          <MenubarItem @select="closeWindow">
            {{ $t('common.windowClose') }}
            <MenubarShortcut>Alt + F4</MenubarShortcut>
          </MenubarItem>
        </MenubarGroup>
      </MenubarContent>
    </MenubarMenu>
  </Menubar>
</template>
