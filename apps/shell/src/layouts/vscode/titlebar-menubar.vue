<script setup lang="ts">
import type { Workspace } from '#/api/core/workspace';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { WORKSPACE_STATUS } from '@operon/constants';
import { updatePreferences, usePreferences } from '@operon/preferences';
import { isWindowsOs } from '@operon/utils';

import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from '@operon-core/shadcn-ui';
import { useWorkbenchService } from '@operon-core/vscode-layout';

import { Check, Plus, Settings, Terminal } from '@lucide/vue';

import {
  isTauriEnvironment,
  resetZoom,
  zoomIn,
  zoomOut,
} from '#/adapter/desktop';
import WorkspaceCreateSheet from '#/components/common/workspace-create-sheet.vue';
import { openCommandPalette } from '#/composables/use-global-search';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

defineOptions({ name: 'TitlebarMenubar', inheritAttrs: false });

const router = useRouter();
const workbench = useWorkbenchService();
const workspaceStore = useWorkspaceStore();
const { isDark } = usePreferences();

const isDesktop = isTauriEnvironment();
const mod = computed(() => (isWindowsOs() ? 'Ctrl' : '⌘'));

const createWorkspaceOpen = ref(false);
const activeWorkspace = computed(() => workspaceStore.activeWorkspace);
const workspaces = computed(() => workspaceStore.workspaces);

onMounted(() => {
  void workspaceStore.fetchWorkspaces();
});

function handleSelectWorkspace(workspace: Workspace) {
  if (workspace.status !== WORKSPACE_STATUS.ACTIVE) {
    return;
  }
  workspaceStore.setWorkspace(workspace.id);
}

function handleCreateWorkspace() {
  createWorkspaceOpen.value = true;
}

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
    v-bind="$attrs"
    class="hidden h-full border-none bg-transparent p-0 shadow-none md:flex"
    @dblclick.stop
  >
    <MenubarMenu>
      <MenubarTrigger
        class="h-7 cursor-default px-2 text-[13px] font-normal text-muted-foreground hover:text-foreground data-[state=open]:text-foreground"
      >
        {{ $t('page.app.menu_workspace') }}
      </MenubarTrigger>
      <MenubarContent class="min-w-68">
        <div
          v-if="activeWorkspace"
          class="bg-accent/60 mx-1 my-1 flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-sm"
        >
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <span
              class="bg-success size-2 shrink-0 rounded-full"
              aria-hidden="true"
            ></span>
            <span class="text-foreground truncate font-medium">
              {{ activeWorkspace.name }}
            </span>
          </div>
          <Check class="text-primary size-4 shrink-0" />
        </div>

        <template v-if="workspaces.length > 1">
          <MenubarLabel class="text-muted-foreground text-xs font-medium">
            {{ $t('page.workspace.switch_workspace') }}
          </MenubarLabel>
          <MenubarRadioGroup
            :model-value="activeWorkspace?.id ?? ''"
            class="max-h-52 overflow-y-auto"
          >
            <MenubarRadioItem
              v-for="ws in workspaces"
              :key="ws.id"
              :value="ws.id"
              :disabled="ws.status !== WORKSPACE_STATUS.ACTIVE"
              @select="handleSelectWorkspace(ws)"
            >
              <span class="truncate">{{ ws.name }}</span>
            </MenubarRadioItem>
          </MenubarRadioGroup>
          <MenubarSeparator />
        </template>

        <MenubarGroup>
          <MenubarItem @select="handleCreateWorkspace">
            <Plus />
            <span>{{ $t('page.workspace.create_workspace') }}</span>
          </MenubarItem>

          <MenubarItem @select="handleManageWorkspaces">
            <Settings />
            <span>{{ $t('page.workspace.manage_workspaces') }}</span>
          </MenubarItem>
        </MenubarGroup>

        <MenubarSeparator />

        <MenubarGroup>
          <MenubarItem @select="handleOpenCommandPalette">
            <Terminal />
            <span>{{ $t('page.app.menu_command_palette') }}</span>
            <MenubarShortcut>{{ mod }}+Shift+P</MenubarShortcut>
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
      <MenubarContent class="min-w-72">
        <MenubarGroup>
          <MenubarCheckboxItem
            :model-value="workbench.contextKeys.value.sidebarVisible"
            @update:model-value="workbench.toggleSidebar()"
          >
            <span>{{ $t('page.app.menu_primary_sidebar') }}</span>
            <MenubarShortcut>{{ mod }}+B</MenubarShortcut>
          </MenubarCheckboxItem>
          <MenubarCheckboxItem
            :model-value="workbench.contextKeys.value.sidebarCollapsed"
            @update:model-value="handleToggleCollapseSidebar()"
          >
            <span>{{ $t('page.app.menu_collapse_sidebar') }}</span>
          </MenubarCheckboxItem>
          <MenubarCheckboxItem
            :model-value="workbench.contextKeys.value.auxiliaryVisible"
            @update:model-value="workbench.toggleAuxiliary()"
          >
            <span>{{ $t('page.app.menu_secondary_sidebar') }}</span>
            <MenubarShortcut>{{ mod }}+Alt+B</MenubarShortcut>
          </MenubarCheckboxItem>
          <MenubarCheckboxItem
            :model-value="workbench.contextKeys.value.panelVisible"
            @update:model-value="workbench.togglePanel()"
          >
            <span>{{ $t('page.app.menu_panel') }}</span>
            <MenubarShortcut>{{ mod }}+J</MenubarShortcut>
          </MenubarCheckboxItem>
          <MenubarItem inset @select="workbench.openPanel('terminal')">
            <span>{{ $t('page.app.menu_terminal') }}</span>
            <MenubarShortcut>{{ mod }}+`</MenubarShortcut>
          </MenubarItem>
        </MenubarGroup>

        <MenubarSeparator />

        <MenubarGroup>
          <MenubarCheckboxItem
            :model-value="workbench.contextKeys.value.statusBarVisible"
            @update:model-value="workbench.toggleStatusBar()"
          >
            <span>{{ $t('page.app.menu_show_activity') }}</span>
          </MenubarCheckboxItem>
          <MenubarCheckboxItem
            :model-value="workbench.contextKeys.value.inZenMode"
            @update:model-value="workbench.toggleZenMode()"
          >
            <span>{{ $t('page.app.menu_zen_mode') }}</span>
          </MenubarCheckboxItem>
          <MenubarCheckboxItem
            :model-value="isDark"
            @update:model-value="toggleDarkTheme()"
          >
            <span>{{ $t('preferences.theme.dark') }}</span>
          </MenubarCheckboxItem>
        </MenubarGroup>

        <template v-if="isDesktop">
          <MenubarSeparator />
          <MenubarGroup>
            <MenubarItem inset @select="zoomIn">
              <span>{{ $t('page.app.menu_zoom_in') }}</span>
              <MenubarShortcut>{{ mod }}=</MenubarShortcut>
            </MenubarItem>
            <MenubarItem inset @select="zoomOut">
              <span>{{ $t('page.app.menu_zoom_out') }}</span>
              <MenubarShortcut>{{ mod }}-</MenubarShortcut>
            </MenubarItem>
            <MenubarItem inset @select="resetZoom">
              <span>{{ $t('page.app.menu_reset_zoom') }}</span>
              <MenubarShortcut>{{ mod }}0</MenubarShortcut>
            </MenubarItem>
          </MenubarGroup>
        </template>
      </MenubarContent>
    </MenubarMenu>
  </Menubar>

  <WorkspaceCreateSheet v-model:open="createWorkspaceOpen" />
</template>
