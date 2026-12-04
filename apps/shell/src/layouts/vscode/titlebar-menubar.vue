<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { updatePreferences, usePreferences } from '@operon/preferences';
import { isWindowsOs } from '@operon/utils';

import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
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
  isTauriEnvironment,
  resetZoom,
  zoomIn,
  zoomOut,
} from '#/adapter/desktop';
import { openCommandPalette } from '#/composables/use-global-search';
import { $t } from '#/locales';

defineOptions({ name: 'TitlebarMenubar' });

const router = useRouter();
const workbench = useWorkbenchService();
const { isDark } = usePreferences();

const isDesktop = isTauriEnvironment();
const mod = computed(() => (isWindowsOs() ? 'Ctrl' : '⌘'));

function handleOpenCommandPalette() {
  openCommandPalette('command');
}

function handleManageWorkspaces() {
  void router.push('/workspaces');
}

function handleToggleCollapseSidebar() {
  workbench.setSidebarMode(
    workbench.contextKeys.value.sidebarCollapsed ? 'expanded' : 'rail',
  );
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
      <MenubarContent class="min-w-[230px]">
        <MenubarGroup>
          <MenubarSub>
            <MenubarSubTrigger>
              {{ $t('page.app.menu_appearance') }}
            </MenubarSubTrigger>
            <MenubarSubContent class="min-w-[230px]">
              <MenubarGroup>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.sidebarVisible"
                  @update:model-value="workbench.toggleSidebar()"
                >
                  {{ $t('page.app.menu_primary_sidebar') }}
                  <MenubarShortcut>{{ mod }}+B</MenubarShortcut>
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.auxiliaryVisible"
                  @update:model-value="workbench.toggleAuxiliary()"
                >
                  {{ $t('page.app.menu_secondary_sidebar') }}
                  <MenubarShortcut>{{ mod }}+Alt+B</MenubarShortcut>
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.sidebarCollapsed"
                  @update:model-value="handleToggleCollapseSidebar()"
                >
                  {{ $t('page.app.menu_collapse_sidebar') }}
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.statusBarVisible"
                  @update:model-value="workbench.toggleStatusBar()"
                >
                  {{ $t('page.app.menu_show_activity') }}
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  :model-value="workbench.contextKeys.value.inZenMode"
                  @update:model-value="workbench.toggleZenMode()"
                >
                  {{ $t('page.app.menu_zen_mode') }}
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
  </Menubar>
</template>
