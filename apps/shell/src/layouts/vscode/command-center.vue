<script setup lang="ts">
import type { Workspace } from '#/api/core/workspace';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { WORKSPACE_STATUS } from '@operon/constants';
import { isWindowsOs } from '@operon/utils';

import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  Kbd,
  KbdGroup,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@operon-core/shadcn-ui';

import { Building2, Check, Search, Terminal } from '@lucide/vue';

import { openCommandPalette } from '#/composables/use-global-search';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

defineOptions({ name: 'CommandCenter' });

const router = useRouter();
const workspaceStore = useWorkspaceStore();

const open = ref(false);
const modKey = computed(() => (isWindowsOs() ? 'Ctrl' : '⌘'));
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
  open.value = false;
}

function handleOpenPalette(mode: 'command' | 'navigation') {
  open.value = false;
  openCommandPalette(mode);
}

function handleManageWorkspaces() {
  open.value = false;
  void router.push('/workspaces');
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="workbench-command-center"
        :aria-label="$t('ui.widgets.search.title')"
        class="h-7 w-[220px] max-w-full justify-between gap-2 bg-background/60 px-2.5 text-[13px] font-normal text-muted-foreground shadow-none hover:bg-background hover:text-foreground sm:w-[320px] lg:w-[400px]"
      >
        <span class="flex min-w-0 items-center gap-2">
          <Building2 data-icon="inline-start" />
          <span class="truncate">
            {{
              activeWorkspace?.name || $t('ui.widgets.search.searchNavigate')
            }}
          </span>
        </span>
        <KbdGroup class="hidden shrink-0 sm:inline-flex">
          <Kbd>{{ modKey }}</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
    </PopoverTrigger>

    <PopoverContent class="w-[340px] p-0" align="center" :side-offset="6">
      <Command>
        <CommandInput :placeholder="$t('page.workspace.selector_search')" />
        <CommandList>
          <CommandEmpty>
            {{ $t('page.workspace.no_workspaces_found') }}
          </CommandEmpty>
          <CommandGroup :heading="$t('page.workspace.workspaces_label')">
            <CommandItem
              v-for="workspace in workspaces"
              :key="workspace.id"
              :value="`${workspace.name} ${workspace.slug}`"
              :disabled="workspace.status !== WORKSPACE_STATUS.ACTIVE"
              @select="handleSelectWorkspace(workspace)"
            >
              <Building2 />
              <span class="min-w-0 flex-1 truncate">{{ workspace.name }}</span>
              <Check
                v-if="workspace.id === activeWorkspace?.id"
                class="text-primary"
              />
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup :heading="$t('ui.widgets.search.groupCommands')">
            <CommandItem
              value="open-command-palette"
              @select="handleOpenPalette('command')"
            >
              <Terminal />
              <span>{{ $t('page.app.menu_command_palette') }}</span>
            </CommandItem>
            <CommandItem
              value="search-navigation"
              @select="handleOpenPalette('navigation')"
            >
              <Search />
              <span>{{ $t('ui.widgets.search.searchNavigate') }}</span>
            </CommandItem>
            <CommandItem
              value="manage-workspaces"
              @select="handleManageWorkspaces"
            >
              <Building2 />
              <span>{{ $t('page.workspace.manage_workspaces') }}</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>
